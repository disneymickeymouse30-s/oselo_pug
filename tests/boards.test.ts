import { describe, it, expect } from 'vitest';
import {
  initialBoard, legalMoves, applyMove, getFlips, getFlipLines, countPieces, isGameOver, newGame, playMove, kindOf, opponent, posLabel,
  BLACK, WHITE, EMPTY, HOLE, RIM, CELLS, type Board, type BoardKind, type Player,
} from '../src/core/othello';
import { BOARD_KINDS } from '../src/data/boardKinds';

const KINDS: BoardKind[] = ['normal', 'round', 'notch'];
const at = (label: string) => (Number(label[1]) - 1) * 8 + 'abcdefgh'.indexOf(label[0]);
const labels = (cells: number[]) => cells.map(posLabel).sort();
/** 盤に駒を並べる（中央の初期配置は消す） */
const setup = (kind: BoardKind, black: string[], white: string[]): Board => {
  const b = initialBoard(kind).map((c) => (c === HOLE ? HOLE : EMPTY)) as Board;
  for (const l of black) b[at(l)] = BLACK;
  for (const l of white) b[at(l)] = WHITE;
  return b;
};
const seeded = (seed: number) => { let s = seed; return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31); };

/** ランダムに最後まで打ち、1手ごとに局面を渡す */
const randomGame = (kind: BoardKind, seed: number, each: (before: Board, after: Board) => void = () => {}) => {
  const rnd = seeded(seed);
  let g = newGame(kind);
  for (let n = 0; !g.over; n++) {
    expect(n).toBeLessThan(CELLS); // 終わらない対局になっていない
    const moves = legalMoves(g.board, g.turn);
    const next = playMove(g, moves[Math.floor(rnd() * moves.length)])!;
    each(g.board, next.board);
    g = next;
  }
  return g;
};

// ---------------- 本体とは別に書いた、答え合わせ用のルール ----------------

/** まわりの上下左右に「盤の外」があるマスを、中心から見た角度の順に並べたもの */
const outerRing = (b: Board) => {
  const on = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] !== HOLE;
  const cells = [...Array(CELLS).keys()].filter((i) => {
    const r = Math.floor(i / 8), c = i % 8;
    return on(r, c) && !(on(r - 1, c) && on(r + 1, c) && on(r, c - 1) && on(r, c + 1));
  });
  const angle = (i: number) => Math.atan2(Math.floor(i / 8) - 3.5, (i % 8) - 3.5);
  return cells.sort((x, y) => angle(x) - angle(y));
};

/** 8方向の直線（穴で止まる）＋、まんまる盤だけ外まわりの両回り。同じ駒は1回だけ数える */
const referenceFlips = (b: Board, pos: number, me: Player, ring: number[] | null): number[] => {
  if (b[pos] !== EMPTY) return [];
  const out = new Set<number>();
  const walk = (next: (k: number) => number | null) => {
    const run: number[] = [];
    for (let k = 1; ; k++) {
      const i = next(k);
      if (i === null || i === pos || b[i] === EMPTY || b[i] === HOLE) return;
      if (b[i] === me) { run.forEach((f) => out.add(f)); return; }
      run.push(i);
    }
  };
  const r0 = Math.floor(pos / 8), c0 = pos % 8;
  for (const dr of [-1, 0, 1]) for (const dc of [-1, 0, 1]) {
    if (dr || dc) walk((k) => { const r = r0 + dr * k, c = c0 + dc * k; return r < 0 || r > 7 || c < 0 || c > 7 ? null : r * 8 + c; });
  }
  const p = ring?.indexOf(pos) ?? -1;
  if (ring && p >= 0) for (const step of [1, -1]) walk((k) => ring[(p + step * k + ring.length * k) % ring.length]);
  return [...out];
};

describe('盤の種類', () => {
  it('ふつう盤64・まんまる盤52・くぼみ盤60マスで、画面の表示とも合っている', () => {
    for (const k of KINDS) {
      const b = initialBoard(k);
      const cells = b.filter((c) => c !== HOLE).length;
      expect([k, cells]).toEqual([k, { normal: 64, round: 52, notch: 60 }[k]]);
      expect(BOARD_KINDS.find((x) => x.id === k)!.cells).toBe(cells);
      expect(countPieces(b)).toEqual({ black: 2, white: 2, empty: cells - 4 });
      expect(kindOf(b)).toBe(k);
    }
    expect(BOARD_KINDS.map((x) => x.id)).toEqual(KINDS);
  });

  it('盤の形：まんまる盤は四すみを3マスずつ、くぼみ盤は角だけがない', () => {
    const rows = (k: BoardKind) => Array.from({ length: 8 }, (_, r) => initialBoard(k).slice(r * 8, r * 8 + 8).map((c) => (c === HOLE ? '#' : '.')).join(''));
    expect(rows('round')).toEqual(['##....##', '#......#', '........', '........', '........', '........', '#......#', '##....##']);
    expect(rows('notch')).toEqual(['#......#', '........', '........', '........', '........', '........', '........', '#......#']);
  });

  it('どの盤も、黒の初手は d3 / c4 / f5 / e6 の4つ', () => {
    for (const k of KINDS) expect(labels(legalMoves(initialBoard(k), BLACK))).toEqual(['c4', 'd3', 'e6', 'f5']);
  });

  it('盤にないマスには置けず、線もそこで止まる', () => {
    for (const h of ['a1', 'h1', 'a8', 'h8']) expect(applyMove(initialBoard('notch'), at(h), BLACK)).toBeNull();
    for (const h of ['a1', 'b1', 'a2', 'g8', 'h7', 'h8']) expect(applyMove(initialBoard('round'), at(h), BLACK)).toBeNull();
    // くぼみ盤：b1 から左、a2 から上には何もない
    expect(getFlips(setup('notch', ['d1'], ['b1', 'c1']), at('a1'), BLACK)).toEqual([]);
    expect(labels(getFlips(setup('notch', ['e1'], ['c1', 'd1']), at('b1'), BLACK))).toEqual(['c1', 'd1']);
  });
});

describe('まんまる盤：外まわりは1本の線', () => {
  it('外まわりは20マスで、ぐるっと1周の順に並んでいる', () => {
    const ring = outerRing(initialBoard('round'));
    expect(ring.length).toBe(20);
    const start = ring.indexOf(RIM[0]);
    expect([...RIM]).toEqual([...ring.slice(start), ...ring.slice(0, start)]);
  });

  it('カーブをまたいではさめる（ふつう盤では返らない形）', () => {
    // a4 に置くと、a3 → b2 → c1 とカーブをまわって d1 の黒とはさむ
    const black = ['d1'], white = ['a3', 'b2', 'c1'];
    expect(labels(getFlips(setup('round', black, white), at('a4'), BLACK))).toEqual(['a3', 'b2', 'c1']);
    expect(getFlips(setup('normal', black, white), at('a4'), BLACK)).toEqual([]);
    expect(getFlips(setup('notch', black, white), at('a4'), BLACK)).toEqual([]);
  });

  it('4つのカーブすべてで、両方の向きからはさめる', () => {
    for (let i = 0; i < RIM.length; i++) {
      for (const step of [1, -1]) {
        const cell = (k: number) => RIM[(i + step * k + 20) % 20];
        const b = setup('round', [posLabel(cell(4))], [1, 2, 3].map((k) => posLabel(cell(k))));
        expect(getFlips(b, cell(0), BLACK)).toEqual([cell(1), cell(2), cell(3)]);
      }
    }
  });

  it('右回りと左回りで同時にはさめる。1周分でも返る', () => {
    const [last, mine, ...rest] = [...RIM].map(posLabel);
    const b = setup('round', [mine], rest); // 外まわりは、空きが1つ・黒が1つ・残り18が白
    expect(getFlips(b, at(last), BLACK).length).toBe(18);
    const mid = setup('round', [posLabel(RIM[10])], [...RIM].filter((_, i) => i !== 0 && i !== 10).map(posLabel)); // 黒がちょうど反対側
    expect(getFlipLines(mid, RIM[0], BLACK).map((l) => l.length)).toEqual([9, 9]);
  });

  it('いま置いた駒だけでは、1周まわってもはさめない', () => {
    const b = setup('round', [], [...RIM].slice(1).map(posLabel));
    expect(getFlips(b, RIM[0], BLACK)).toEqual([]);
  });

  it('外まわりの途中に空きがあれば、そこで止まる', () => {
    expect(getFlips(setup('round', ['d1'], ['a3', 'c1']), at('a4'), BLACK)).toEqual([]);
  });

  it('外まわりから内側への直線は、ふつうの盤と同じようにはさめる', () => {
    const b = setup('round', ['b5', 'e4'], ['b3', 'b4', 'c2', 'd3']);
    expect(labels(getFlips(b, at('b2'), BLACK))).toEqual(['b3', 'b4']);
    expect(labels(getFlips(b, at('b1'), BLACK))).toEqual([]); // 盤の外
  });

  it('返す駒は、置いた場所から近い順に並ぶ（めくれる順番）', () => {
    const b = setup('round', ['f1', 'a7'], []);
    for (const l of ['a3', 'b2', 'c1', 'd1', 'e1']) b[at(l)] = WHITE;
    expect(getFlipLines(b, at('a4'), BLACK).map((l) => l.map(posLabel))).toEqual([['a3', 'b2', 'c1', 'd1', 'e1']]);
  });
});

describe('くぼみ盤', () => {
  it('なくなった角の両どなり8マスは、一度置いたら返されない（新しい角）', () => {
    const corners = ['b1', 'g1', 'a2', 'h2', 'a7', 'h7', 'b8', 'g8'].map(at);
    let filled = 0;
    for (let s = 1; s <= 60; s++) {
      randomGame('notch', s, (before, after) => {
        for (const c of corners) if (before[c] !== EMPTY) { filled++; expect(after[c]).toBe(before[c]); }
      });
    }
    expect(filled).toBeGreaterThan(1000);
  });
});

describe('どの盤でも', () => {
  it('返る駒が、別に書いたルールの答えと一致する（重複もない）', () => {
    for (const k of KINDS) {
      const ring = k === 'round' ? outerRing(initialBoard(k)) : null;
      let checked = 0;
      for (let s = 1; s <= 40; s++) {
        randomGame(k, s * 7, (b) => {
          for (const p of [BLACK, WHITE] as Player[]) {
            for (let i = 0; i < CELLS; i++) {
              const got = getFlips(b, i, p).sort((x, y) => x - y);
              const want = referenceFlips(b, i, p, ring).sort((x, y) => x - y);
              if (got.length || want.length) { checked++; if (String(got) !== String(want)) expect({ k, pos: posLabel(i), got }).toEqual({ k, pos: posLabel(i), got: want }); }
            }
          }
        });
      }
      expect(checked).toBeGreaterThan(10000);
    }
  });

  it('最後まで対局でき、終局は両者とも置けないときだけ。穴の形は変わらない', () => {
    for (const k of KINDS) {
      const holes = initialBoard(k).map((c) => c === HOLE);
      for (let s = 1; s <= 100; s++) {
        const g = randomGame(k, s);
        expect(isGameOver(g.board)).toBe(true);
        expect(g.board.map((c) => c === HOLE)).toEqual(holes);
        const { black, white, empty } = countPieces(g.board);
        expect(black + white + empty).toBe(holes.filter((h) => !h).length);
        expect(g.moves.filter((m) => m.pos !== null).length).toBe(black + white - 4);
        expect(legalMoves(g.board, opponent(g.turn))).toEqual([]);
      }
    }
  });
});
