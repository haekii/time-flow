import { getDisplay, randomTheme, type Theme } from './display';
import { clamp, hex, lerp3, WHITE, type RGB, type SceneSky } from './scene';
import { roomLight } from './sceneWindow';
import { now } from './time';

export type { RGB };

// 하루의 하늘색: [시각, 위, 아래, 빛]. 새벽은 차갑게, 오후·저녁은 약하게 따뜻하게 기운다.
// 6.2~6.8시와 17.7~18.3시에 밝음과 어두움이 빠르게 바뀐다.
const KEYS: [number, RGB, RGB, RGB][] = (
  [
    [0, '#07080b', '#1b1d24', '#dfe3ee'],
    [4, '#07080b', '#1b1d24', '#dfe3ee'],
    [5.4, '#16181e', '#5a5f6b', '#eef1f7'],
    [6.2, '#2c2f37', '#7d818b', '#f4f6fa'],
    [6.8, '#b4b8be', '#e4e4e2', '#ffffff'],
    [8.6, '#c6cacf', '#f3f1ed', '#ffffff'],
    [11.5, '#ececea', '#fbfbf9', '#ffffff'],
    [14.5, '#ececea', '#fbfbf9', '#ffffff'],
    [16.4, '#d9d1c4', '#efe5d4', '#fffaf0'],
    [17.7, '#b9ad9d', '#dccbb4', '#fff3df'],
    [18.3, '#37322f', '#8a7868', '#f7e6cf'],
    [19.3, '#1a1819', '#6e5b4e', '#f6e2c8'],
    [20.4, '#0c0c0e', '#2c2726', '#e9e0d6'],
    [21.4, '#07080b', '#1b1d24', '#dfe3ee'],
    [24, '#07080b', '#1b1d24', '#dfe3ee'],
  ] as [number, string, string, string][]
).map(([h, top, bottom, glow]) => [h, hex(top), hex(bottom), hex(glow)]);

export const PHASES = [
  { id: 'dawn', ko: '새벽', en: 'DAWN', from: 4, to: 6.5, show: 5.4 },
  { id: 'morning', ko: '아침', en: 'MORNING', from: 6.5, to: 11, show: 8.6 },
  { id: 'day', ko: '낮', en: 'DAY', from: 11, to: 15, show: 13 },
  {
    id: 'afternoon',
    ko: '오후',
    en: 'AFTERNOON',
    from: 15,
    to: 18,
    show: 16.4,
  },
  { id: 'evening', ko: '저녁', en: 'EVENING', from: 18, to: 21, show: 19.3 },
  { id: 'night', ko: '밤', en: 'NIGHT', from: 21, to: 28, show: 23.2 },
] as const;

export type PhaseId = (typeof PHASES)[number]['id'];

export function phaseOf(hour: number): (typeof PHASES)[number] {
  const h = ((hour % 24) + 24) % 24;
  return (
    PHASES.find(
      (p) => (h >= p.from && h < p.to) || (h + 24 >= p.from && h + 24 < p.to),
    ) ?? PHASES[5]
  );
}

function sampleSky(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = (h - a[0]) / (b[0] - a[0]);
  return {
    top: lerp3(a[1], b[1], t),
    bottom: lerp3(a[2], b[2], t),
    glow: lerp3(a[3], b[3], t),
  };
}

const lum = (c: RGB) => {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};

const INK_DARK: RGB = [17, 17, 18];
const INK_LIGHT: RGB = [240, 239, 235];

const realHour = () => {
  const d = now();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
};

/** 지금 향하고 있는 시각 (미리보기 중이면 그 시각) */
const targetHour = () => atmosphere.preview ?? realHour();

function themeNow(): Theme {
  const { theme } = getDisplay();
  return theme === 'auto'
    ? randomTheme(now(), phaseOf(targetHour()).id)
    : theme;
}

/** 화면 전체가 공유하는 현재 분위기. 캔버스 루프가 매 프레임 갱신한다. */
export const atmosphere = {
  hour: realHour(),
  preview: null as number | null,
  theme: 'horizon' as Theme,
  /** 창가 장면이 덮은 정도 (0 = 수평선, 1 = 창가) */
  windowness: 0,
  sky: { ...sampleSky(realHour()), night: 1 } as SceneSky,
  ink: INK_LIGHT as RGB,
  paper: [12, 12, 13] as RGB,
  dark: true,
};

const listeners = new Set<() => void>();
let snapshot = '';

function computeSnapshot() {
  return [
    phaseOf(atmosphere.hour).id,
    atmosphere.preview ?? 'live',
    atmosphere.dark ? 'd' : 'l',
    atmosphere.theme,
  ].join('|');
}

export function subscribeAtmosphere(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
export const atmosphereSnapshot = () => snapshot;

let applied = '';

function apply() {
  const sky = sampleSky(atmosphere.hour);
  const room = roomLight(atmosphere.hour);
  const win = atmosphere.windowness;
  // 글자 뒤에 놓이는 바탕의 대표 색. 잉크는 이 색과 대비가 더 큰 쪽으로 고른다
  const paper = lerp3(
    lerp3(sky.top, sky.bottom, 0.35),
    lerp3(room.wall, room.lit, 0.35),
    win,
  );
  const L = lum(paper);
  const dark =
    (L + 0.05) / (lum(INK_DARK) + 0.05) < (lum(INK_LIGHT) + 0.05) / (L + 0.05);
  atmosphere.sky = { ...sky, night: atmosphere.sky.night };
  atmosphere.paper = paper;
  atmosphere.dark = dark;
  atmosphere.ink = dark ? INK_LIGHT : INK_DARK;

  const surface = dark ? lerp3(paper, WHITE, 0.055) : lerp3(paper, WHITE, 0.62);
  const css = (c: RGB) => c.map((v) => Math.round(v)).join(' ');
  const edge = css(lerp3(sky.top, room.wall, win));
  const next = [css(paper), css(surface), css(atmosphere.ink), edge].join('|');
  if (next !== applied) {
    applied = next;
    const root = document.documentElement;
    root.style.setProperty('--paper-rgb', css(paper));
    root.style.setProperty('--surface-rgb', css(surface));
    root.style.setProperty('--ink-rgb', css(atmosphere.ink));
    root.style.colorScheme = dark ? 'dark' : 'light';
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', `rgb(${edge.replace(/ /g, ',')})`);
  }
  const s = computeSnapshot();
  if (s !== snapshot) {
    snapshot = s;
    listeners.forEach((l) => l());
  }
}

/** v 를 goal 쪽으로 sec 초에 걸쳐 일정하게 옮긴다 */
const toward = (v: number, goal: number, dt: number, sec: number) =>
  v + clamp(goal - v, -dt / sec, dt / sec);

/** 한 프레임 진행. 미리보기 시각으로는 하루를 빠르게 감듯 이동한다. 값이 움직이는 중이면 true. */
export function stepAtmosphere(dt: number): boolean {
  const target = targetHour();
  let d = target - atmosphere.hour;
  d = ((((d + 12) % 24) + 24) % 24) - 12;
  const winding = Math.abs(d) > 0.004;
  if (winding)
    atmosphere.hour =
      (atmosphere.hour + d * (1 - Math.exp(-dt * 2.6)) + 24) % 24;
  else atmosphere.hour = target;

  atmosphere.theme = themeNow();
  const win = atmosphere.theme === 'window' ? 1 : 0;
  const mixing = atmosphere.windowness !== win;
  atmosphere.windowness = toward(atmosphere.windowness, win, dt, 1.1);
  apply();
  const night = atmosphere.dark ? 1 : 0;
  const turning = atmosphere.sky.night !== night;
  atmosphere.sky.night = toward(atmosphere.sky.night, night, dt, 0.5);
  return winding || mixing || turning;
}

/** 다른 시간대의 화면을 본다. null 이면 지금 시각으로 돌아간다. 저장하지 않으므로 새로 열면 지금 시각이다. */
export function setPreview(hour: number | null) {
  atmosphere.preview = hour;
  atmosphere.theme = themeNow();
  apply();
}

// 첫 화면은 넘어가는 움직임 없이 바로 그 모습으로 시작한다
atmosphere.theme = themeNow();
atmosphere.windowness = atmosphere.theme === 'window' ? 1 : 0;
apply();
atmosphere.sky.night = atmosphere.dark ? 1 : 0;
