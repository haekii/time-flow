import { useSyncExternalStore } from 'react';
import { useMedia } from '../components/ui';

/*
 * 화면 설정: 배경 테마와 시계 레이아웃. 기록이 아니라 기기마다 다른 취향이라 이 기기에만 저장한다.
 */
export type Theme = 'horizon' | 'window';
export type Layout = 'wide' | 'tall';
export type Display = { theme: Theme | 'auto'; layout: Layout | 'auto' };

export const THEMES: { id: Theme; ko: string }[] = [
  { id: 'horizon', ko: '수평선' },
  { id: 'window', ko: '창가' },
];
export const LAYOUTS: { id: Layout; ko: string }[] = [
  { id: 'wide', ko: '가로' },
  { id: 'tall', ko: '세로' },
];

const KEY = 'heureum:display';

function load(): Display {
  let raw: Partial<Display> | null = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    // 읽을 수 없으면 기본값으로
  }
  return {
    theme: THEMES.find((t) => t.id === raw?.theme)?.id ?? 'auto',
    layout: LAYOUTS.find((l) => l.id === raw?.layout)?.id ?? 'auto',
  };
}

let current = load();
const listeners = new Set<() => void>();

export const getDisplay = () => current;

export function setDisplay(patch: Partial<Display>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // 저장하지 못해도 이번에는 그대로 쓴다
  }
  listeners.forEach((l) => l());
}

export function useDisplay(): Display {
  return useSyncExternalStore((cb) => {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  }, getDisplay);
}

/** 지금 보여 줄 레이아웃. 자동이면 휴대폰은 세로, 넓은 화면은 가로 */
export function useLayout(): Layout {
  const { layout } = useDisplay();
  const phone = useMedia('(max-width: 560px)');
  return layout === 'auto' ? (phone ? 'tall' : 'wide') : layout;
}

/**
 * 자동 테마: 날짜와 시간대로 뽑는다. 시간대가 바뀔 때마다 새로 뽑히지만,
 * 같은 시간대 안에서는 새로고침해도 배경이 바뀌지 않는다.
 */
export function randomTheme(date: Date, phase: string): Theme {
  // 밤은 자정을 넘어 이어지므로 새벽 4시를 하루의 시작으로 본다
  const day = new Date(date.getTime() - 4 * 3600000);
  const seed = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}/${phase}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++)
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return THEMES[((h ^ (h >>> 16)) >>> 0) % THEMES.length].id;
}
