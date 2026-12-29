import { rgba, seeded } from './canvas';
import {
  BLACK,
  clamp,
  lerp,
  lerp3,
  phaseWeights,
  radial,
  TAU,
  vertical,
  WHITE,
  type RGB,
  type SceneSky,
} from './scene';

/**
 * 해와 달이 지나는 자리 (화면 폭의 비율): [해가 뜨는 곳, 해가 옮겨 가는 폭, 달이 뜨는 곳, 달이 옮겨 가는 폭, 달의 높이(화면 높이의 비율)].
 * 큰 글자에 가리지 않게 레이아웃과 화면 폭마다 다르다.
 */
export type SkyPath = [number, number, number, number, number];
export const PATHS: Record<'phoneTall' | 'phoneWide' | 'desktop', SkyPath> = {
  phoneTall: [0.75, 0.02, 0.75, 0.05, 0.67],
  phoneWide: [0.27, 0.46, 0.24, 0.56, 0.24],
  desktop: [0.2, 0.7, 0.84, 0.05, 0.67],
};

const INK: RGB = [17, 17, 18];
const PAPER: RGB = [240, 239, 235];

const rnd = seeded(20261115);
const STARS = Array.from({ length: 130 }, () => ({
  x: rnd(),
  y: rnd() * 0.98,
  r: 0.4 + rnd() * 1.1,
  speed: 0.4 + rnd() * 1.6,
  phase: rnd() * TAU,
}));
const GLINTS = Array.from({ length: 220 }, () => ({
  x: rnd(),
  y: rnd(),
  phase: rnd() * TAU,
  speed: 0.5 + rnd(),
}));

/** 수평선: 해와 달이 호를 그리며 지나고, 물결이 그 빛을 받는다 */
export function drawHorizon(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  hour: number,
  t: number,
  sky: SceneSky,
  path: SkyPath,
) {
  const [dawn, morning, day, afternoon, evening, night] = phaseWeights(hour);
  const { top, bottom, glow } = sky;
  // 밝은 화면의 값과 어두운 화면의 값 사이
  const nd = (dark: number, light: number) => lerp(light, dark, sky.night);
  const ink = lerp3(INK, PAPER, sky.night);
  const line = lerp3(INK, glow, sky.night);
  const M = Math.min(W, H * 0.56);
  const hz = H * 0.735;

  ctx.fillStyle = vertical(ctx, 0, hz, [
    [0, top, 1],
    [0.45, lerp3(top, bottom, 0.3), 1],
    [1, bottom, 1],
  ]);
  ctx.fillRect(0, 0, W, hz + 1);

  // 해의 자리: 뜨고 지는 때에는 수평선에 걸리고 한낮에 가장 높다
  const v = (hour - 5.7) / 13.9;
  const up = Math.sin(Math.PI * v);
  const alt = Math.sign(up) * Math.pow(Math.abs(up), v < 0 || v > 1 ? 1 : 1.25);
  const sunOn = clamp((hour - 4.7) / 0.5) * clamp((20.2 - hour) / 0.5);
  const sx = W * (path[0] + path[1] * v);
  const sy = hz - alt * (hz - H * 0.1);
  const R = M * lerp(0.23, 0.1, clamp(alt * 1.6));

  // 달의 자리
  const mh = hour < 12 ? hour + 24 : hour;
  const mu = (mh - 19.6) / 8.6;
  const moonOn = clamp((mh - 19.9) / 0.8) * clamp((28.6 - mh) / 0.7);
  const mx = W * (path[2] + path[3] * mu);
  const my = H * (path[4] - 0.075 * Math.sin(Math.PI * clamp(mu)));
  const mr = M * 0.072;

  // 별과 이따금 떨어지는 별똥별
  const stars = clamp(night + dawn * 0.35 + evening * 0.25);
  if (stars > 0.02) {
    for (const s of STARS) {
      ctx.fillStyle = rgba(
        glow,
        stars * (0.25 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase))),
      );
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * hz, (s.r * M) / 390, 0, TAU);
      ctx.fill();
    }
    const q = (t + 6) % 9;
    if (q < 1.1 && night > 0.5) {
      const u = q / 1.1;
      const k = Math.floor((t + 6) / 9);
      const x = W * (0.35 + 0.5 * ((k * 0.37) % 1)) - u * M * 0.62;
      const y = H * 0.5 + u * M * 0.3;
      const L = M * 0.24;
      const tail = ctx.createLinearGradient(x, y, x + L, y - L * 0.48);
      tail.addColorStop(0, rgba(WHITE, 0.95 * Math.sin(Math.PI * u)));
      tail.addColorStop(1, rgba(WHITE, 0));
      ctx.strokeStyle = tail;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + L, y - L * 0.48);
      ctx.stroke();
    }
  }

  // 해: 둘레의 빛, 번져 나가는 고리, 원
  if (sunOn > 0) {
    ctx.fillStyle = radial(ctx, sx, sy, M * 1.15, [
      [0, rgba(glow, nd(0.55, 0.95) * sunOn)],
      [0.35, rgba(glow, nd(0.2, 0.42) * sunOn)],
      [1, rgba(glow, 0)],
    ]);
    ctx.fillRect(0, 0, W, hz);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, hz);
    ctx.clip();
    const rings = clamp(morning * 0.6 + day + afternoon * 0.5);
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const u = (i / 7 + t * 0.028) % 1;
      ctx.strokeStyle = rgba(
        ink,
        0.2 * rings * Math.sin(Math.PI * u) * (1 - u * 0.5),
      );
      ctx.beginPath();
      ctx.arc(sx, sy, R * (1.1 + u * 5), 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = vertical(ctx, sy - R, sy + R, [
      [0, WHITE, sunOn],
      [1, lerp3(glow, bottom, nd(0.25, 0.12)), sunOn],
    ]);
    ctx.beginPath();
    ctx.arc(sx, sy, R, 0, TAU);
    ctx.fill();
    if (evening > 0.05) {
      // 저녁 해를 가로지르는 가는 틈
      ctx.clip();
      ctx.fillStyle = rgba(bottom, evening * 0.9);
      for (let i = 0; i < 6; i++)
        ctx.fillRect(
          sx - R,
          sy + R * (-0.42 + i * 0.17) + Math.sin(t * 0.5 + i) * 1.2,
          R * 2,
          1 + i * 0.9,
        );
    }
    ctx.restore();
  }

  // 바람결 구름: 게이지와 같은 실 다발
  const wind = morning * 0.8 + day + afternoon * 0.6 + evening * 0.5;
  if (wind > 0.02) {
    const rows = W > H ? [0.635, 0.67, 0.705] : [0.565, 0.635, 0.69];
    ctx.lineWidth = 0.8;
    rows.forEach((row, b) => {
      const dir = b % 2 ? 1 : -1;
      for (let i = 0; i < 13; i++) {
        const s = i / 12;
        ctx.strokeStyle = rgba(
          line,
          wind * 0.17 * (0.3 + Math.sin(Math.PI * s)),
        );
        ctx.beginPath();
        for (let x = -8; x <= W + 8; x += 8) {
          const u = (x / M) * 2.1 + b * 2;
          const y =
            H *
            (row +
              0.0125 *
                (Math.sin(u + t * 0.16 * dir) * (0.6 + s) +
                  Math.sin(u * 2.3 - t * 0.11 + s * 2.2) * 0.7));
          if (x < 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    });
  }

  // 초승달
  if (moonOn > 0) {
    const G = mr * 7;
    ctx.fillStyle = radial(ctx, mx, my, G, [
      [0, rgba(glow, 0.34 * moonOn)],
      [0.3, rgba(glow, 0.12 * moonOn)],
      [1, rgba(glow, 0)],
    ]);
    ctx.fillRect(mx - G, my - G, G * 2, G * 2);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(-0.5);
    ctx.fillStyle = rgba(lerp3(top, bottom, 0.75), moonOn);
    ctx.beginPath();
    ctx.arc(0, 0, mr, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba(glow, moonOn);
    ctx.beginPath();
    ctx.arc(0, 0, mr, -Math.PI / 2, Math.PI / 2);
    ctx.ellipse(0, 0, mr * 0.45, mr, 0, Math.PI / 2, -Math.PI / 2, true);
    ctx.fill();
    ctx.restore();
  }

  // 새벽 안개
  const mist = dawn + morning * 0.12;
  if (mist > 0.02) {
    for (let i = 0; i < 6; i++) {
      const y0 = hz - H * 0.15 + i * H * 0.034;
      const y1 = y0 + H * 0.09;
      const dir = i % 2 ? 1 : -1;
      ctx.fillStyle = vertical(ctx, y0 - H * 0.02, y1, [
        [0, glow, 0],
        [0.3, glow, 0.17 * mist],
        [1, glow, 0],
      ]);
      ctx.beginPath();
      ctx.moveTo(0, y1);
      for (let x = 0; x <= W + 16; x += 16) {
        const u = x / M;
        ctx.lineTo(
          x,
          y0 +
            H *
              (0.014 *
                Math.sin(u * 3.1 + t * (0.22 + i * 0.05) * dir + i * 2.1) +
                0.016 * Math.sin(u * 1.3 - t * 0.12 + i)),
        );
      }
      ctx.lineTo(W + 16, y1);
      ctx.fill();
    }
  }

  // 바다
  const near = lerp3(
    lerp3(bottom, INK, 0.17),
    lerp3(bottom, BLACK, 0.45),
    sky.night,
  );
  const deep = lerp3(lerp3(top, INK, 0.1), lerp3(top, BLACK, 0.4), sky.night);
  ctx.fillStyle = vertical(ctx, hz, H, [
    [0, near, 1],
    [1, deep, 1],
  ]);
  ctx.fillRect(0, hz, W, H - hz);
  ctx.fillStyle = rgba(glow, nd(0.35, 0.8));
  ctx.fillRect(0, hz - 0.5, W, 1);

  const calm = 1 - dawn * 0.65;
  const byMoon = moonOn > sunOn;
  const lightX = byMoon ? mx : sx;
  const lightW = byMoon ? mr * 1.1 : R * 0.85;
  const lightA = Math.max(moonOn * 0.85, sunOn * clamp(1.1 - dawn * 0.4));
  const swell = (x: number, i: number, d: number) =>
    ((Math.sin((x / M) * (13 - d * 7) + t * (0.7 + d * 0.5) + i * 1.9) +
      Math.sin((x / M) * (5 - d * 2) - t * 0.5 + i * 0.7)) *
      (0.35 + d * 4.4) *
      calm *
      M) /
    390;
  const ROWS = 24;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < ROWS; i++) {
    // d: 수평선(0)에서 발밑(1)까지. 다이얼 글자가 있는 아래쪽은 옅게
    const d = Math.pow((i + 0.6) / ROWS, 1.7);
    const y = hz + d * (H - hz);
    const fade = 1 - clamp((d - 0.4) / 0.35) * 0.72;
    ctx.strokeStyle = rgba(line, nd(0.13, 0.16) * fade);
    ctx.lineWidth = 0.7 + d * 0.5;
    ctx.beginPath();
    for (let x = -6; x <= W + 6; x += 7) {
      if (x < 0) ctx.moveTo(x, y + swell(x, i, d));
      else ctx.lineTo(x, y + swell(x, i, d));
    }
    ctx.stroke();
    // 물 위에 떨어진 빛
    for (let j = 0; j < 4; j++) {
      const a = 0.5 + 0.5 * Math.sin(t * (0.9 + j * 0.37) + i * 2.4 + j * 1.9);
      const half = lightW * (0.25 + 0.55 * a) * (1 - d * 0.25);
      const cx =
        lightX +
        Math.sin(i * 3.1 + j * 2.2 + t * 0.4) * lightW * (0.35 + d * 0.9);
      ctx.strokeStyle = rgba(
        WHITE,
        nd(0.62, 0.85) * lightA * a * fade * (1 - j * 0.12),
      );
      ctx.lineWidth = 0.9 + d * 2.6;
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) {
        const x = cx - half + (half * k) / 3;
        if (k === 0) ctx.moveTo(x, y + swell(x, i, d));
        else ctx.lineTo(x, y + swell(x, i, d));
      }
      ctx.stroke();
    }
  }
  // 한낮의 윤슬
  const sparkle = day + morning * 0.4 + afternoon * 0.4;
  if (sparkle > 0.02) {
    for (const g of GLINTS) {
      const a =
        Math.pow(0.5 + 0.5 * Math.sin(t * g.speed * 2.6 + g.phase), 5) *
        sparkle;
      if (a < 0.05) continue;
      const d = Math.pow(g.y, 1.4);
      const x = g.x * W;
      const y = hz + 3 + d * (H - hz);
      const half = 2 + d * 9;
      ctx.strokeStyle = rgba(WHITE, a);
      ctx.lineWidth = 1 + d * 1.6;
      ctx.beginPath();
      ctx.moveTo(x - half, y);
      ctx.lineTo(x + half, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}
