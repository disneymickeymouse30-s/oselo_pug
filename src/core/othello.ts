/**
 * PUG REVERSI — オセロのコアロジック
 * React に依存しない純粋な関数だけで構成（テスト・Worker・将来のオンライン対戦で共有）
 *
 * 盤面は長さ64の配列。index = row * 8 + col（左上が0）
 * 0 = 空, 1 = 黒パグ, 2 = 白パグ, 3 = 盤にないマス。黒が先手。
 */

export const EMPTY = 0 as const;
export const BLACK = 1 as const;
export const WHITE = 2 as const;
/** 盤にないマス（まんまる盤・くぼみ盤の四すみ）。駒は置けず、線もここで止まる */
export const HOLE = 3 as const;
export type Player = typeof BLACK | typeof WHITE;
export type Cell = typeof EMPTY | Player | typeof HOLE;
export type Board = Cell[];

export const SIZE = 8;
export const CELLS = SIZE * SIZE;

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

export const opponent = (p: Player): Player => (p === BLACK ? WHITE : BLACK);
export const idx = (r: number, c: number) => r * SIZE + c;
export const rowOf = (i: number) => Math.floor(i / SIZE);
export const colOf = (i: number) => i % SIZE;

// ---------------------------------------------------------------
// 盤の種類
//   normal : ふつうの盤（8×8・64マス）
//   round  : まんまる盤（四すみを3マスずつけずった52マス）。
//            外まわりの20マスは輪でつながっていて、丸いところも直線と同じようにはさんで返せる
//   notch  : くぼみ盤（角の4マスだけがない60マス）。返し方はふつうの盤と同じ
// ---------------------------------------------------------------

export type BoardKind = 'normal' | 'round' | 'notch';

const HOLES: Record<BoardKind, readonly number[]> = {
  normal: [],
  round: [0, 1, 8, 6, 7, 15, 48, 56, 57, 55, 62, 63],
  notch: [0, 7, 56, 63],
};

/** まんまる盤の外まわり（c1 から時計回りに1周・20マス） */
export const RIM: readonly number[] = [2, 3, 4, 5, 14, 23, 31, 39, 47, 54, 61, 60, 59, 58, 49, 40, 32, 24, 16, 9];

/** 盤の種類は四すみの穴の形で決まる。盤面だけで分かるので、CPU や Worker に種類を渡し忘れることがない */
export const kindOf = (b: Board): BoardKind => (b[0] !== HOLE ? 'normal' : b[1] === HOLE ? 'round' : 'notch');

/** pos から出る線の一覧（それぞれ pos に近い順のマス番号）。駒を返せない1マスだけの線は省く */
function linesFrom(kind: BoardKind, pos: number): number[][] {
  const holes = HOLES[kind];
  if (holes.includes(pos)) return [];
  // まんまる盤の外まわりからは、右回り・左回りの2本（自分をのぞく1周分）
  const at = kind === 'round' ? RIM.indexOf(pos) : -1;
  const rim = at < 0 ? [] : [1, RIM.length - 1].map((step) =>
    Array.from({ length: RIM.length - 1 }, (_, k) => RIM[(at + step * (k + 1)) % RIM.length]));
  const straight = DIRS.map(([dr, dc]) => {
    const line: number[] = [];
    for (let r = rowOf(pos) + dr, c = colOf(pos) + dc; r >= 0 && r < SIZE && c >= 0 && c < SIZE; r += dr, c += dc) {
      if (holes.includes(idx(r, c))) break;
      line.push(idx(r, c));
    }
    return line;
  }).filter((l) => l.length > 1 && !rim.some((x) => x[0] === l[0])); // 外まわりに沿う直線は、輪の線にふくまれている
  return [...straight, ...rim];
}

const LINES: Partial<Record<BoardKind, number[][][]>> = {};
/** 全マスの線の一覧。使う盤の分だけ、はじめて使うときに作っておく */
const linesOf = (kind: BoardKind) => (LINES[kind] ??= Array.from({ length: CELLS }, (_, pos) => linesFrom(kind, pos)));

/** 標準の初期配置（d4=白, e4=黒, d5=黒, e5=白） */
export function initialBoard(kind: BoardKind = 'normal'): Board {
  const b: Board = new Array(CELLS).fill(EMPTY);
  for (const h of HOLES[kind]) b[h] = HOLE;
  b[idx(3, 3)] = WHITE;
  b[idx(3, 4)] = BLACK;
  b[idx(4, 3)] = BLACK;
  b[idx(4, 4)] = WHITE;
  return b;
}

/** その位置に置いたときに裏返る石を、線ごとに近い順でまとめたもの（置けない場合は空配列） */
export function getFlipLines(board: Board, pos: number, player: Player): number[][] {
  if (pos < 0 || pos >= CELLS || board[pos] !== EMPTY) return [];
  const opp = opponent(player);
  const out: number[][] = [];
  for (const line of linesOf(kindOf(board))[pos]) {
    let n = 0;
    while (n < line.length && board[line[n]] === opp) n++;
    if (n > 0 && n < line.length && board[line[n]] === player) out.push(line.slice(0, n));
  }
  return out;
}

/** その位置に置いたときに裏返る石の index 一覧（置けない場合は空配列） */
export function getFlips(board: Board, pos: number, player: Player): number[] {
  return getFlipLines(board, pos, player).flat();
}

export function isLegal(board: Board, pos: number, player: Player): boolean {
  return getFlips(board, pos, player).length > 0;
}

export function legalMoves(board: Board, player: Player): number[] {
  const moves: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === EMPTY && getFlips(board, i, player).length > 0) moves.push(i);
  }
  return moves;
}

/** 石を置いた新しい盤面を返す（元の盤面は変更しない）。不正な手なら null */
export function applyMove(board: Board, pos: number, player: Player): { board: Board; flipped: number[] } | null {
  const flipped = getFlips(board, pos, player);
  if (flipped.length === 0) return null;
  const next = board.slice() as Board;
  next[pos] = player;
  for (const f of flipped) next[f] = player;
  return { board: next, flipped };
}

export function countPieces(board: Board): { black: number; white: number; empty: number } {
  let black = 0;
  let white = 0;
  let empty = 0;
  for (const c of board) {
    if (c === BLACK) black++;
    else if (c === WHITE) white++;
    else if (c === EMPTY) empty++;
  }
  return { black, white, empty };
}

export function isGameOver(board: Board): boolean {
  return legalMoves(board, BLACK).length === 0 && legalMoves(board, WHITE).length === 0;
}

export type Winner = Player | 'draw';
export function winnerOf(board: Board): Winner {
  const { black, white } = countPieces(board);
  if (black > white) return BLACK;
  if (white > black) return WHITE;
  return 'draw';
}

// ---------------------------------------------------------------
// 対局の状態管理（1手ごとのスナップショットで「1手戻す」を実現）
// ---------------------------------------------------------------

export interface MoveRecord {
  player: Player;
  pos: number | null; // null = パス
  flipped: number[];
}

export interface GameState {
  board: Board;
  turn: Player;
  /** 直前の手（演出用） */
  lastMove: MoveRecord | null;
  /** この局面に至るまでの手の記録 */
  moves: MoveRecord[];
  over: boolean;
}

export function newGame(kind: BoardKind = 'normal'): GameState {
  return { board: initialBoard(kind), turn: BLACK, lastMove: null, moves: [], over: false };
}

/**
 * 手を打ち、必要なら自動でパスを処理した次の状態を返す。
 * - 次の手番に合法手がなく、相手にはある → パス（記録に残す）
 * - 両者とも合法手なし → 終局
 */
export function playMove(state: GameState, pos: number): GameState | null {
  if (state.over) return null;
  const res = applyMove(state.board, pos, state.turn);
  if (!res) return null;
  const rec: MoveRecord = { player: state.turn, pos, flipped: res.flipped };
  const moves = [...state.moves, rec];
  let turn = opponent(state.turn);
  if (legalMoves(res.board, turn).length === 0) {
    if (legalMoves(res.board, state.turn).length === 0) {
      return { board: res.board, turn, lastMove: rec, moves, over: true };
    }
    moves.push({ player: turn, pos: null, flipped: [] });
    turn = state.turn;
  }
  return { board: res.board, turn, lastMove: rec, moves, over: false };
}

/** 直前の着手でパスが発生したか（UI でお知らせを出すため） */
export function passedAfterLastMove(state: GameState): Player | null {
  const last = state.moves[state.moves.length - 1];
  return last && last.pos === null ? last.player : null;
}

export const COL_LABELS = 'abcdefgh';
export const posLabel = (i: number) => `${COL_LABELS[colOf(i)]}${rowOf(i) + 1}`;
