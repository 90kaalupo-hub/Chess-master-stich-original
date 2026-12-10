import { Chess } from 'chess.js';
import type { AnalysisMode, EngineEval, PieceType } from '../types';

export interface MultiPvCandidate {
  uci: string;
  cp: number;
  mate?: number;
  pv: string[];
  depth: number;
}

export interface SearchOptions {
  depth: number;
  movetimeMs?: number;
  skillLevel?: number;
  multiPv?: number;
  signal?: AbortSignal;
}

export const ANALYSIS_PRESETS: Record<
  AnalysisMode,
  { label: string; depth: number; movetimeMs: number; description: string }
> = {
  quick: {
    label: 'Quick Analysis',
    depth: 9,
    movetimeMs: 180,
    description: 'Fast tactical scan at depth 9 (~180ms/move).',
  },
  deep: {
    label: 'Deep Analysis',
    depth: 16,
    movetimeMs: 900,
    description: 'Thorough strategic & tactical search up to depth 16 (~900ms/move).',
  },
};

const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

export function evaluatePositionFallback(fen: string): EngineEval {
  const chess = new Chess(fen);
  const turn = chess.turn();

  if (chess.isCheckmate()) {
    return {
      cp: turn === 'w' ? -10000 : 10000,
      mate: turn === 'w' ? -1 : 1,
      bestMove: '',
      pv: [],
      depth: 1,
    };
  }
  if (chess.isDraw()) {
    return { cp: 0, bestMove: '', pv: [], depth: 1 };
  }

  const scoreBoard = (c: Chess): number => {
    let score = 0;
    const board = c.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = board[r][f];
        if (!piece) continue;
        let val = PIECE_VALUES[piece.type];
        const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - f);
        val += Math.round((4 - centerDist) * 6);
        score += piece.color === 'w' ? val : -val;
      }
    }
    return score;
  };

  const moves = chess.moves({ verbose: true });
  let bestMove = moves[0];
  let bestScore = turn === 'w' ? -Infinity : Infinity;

  for (const m of moves) {
    chess.move(m);
    let evalScore: number;
    if (chess.isCheckmate()) {
      evalScore = turn === 'w' ? 9999 : -9999;
    } else if (chess.isDraw()) {
      evalScore = 0;
    } else {
      evalScore = scoreBoard(chess);
    }
    chess.undo();

    if (turn === 'w' ? evalScore > bestScore : evalScore < bestScore) {
      bestScore = evalScore;
      bestMove = m;
    }
  }

  const bestUci = bestMove ? `${bestMove.from}${bestMove.to}${bestMove.promotion || ''}` : '';
  return {
    cp: Number.isFinite(bestScore) ? Math.round(bestScore) : 0,
    bestMove: bestUci,
    pv: bestUci ? [bestUci] : [],
    depth: 2,
  };
}

class StockfishEngineManager {
  private worker: Worker | null = null;
  private readyPromise: Promise<boolean> | null = null;
  private isReady = false;
  private activeQueue: Promise<unknown> = Promise.resolve();
  private currentAbort: (() => void) | null = null;
  private usingFallback = false;

  public getStatus(): { ready: boolean; fallback: boolean } {
    return { ready: this.isReady, fallback: this.usingFallback };
  }

  public async init(): Promise<boolean> {
    if (this.isReady) return true;
    if (this.readyPromise) return this.readyPromise;

    if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') {
      this.usingFallback = true;
      this.isReady = true;
      return true;
    }

    this.readyPromise = new Promise<boolean>((resolve) => {
      try {
        const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = worker;

        const timeout = setTimeout(() => {
          if (!this.isReady) {
            this.usingFallback = true;
            this.isReady = true;
            resolve(true);
          }
        }, 8000);

        const onInitMessage = (ev: MessageEvent) => {
          const line = String(ev.data || '');
          if (line.includes('uciok')) {
            worker.postMessage('isready');
          } else if (line.includes('readyok')) {
            clearTimeout(timeout);
            worker.removeEventListener('message', onInitMessage);
            this.isReady = true;
            this.usingFallback = false;
            resolve(true);
          }
        };

        worker.addEventListener('message', onInitMessage);
        worker.addEventListener('error', () => {
          clearTimeout(timeout);
          this.usingFallback = true;
          this.isReady = true;
          resolve(true);
        });

        worker.postMessage('uci');
      } catch {
        this.usingFallback = true;
        this.isReady = true;
        resolve(true);
      }
    });

    return this.readyPromise;
  }

  public cancelCurrent(): void {
    if (this.currentAbort) {
      this.currentAbort();
      this.currentAbort = null;
    }
    if (this.worker && !this.usingFallback) {
      this.worker.postMessage('stop');
    }
  }

  public terminate(): void {
    this.cancelCurrent();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.isReady = false;
    this.readyPromise = null;
  }

  public async evaluatePosition(fen: string, options: SearchOptions): Promise<EngineEval> {
    const candidates = await this.searchMultiPv(fen, { ...options, multiPv: 1 });
    if (candidates.length > 0) {
      const top = candidates[0];
      return {
        cp: top.cp,
        mate: top.mate,
        bestMove: top.uci,
        pv: top.pv,
        depth: top.depth,
      };
    }
    return evaluatePositionFallback(fen);
  }

  public searchMultiPv(fen: string, options: SearchOptions): Promise<MultiPvCandidate[]> {
    const run = async (): Promise<MultiPvCandidate[]> => {
      if (options.signal?.aborted) {
        throw new DOMException('Analysis cancelled', 'AbortError');
      }
      await this.init();

      if (this.usingFallback || !this.worker) {
        return this.fallbackCandidates(fen, options.multiPv || 1);
      }

      const worker = this.worker;
      const chess = new Chess(fen);
      const sideSign = chess.turn() === 'w' ? 1 : -1;
      const legalMoves = chess.moves({ verbose: true });
      if (legalMoves.length === 0) {
        return [];
      }

      const multiPvCount = Math.max(1, Math.min(options.multiPv || 1, legalMoves.length, 5));
      const skill = typeof options.skillLevel === 'number' ? Math.max(0, Math.min(20, options.skillLevel)) : 20;

      return new Promise<MultiPvCandidate[]>((resolve, reject) => {
        const pvMap = new Map<number, MultiPvCandidate>();
        let settled = false;

        const cleanup = () => {
          worker.removeEventListener('message', onMessage);
          options.signal?.removeEventListener('abort', onAbort);
          clearTimeout(hardTimer);
          if (this.currentAbort === onAbort) {
            this.currentAbort = null;
          }
        };

        const finishWithResults = () => {
          if (settled) return;
          settled = true;
          cleanup();
          const list = Array.from(pvMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([, val]) => val);
          if (list.length === 0) {
            resolve(this.fallbackCandidates(fen, multiPvCount));
          } else {
            resolve(list);
          }
        };

        const onAbort = () => {
          if (settled) return;
          settled = true;
          worker.postMessage('stop');
          cleanup();
          reject(new DOMException('Analysis cancelled', 'AbortError'));
        };

        this.currentAbort = onAbort;
        options.signal?.addEventListener('abort', onAbort, { once: true });

        const hardTimer = setTimeout(() => {
          worker.postMessage('stop');
          setTimeout(finishWithResults, 120);
        }, (options.movetimeMs || 1200) + 2500);

        const onMessage = (ev: MessageEvent) => {
          const line = String(ev.data || '');
          if (line.startsWith('info ') && line.includes(' pv ')) {
            const depthMatch = line.match(/\bdepth (\d+)/);
            const multipvMatch = line.match(/\bmultipv (\d+)/);
            const cpMatch = line.match(/\bscore cp (-?\d+)/);
            const mateMatch = line.match(/\bscore mate (-?\d+)/);
            const pvMatch = line.match(/\bpv (.+)$/);

            if (pvMatch) {
              const pvIdx = multipvMatch ? Number(multipvMatch[1]) : 1;
              const pvMoves = pvMatch[1].trim().split(/\s+/);
              const uci = pvMoves[0] || '';
              const depth = depthMatch ? Number(depthMatch[1]) : options.depth;
              let cp = 0;
              let mate: number | undefined;
              if (mateMatch) {
                mate = Number(mateMatch[1]) * sideSign;
                cp = mate > 0 ? 10000 - Math.abs(mate) * 50 : -10000 + Math.abs(mate) * 50;
              } else if (cpMatch) {
                cp = Number(cpMatch[1]) * sideSign;
              }
              if (uci) {
                pvMap.set(pvIdx, { uci, cp, mate, pv: pvMoves, depth });
              }
            }
          } else if (line.startsWith('bestmove')) {
            const bmMatch = line.match(/^bestmove\s+(\S+)/);
            const bm = bmMatch?.[1];
            if (bm && bm !== '(none)' && !pvMap.has(1)) {
              pvMap.set(1, { uci: bm, cp: 0, pv: [bm], depth: options.depth });
            }
            finishWithResults();
          }
        };

        worker.addEventListener('message', onMessage);
        worker.postMessage(`setoption name Skill Level value ${skill}`);
        worker.postMessage(`setoption name MultiPV value ${multiPvCount}`);
        worker.postMessage(`position fen ${fen}`);

        if (options.movetimeMs) {
          worker.postMessage(`go depth ${options.depth} movetime ${options.movetimeMs}`);
        } else {
          worker.postMessage(`go depth ${options.depth}`);
        }
      });
    };

    const next = this.activeQueue.then(run, run);
    this.activeQueue = next.catch(() => undefined);
    return next;
  }

  private fallbackCandidates(fen: string, count: number): MultiPvCandidate[] {
    const chess = new Chess(fen);
    const turn = chess.turn();
    const moves = chess.moves({ verbose: true });
    const scored: MultiPvCandidate[] = moves.map((m) => {
      chess.move(m);
      const ev = evaluatePositionFallback(chess.fen());
      chess.undo();
      return {
        uci: `${m.from}${m.to}${m.promotion || ''}`,
        cp: ev.cp,
        mate: ev.mate,
        pv: [`${m.from}${m.to}${m.promotion || ''}`],
        depth: 2,
      };
    });
    scored.sort((a, b) => (turn === 'w' ? b.cp - a.cp : a.cp - b.cp));
    return scored.slice(0, count);
  }
}

export const stockfishService = new StockfishEngineManager();
