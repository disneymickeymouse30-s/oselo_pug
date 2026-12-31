/**
 * 盤の絵（SVG）
 * - まんまる盤・くぼみ盤の枠とマス（対局画面では、この上に透明なマスのボタンを重ねる）
 * - タイトル画面の盤えらびのアイコン（3種類とも）
 *
 * 座標は1マス＝1で、左上のマスの角が (0,0)、盤の中心が (4,4)。
 * 色は着せ替えの CSS 変数を使うので、どのテーマでもふつうの盤と同じ色になる。
 */
import { memo, useId, type CSSProperties } from 'react';
import { BLACK, CELLS, HOLE, RIM, WHITE, colOf, idx, initialBoard, rowOf, type BoardKind } from '../core/othello';

type Pt = [number, number];

/** まんまる盤の、マスがある円の半径 */
const R = 4.3;
/** 木の枠の太さ */
const FRAME = { normal: 0.27, round: 0.29, notch: 0.27 } as const;
/** マスとマスのあいだの線の太さ、マスの角の丸み */
const LINE = 0.05;
const CORNER = 0.08;

// ---------------- 形の計算 ----------------

/** 角を丸めた多角形。r は頂点ごとの丸みの半径 */
function roundedPath(pts: Pt[], r: number[]): string {
  const toward = (a: Pt, b: Pt, d: number): Pt => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [a[0] + ((b[0] - a[0]) / len) * d, a[1] + ((b[1] - a[1]) / len) * d];
  };
  const at = (i: number) => pts[(i + pts.length) % pts.length];
  return `${pts.map((p, i) => `${i ? 'L' : 'M'}${toward(p, at(i - 1), r[i])}Q${p} ${toward(p, at(i + 1), r[i])}`).join('')}Z`;
}

/** くぼみ盤の輪郭。d だけ外へ広げる。out / dent は出っぱった角・くぼんだ角の丸み */
function notchPath(d: number, out: number, dent: number): string {
  const a = -d, b = 1 - d, c = 7 + d, e = 8 + d;
  const pts: Pt[] = [[b, a], [c, a], [c, b], [e, b], [e, c], [c, c], [c, e], [b, e], [b, c], [a, c], [a, b], [b, b]];
  return roundedPath(pts, pts.map((_, i) => (i % 3 === 2 ? dent : out)));
}

/** へこみのない多角形を、内側へ d だけ縮める */
function shrink(poly: Pt[], d: number): Pt[] {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length;
  const cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  // 各辺を ax + by = c の形にして、中心のほうへ d ずらす
  const sides = poly.map(([x, y], i) => {
    const [x2, y2] = poly[(i + 1) % poly.length];
    const len = Math.hypot(x2 - x, y2 - y) * Math.sign((y - y2) * (cx - x) + (x2 - x) * (cy - y));
    const a = (y - y2) / len, b = (x2 - x) / len;
    return [a, b, a * x + b * y + d];
  });
  return sides.map(([a, b, c], i) => {
    const [a0, b0, c0] = sides[(i + sides.length - 1) % sides.length];
    const det = a0 * b - a * b0;
    return [(c0 * b - c * b0) / det, (a0 * c - a * c0) / det];
  });
}

/** まんまる盤の外まわり20マスの形。左上の3マスだけ決めて、残りは回転・裏返しで写す */
const RIM_SHAPES: Map<number, Pt[]> = (() => {
  const onArc = (t: number): Pt => [4 + R * Math.cos(t), 4 + R * Math.sin(t)];
  const arc = (from: number, to: number) => Array.from({ length: 9 }, (_, i) => onArc(from + ((to - from) * i) / 8));
  const top = -Math.PI / 2;
  const c1d1 = -Math.acos(-1 / R); // c1 と d1 のさかい：格子の線をそのまま上へのばす
  const b2c1 = -Math.PI + Math.atan2(3, 2); // b2 と c1 のさかい：格子の交点 (2,1) から、中心と反対のほうへのばす
  const a3b2 = -Math.PI + Math.atan2(2, 3);
  const base: [number, number, Pt[]][] = [
    [1, 1, [[1, 2], [2, 2], [2, 1], ...arc(b2c1, a3b2)]],
    [0, 2, [[2, 1], [3, 1], ...arc(c1d1, b2c1)]],
    [0, 3, [[3, 1], [4, 1], ...arc(top, c1d1)]],
  ];
  const out = new Map<number, Pt[]>();
  for (const [r, c, poly] of base) {
    for (let s = 0; s < 8; s++) {
      const turn = ([x, y]: Pt, size: number): Pt => {
        const [u, v] = s & 4 ? [y, x] : [x, y];
        return [s & 1 ? size - u : u, s & 2 ? size - v : v];
      };
      const [col, row] = turn([c, r], 7);
      out.set(idx(row, col), poly.map((p) => turn(p, 8)));
    }
  }
  return out;
})();

/** マスの形（線の分だけ内側に縮めて、角は同じ色のふち取りで丸める） */
const cellPath = (kind: BoardKind, i: number) => {
  const d = LINE / 2 + CORNER, side = 1 - 2 * d;
  const rim = kind === 'round' && RIM_SHAPES.get(i);
  return rim
    ? `M${shrink(rim, d).map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join('L')}Z`
    : `M${colOf(i) + d} ${rowOf(i) + d}h${side}v${side}h${-side}Z`;
};

const circlePath = (r: number) => `M${4 - r} 4a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
const squarePath = (d: number, r: number) => roundedPath([[-d, -d], [8 + d, -d], [8 + d, 8 + d], [-d, 8 + d]], [r, r, r, r]);

const OUTLINE: Record<BoardKind, { frame: string; area: string }> = {
  normal: { frame: squarePath(FRAME.normal, 0.7), area: squarePath(LINE / 2, 0.25) },
  round: { frame: circlePath(R + FRAME.round), area: circlePath(R + LINE / 2) },
  notch: { frame: notchPath(FRAME.notch, 0.42, 0.2), area: notchPath(LINE / 2, 0.16, 0.05) },
};

/** 盤の中心から絵の端まで */
const HALF: Record<BoardKind, number> = { normal: 4 + FRAME.normal, round: R + FRAME.round, notch: 4 + FRAME.notch };

/** 絵の端から 8×8 の格子までの余白（絵の幅に対する割合）。ボタンの格子をぴったり重ねるのに使う */
export const gridInset = (kind: BoardKind) => `${((HALF[kind] - 4) / (2 * HALF[kind])) * 100}%`;

// ---------------- 絵 ----------------

export const BoardArt = memo(function BoardArt({ kind, pieces }: {
  kind: BoardKind;
  /** 初期配置の駒も描く（アイコン用） */
  pieces?: boolean;
}) {
  const id = useId();
  const h = HALF[kind];
  const start = initialBoard(kind);
  const cells = Array.from({ length: CELLS }, (_, i) => i).filter((i) => start[i] !== HOLE);
  return (
    <svg className="board-art" viewBox={`${4 - h} ${4 - h} ${2 * h} ${2 * h}`} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}f`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="var(--frame-1, #8a5a3c)" />
          <stop offset="1" stopColor="var(--frame-2, #5a3a28)" />
        </linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}c`}><path d={OUTLINE[kind].frame} /></clipPath>
      </defs>
      <path d={OUTLINE[kind].frame} fill={`url(#${id}f)`} />
      {/* 木枠の上のふちに入る光 */}
      <path d={OUTLINE[kind].frame} fill="none" stroke={`url(#${id}g)`} strokeWidth="0.1" clipPath={`url(#${id}c)`} />
      <path d={OUTLINE[kind].area} fill="var(--cell-line, #3a7d30)" />
      {/* マスは市松もようの色ごとに1つの形にまとめる（1マスずつ要素を作るより軽い） */}
      {['var(--cell, #7cbf5e)', 'var(--cell-alt, #75b958)'].map((fill, alt) => (
        <path
          key={fill} fill={fill} stroke={fill} strokeWidth={2 * CORNER} strokeLinejoin="round"
          d={cells.filter((i) => (rowOf(i) + colOf(i)) % 2 === alt).map((i) => cellPath(kind, i)).join('')}
        />
      ))}
      {kind === 'round' && <circle className="rim-guide" cx="4" cy="4" r="3.72" />}
      {pieces && cells.filter((i) => start[i] === BLACK || start[i] === WHITE).map((i) => (
        <circle key={i} cx={colOf(i) + 0.5} cy={rowOf(i) + 0.5} r="0.42" fill={start[i] === BLACK ? '#2f2724' : '#fbefd9'} />
      ))}
    </svg>
  );
});

// ---------------- まんまる盤の外まわりのマス ----------------

/** 駒をマスのまん中に見せるための、外側へのずらし（マスの大きさに対する割合） */
const nudgeOf = (i: number): Pt => {
  const x = colOf(i) - 3.5, y = rowOf(i) - 3.5; // 盤の中心から見た位置
  const ax = Math.abs(x), ay = Math.abs(y);
  if (ax === ay) return [Math.sign(x) * 0.11, Math.sign(y) * 0.11]; // b2 など、ななめの4マス
  if (Math.min(ax, ay) > 1) return [0, 0]; // c1 など（もとの位置でまん中）
  return ax > ay ? [Math.sign(x) * 0.13, 0] : [0, Math.sign(y) * 0.13]; // d1 など
};

/** さわれる範囲の要素を、マスから上下左右にはみ出させる幅 */
const HIT = 0.6;

/** 外まわりのマスのボタンにつけるスタイル。shift＝位置のずらし、hit＝見た目のマスと同じ形の「さわれる範囲」 */
export const RIM_STYLE: Map<number, { shift: CSSProperties; hit: CSSProperties }> = new Map(RIM.map((i) => {
  const [dx, dy] = nudgeOf(i);
  const pct = (v: number) => `${(((v + HIT) / (1 + 2 * HIT)) * 100).toFixed(2)}%`;
  const clip = RIM_SHAPES.get(i)!.map(([x, y]) => `${pct(x - colOf(i) - dx)} ${pct(y - rowOf(i) - dy)}`);
  return [i, { shift: { left: `${dx * 100}%`, top: `${dy * 100}%` }, hit: { inset: `${-HIT * 100}%`, clipPath: `polygon(${clip.join(',')})` } }];
}));
