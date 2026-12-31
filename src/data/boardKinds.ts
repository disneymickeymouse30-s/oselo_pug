/**
 * 盤の種類（タイトル画面で選ぶモード）の表示名と説明
 * ルールは core/othello.ts、絵は components/BoardArt.tsx。着せ替えの「オセロ盤」（data/items.ts）は色だけの別もの
 */
import type { BoardKind } from '../core/othello';

export interface BoardKindInfo { id: BoardKind; name: string; cells: number; desc: string }

export const BOARD_KINDS: BoardKindInfo[] = [
  { id: 'normal', name: 'ふつう盤', cells: 64, desc: 'いつものオセロ。角を取ると強い！' },
  { id: 'round', name: 'まんまる盤', cells: 52, desc: '外まわりは1本の線。カーブをまたいでもはさめるよ' },
  { id: 'notch', name: 'くぼみ盤', cells: 60, desc: '角の4マスがない盤。新しい「角」は8つ！' },
];

export const BOARD_KIND_BY_ID = Object.fromEntries(BOARD_KINDS.map((k) => [k.id, k])) as Record<BoardKind, BoardKindInfo>;
