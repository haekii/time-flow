import { rgba } from './canvas';

/* 배경 장면(수평선·창가)이 함께 쓰는 도구 */

export type RGB = [number, number, number];
export type SceneSky = {
  top: RGB;
  bottom: RGB;
  glow: RGB;
  /** 0 = 밝은 화면(먹색 글자), 1 = 어두운 화면(흰 글자). 그 사이는 넘어가는 중 */
  night: number;
};

export const TAU = Math.PI * 2;
export const WHITE: RGB = [255, 255, 255];
export const BLACK: RGB = [0, 0, 0];

export const hex = (s: string): RGB => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
];
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: RGB, b: RGB, t: number): RGB => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

/** 시간대마다 그 모습이 가장 또렷한 시각: 새벽·아침·낮·오후·저녁·밤 */
const PEAKS = [5.4, 8.6, 13, 16.4, 19.3, 23.2];

/** 여섯 시간대의 세기 (합이 1). 이웃한 시간대끼리 부드럽게 섞인다 */
export function phaseWeights(hour: number): number[] {
  const n = PEAKS.length;
  const w = Array<number>(n).fill(0);
  const h = hour < PEAKS[0] ? hour + 24 : hour;
  for (let i = 0; i < n; i++) {
    const a = PEAKS[i];
    const b = PEAKS[(i + 1) % n] + (i === n - 1 ? 24 : 0);
    if (h < a || h >= b) continue;
    const x = (h - a) / (b - a);
    const t = x * x * (3 - 2 * x);
    w[i] = 1 - t;
    w[(i + 1) % n] = t;
  }
  return w;
}

export function radial(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  stops: [number, string][],
) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, c] of stops) g.addColorStop(at, c);
  return g;
}

/** 위에서 아래로 흐르는 그라데이션 */
export function vertical(
  ctx: CanvasRenderingContext2D,
  y0: number,
  y1: number,
  stops: [number, RGB, number][],
) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [at, c, a] of stops) g.addColorStop(at, rgba(c, a));
  return g;
}

const GRAIN = 160;
let tile: HTMLCanvasElement | null = null;
function grainTile() {
  if (tile) return tile;
  tile = document.createElement('canvas');
  tile.width = tile.height = GRAIN;
  const g = tile.getContext('2d')!;
  const img = g.createImageData(GRAIN, GRAIN);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 90 + Math.random() * 76;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tile;
}

/** 필름 그레인 */
export function drawGrain(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  alpha: number,
  t: number,
) {
  const pat = ctx.createPattern(grainTile(), 'repeat');
  if (!pat) return;
  const n = Math.floor(t * 12);
  const ox = (n * 67) % GRAIN;
  const oy = (n * 101) % GRAIN;
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = alpha;
  ctx.translate(-ox, -oy);
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, W + GRAIN, H + GRAIN);
  ctx.restore();
}
