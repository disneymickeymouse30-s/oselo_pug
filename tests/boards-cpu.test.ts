import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  legalMoves, newGame, playMove, winnerOf, countPieces, initialBoard, idx,
  BLACK, WHITE, EMPTY, HOLE, type Board, type BoardKind,
} from '../src/core/othello';
import { chooseMove, evaluate, hintMove, type Difficulty } from '../src/core/ai';

// HARD は持ち時間で読みを打ち切る。機械の速さで結果が変わらないように、時計を「見るたびに 100ms 進む」ものに差しかえる
beforeEach(() => { let now = 0; vi.spyOn(Date, 'now').mockImplementation(() => (now += 100)); });
afterEach(() => { vi.restoreAllMocks(); });

const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31); };

/** はじめの4手はランダムに打ってから、最後まで対局する */
const playOut = (kind: BoardKind, black: Difficulty, white: Difficulty, seed: number) => {
  const random = seeded(seed);
  let g = newGame(kind);
  while (!g.over) {
    const moves = legalMoves(g.board, g.turn);
    const m = g.moves.length < 4 ? moves[Math.floor(random() * moves.length)]
      : chooseMove(g.board, g.turn, g.turn === BLACK ? black : white, { random, timeLimitMs: 200 });
    if (!moves.includes(m)) throw new Error(`${kind} で置けないマス ${m} を選んだ`);
    g = playMove(g, m)!;
  }
  return winnerOf(g.board);
};

const wins = (kind: BoardKind, strong: Difficulty, weak: Difficulty, games: number) => {
  let n = 0;
  for (let i = 0; i < games; i++) {
    const black = i % 2 === 0;
    if (playOut(kind, black ? strong : weak, black ? weak : strong, i + 1) === (black ? BLACK : WHITE)) n++;
  }
  return n;
};

describe.each(['round', 'notch'] as BoardKind[])('CPU（%s）', (kind) => {
  it('全難易度が、いつも置けるマスを選んで最後まで対局できる', () => {
    for (const lv of ['easy', 'normal', 'hard'] as Difficulty[]) expect(['draw', BLACK, WHITE]).toContain(playOut(kind, lv, lv, 7));
  }, 60000);

  it('NORMAL は EASY に、HARD は NORMAL に勝ち越す', () => {
    expect(wins(kind, 'normal', 'easy', 20)).toBeGreaterThanOrEqual(14);
    expect(wins(kind, 'hard', 'normal', 10)).toBeGreaterThanOrEqual(7);
  }, 120000);

  it('評価は黒と白で正反対（盤にないマスを駒と数えていない）', () => {
    expect(evaluate(initialBoard(kind), BLACK)).toBe(0);
    let g = newGame(kind);
    const rnd = seeded(5);
    while (!g.over) {
      expect(evaluate(g.board, BLACK) + evaluate(g.board, WHITE)).toBeCloseTo(0, 6);
      const m = legalMoves(g.board, g.turn);
      g = playMove(g, m[Math.floor(rnd() * m.length)])!;
    }
  });

  it('ヒントは置けるマスを返し、置けないときは -1', () => {
    const g = newGame(kind);
    expect(legalMoves(g.board, BLACK)).toContain(hintMove(g.board, BLACK));
    const full = g.board.map((c) => (c === HOLE ? HOLE : BLACK)) as Board;
    full[idx(3, 3)] = EMPTY;
    expect(chooseMove(full, WHITE, 'hard')).toBe(-1);
  });
});

it('くぼみ盤：新しい角（b1 など8マス）が取れるときは、ランダムよりずっと多く取りにいく', () => {
  const corners = [1, 6, 8, 15, 48, 55, 57, 62];
  const rnd = seeded(11);
  let seen = 0, taken = 0, byChance = 0;
  for (let n = 0; n < 20; n++) {
    let g = newGame('notch');
    while (!g.over) {
      const moves = legalMoves(g.board, g.turn);
      const open = moves.filter((m) => corners.includes(m)).length;
      if (open > 0 && open < moves.length && countPieces(g.board).empty > 14) {
        seen++;
        byChance += open / moves.length;
        if (corners.includes(chooseMove(g.board, g.turn, 'normal', { random: rnd }))) taken++;
      }
      g = playMove(g, moves[Math.floor(rnd() * moves.length)])!;
    }
  }
  expect(seen).toBeGreaterThan(200);
  expect(taken / seen).toBeGreaterThan((byChance / seen) * 2.5);
});
