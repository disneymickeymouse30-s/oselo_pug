/**
 * 設定の保存（端末の localStorage。バックアップファイルにも一緒に入る）
 */
import { useEffect, useState } from 'react';
import type { BoardKind } from '../core/othello';
import { BOARD_KIND_BY_ID } from '../data/boardKinds';

export interface Settings {
  sound: boolean;
  /** BGM */
  music: boolean;
  showLegal: boolean;
  animation: boolean;
  /** タイトル画面で選んでいる盤 */
  board: BoardKind;
}

const KEY = 'pug-reversi:settings:v1';
const DEFAULTS: Settings = { sound: true, music: true, showLegal: true, animation: true, board: 'normal' };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== 'object') return DEFAULTS;
    const s: Settings = { ...DEFAULTS, ...v };
    return BOARD_KIND_BY_ID[s.board] ? s : { ...s, board: 'normal' };
  } catch { return DEFAULTS; }
}

export function useSettings() {
  const [s, set] = useState<Settings>(load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存不可でも続行 */ }
  }, [s]);
  return [s, (patch: Partial<Settings>) => set((prev) => ({ ...prev, ...patch }))] as const;
}
