import { rgba, seeded } from './canvas';
import {
  BLACK,
  clamp,
  hex,
  lerp,
  lerp3,
  phaseWeights,
  TAU,
  vertical,
  WHITE,
  type RGB,
  type SceneSky,
} from './scene';

type Room = {
  wall: RGB;
  lit: RGB;
  x: number;
  y: number;
  w: number;
  h: number;
  skew: number;
  turn: number;
  leaf: number;
  bars: number;
};
const room = (
  wall: string,
  lit: string,
  x: number,
  y: number,
  w: number,
  h: number,
  skew: number,
  turn: number,
  leaf: number,
  bars: number,
): Room => ({
  wall: hex(wall),
  lit: hex(lit),
  x,
  y,
  w,
  h,
  skew,
  turn,
  leaf,
  bars,
});

// 시간대마다 벽과 빛의 색, 창빛이 놓이는 자리와 기울기. 해가 낮을수록 빛이 옆으로 눕는다.
const ROOMS: Room[] = [
  room('#1c1f25', '#4c525e', 0.3, 0.5, 0.78, 0.36, -0.42, -0.1, 0.35, 1),
  room('#c9ccd1', '#fffefb', 0.34, 0.2, 0.74, 0.62, -0.62, 0.1, 0.9, 1),
  room('#d9d9d6', '#ffffff', 0.06, -0.04, 0.9, 0.98, 0.04, 0.02, 1.5, 0.35),
  room('#c3b6a3', '#fff3dc', -0.1, 0.1, 0.66, 0.84, 0.74, -0.12, 0.9, 1),
  room('#1d1918', '#6b5443', -0.16, 0.5, 0.86, 0.3, 0.7, -0.2, 0.7, 1),
  room('#0b0c10', '#343945', 0.2, 0.46, 0.6, 0.42, -0.3, 0.06, 0.6, 1),
];

const rnd = seeded(77123);
const BRANCHES = Array.from({ length: 7 }, () => ({
  x: rnd() * 1.1 - 0.05,
  y: rnd() * 0.9,
  a: 0.5 + rnd() * 1.5,
  len: 0.5 + rnd() * 0.4,
  phase: rnd() * TAU,
  leaves: Array.from({ length: 13 }, () => ({
    size: rnd(),
    a: rnd(),
    speed: rnd(),
  })),
}));
const DUST = Array.from({ length: 70 }, () => ({
  x: rnd(),
  y: rnd(),
  size: rnd(),
  phase: rnd() * TAU,
}));

// 방의 밝기는 해 뜰 때(6.2~6.8시)와 해 질 때(17.7~18.3시) 빠르게 넘어간다.
// 천천히 섞이면 벽이 어중간한 회색으로 오래 머물러 글자가 어느 색이어도 흐려 보인다.
const TWILIGHT: [number, number][] = [
  [0, 0],
  [5.4, 5.4],
  [6.2, 5.9],
  [6.8, 8.1],
  [8.6, 8.6],
  [16.4, 16.4],
  [17.7, 17.1],
  [18.3, 18.7],
  [19.3, 19.3],
  [24, 24],
];
function lightHour(h: number) {
  const i = Math.max(
    1,
    TWILIGHT.findIndex(([at]) => at > h),
  );
  const [a, va] = TWILIGHT[i - 1];
  const [b, vb] = TWILIGHT[i];
  return lerp(va, vb, (h - a) / (b - a));
}

const blend = (w: number[], key: 'wall' | 'lit'): RGB =>
  w.reduce<RGB>(
    (s, v, i) => [
      s[0] + ROOMS[i][key][0] * v,
      s[1] + ROOMS[i][key][1] * v,
      s[2] + ROOMS[i][key][2] * v,
    ],
    [0, 0, 0],
  );

/** 그 시각의 벽 색과 창빛 색 */
export function roomLight(hour: number): { wall: RGB; lit: RGB } {
  const w = phaseWeights(lightHour(hour));
  return { wall: blend(w, 'wall'), lit: blend(w, 'lit') };
}

/** 창빛과 그림자는 낮은 해상도로 그린 뒤 키워서, 실제 그림자처럼 가장자리를 부드럽게 만든다 */
const SOFT = 0.34;

/** 창가: 벽에 드리운 창빛과 나뭇잎 그림자가 시간에 따라 눕고 길어진다. buf 는 부르는 쪽마다 하나씩 갖는다 */
export function drawWindow(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  hour: number,
  t: number,
  sky: SceneSky,
  buf: HTMLCanvasElement,
) {
  const bw = Math.max(1, Math.round(W * SOFT));
  const bh = Math.max(1, Math.round(H * SOFT));
  if (buf.width !== bw || buf.height !== bh) {
    buf.width = bw;
    buf.height = bh;
  }
  const b = buf.getContext('2d');
  if (!b) return;
  b.setTransform(bw / W, 0, 0, bh / H, 0, 0);
  drawRoom(b, W, H, hour, t, sky);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(buf, 0, 0, W, H);
  ctx.restore();

  // 빛 속의 먼지
  const [dawn, morning, day, afternoon, evening, night] = phaseWeights(hour);
  const a =
    morning * 0.7 +
    day * 0.6 +
    afternoon +
    evening * 0.6 +
    dawn * 0.3 +
    night * 0.25;
  const c = lerp3(WHITE, sky.glow, sky.night);
  for (const d of DUST) {
    const x =
      ((d.x + t * 0.006 * (0.4 + d.size)) % 1) * W +
      Math.sin(t * 0.3 + d.phase) * 9;
    const y = ((((d.y - t * 0.008 * (0.3 + d.size)) % 1) + 1) % 1) * H;
    ctx.fillStyle = rgba(
      c,
      a * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.8 + d.phase), 2)),
    );
    ctx.beginPath();
    ctx.arc(x, y, 0.6 + d.size * 1.3, 0, TAU);
    ctx.fill();
  }
}

function drawRoom(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  hour: number,
  t: number,
  sky: SceneSky,
) {
  const w = phaseWeights(hour);
  const [dawn, morning, , , evening, night] = w;
  const at = (k: 'x' | 'y' | 'w' | 'h' | 'skew' | 'turn' | 'leaf' | 'bars') =>
    w.reduce((s, v, i) => s + v * ROOMS[i][k], 0);
  const { wall, lit } = roomLight(hour);
  const M = Math.min(W, H * 0.62);

  ctx.fillStyle = rgba(wall, 1);
  ctx.fillRect(0, 0, W, H);
  const ambient = ctx.createLinearGradient(0, 0, W, H);
  ambient.addColorStop(0, rgba(lit, 0.2));
  ambient.addColorStop(1, rgba(BLACK, lerp(0.07, 0.3, sky.night)));
  ctx.fillStyle = ambient;
  ctx.fillRect(0, 0, W, H);

  // 창빛: 두 칸 세 줄의 창이 벽에 비스듬히 눕는다
  const ww = at('w') * M * (W > M * 1.3 ? 1.5 : 1);
  const hh = at('h') * H;
  const breathe = 0.97 + 0.03 * Math.sin(t * 0.35);
  ctx.save();
  ctx.transform(
    ww,
    at('turn') * hh * 0.6,
    at('skew') * hh * 0.62,
    hh,
    (W - M) * 0.42 + at('x') * M + Math.sin(t * 0.12) * 4,
    at('y') * H,
  );
  const gap = 0.05 * at('bars');
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 3; j++) {
      const y = j / 3 + gap * 0.35;
      const ph = 1 / 3 - gap * 0.7;
      ctx.fillStyle = vertical(ctx, y, y + ph, [
        [0, lit, breathe * (1 - j * 0.04)],
        [1, lit, breathe * (0.95 - j * 0.06)],
      ]);
      ctx.fillRect(i / 2 + gap / 2, y, 1 / 2 - gap, ph);
    }
  }
  ctx.restore();

  // 커튼: 천천히 부푸는 세로 주름
  const curtain = morning * 0.5 + evening * 0.6 + night * 0.5 + dawn * 0.8;
  for (let i = 0; i < 9; i++) {
    const x = W * (i / 8) + Math.sin(t * 0.4 + i * 0.9) * M * 0.05;
    const k = M * 0.05 * (1 + 0.5 * Math.sin(t * 0.3 + i));
    const g = ctx.createLinearGradient(x - k, 0, x + k, 0);
    g.addColorStop(0, rgba(wall, 0));
    g.addColorStop(0.5, rgba(wall, 0.42 * curtain));
    g.addColorStop(1, rgba(wall, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - k, 0, k * 2, H);
  }

  // 나뭇잎 그림자
  const leaf = at('leaf');
  const count = Math.min(BRANCHES.length, 3 + leaf * 3);
  BRANCHES.forEach((q, i) => {
    if (i >= count) return;
    const L = q.len * M;
    const sway =
      Math.sin(t * 0.55 + q.phase) * 0.09 +
      Math.sin(t * 1.3 + q.phase * 2) * 0.03;
    ctx.save();
    ctx.translate(q.x * W, q.y * H - L * 0.3);
    ctx.rotate(q.a + at('skew') * 0.5 + sway);
    ctx.fillStyle = ctx.strokeStyle = rgba(
      wall,
      0.8 * clamp(count - i) * clamp(leaf),
    );
    ctx.lineWidth = M * 0.009;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(L * 0.5, L * 0.1, L, 0);
    ctx.stroke();
    q.leaves.forEach((v, n) => {
      const u = (n + 1) / 13;
      const z = M * (0.13 + v.size * 0.08);
      ctx.save();
      ctx.translate(L * u, L * 0.2 * u * (1 - u));
      ctx.rotate(
        (n % 2 ? 1 : -1) * (0.7 + v.a * 0.5) +
          Math.sin(t * (1 + v.speed) + n + q.phase) * 0.14,
      );
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(z * 0.5, -z * 0.36, z, 0);
      ctx.quadraticCurveTo(z * 0.5, z * 0.36, 0, 0);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  });

  // 밤: 창밖을 지나는 차의 불빛
  const car = ((t + 5) % 10) / 3.4;
  if (night > 0.3 && car < 1) {
    const x = lerp(-0.7, 1.3, car * car * (3 - 2 * car)) * W;
    const g = ctx.createLinearGradient(x, 0, x + M * 0.6, 0);
    g.addColorStop(0, rgba(lit, 0));
    g.addColorStop(
      0.5,
      rgba(lerp3(lit, WHITE, 0.25), 0.6 * night * Math.sin(Math.PI * car)),
    );
    g.addColorStop(1, rgba(lit, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, H * 0.4);
    ctx.lineTo(x + M * 0.6, H * 0.4);
    ctx.lineTo(x + M * 0.45, H);
    ctx.lineTo(x - M * 0.15, H);
    ctx.fill();
  }
}
