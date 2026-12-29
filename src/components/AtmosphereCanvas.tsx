import * as stylex from '@stylexjs/stylex';
import { useRef } from 'react';
import { atmosphere, stepAtmosphere } from '../lib/atmosphere';
import { reducedMotion, useCanvas } from '../lib/canvas';
import { useLayout } from '../lib/display';
import { drawGrain, lerp } from '../lib/scene';
import { drawHorizon, PATHS, type SkyPath } from '../lib/sceneHorizon';
import { drawWindow } from '../lib/sceneWindow';

const s = stylex.create({
  canvas: {
    position: 'fixed',
    inset: 0,
    width: '100%',
    height: '100%',
    zIndex: 0,
    pointerEvents: 'none',
  },
});

const MAX_DPR = 1.5;

/** 화면 전체의 배경. 테마가 바뀌면 두 장면을 겹쳐 서서히 넘긴다. */
export function AtmosphereCanvas() {
  const layout = useLayout();
  const st = useRef({
    skip: 0,
    still: 0,
    path: null as SkyPath | null,
    room: null as HTMLCanvasElement | null,
    over: null as HTMLCanvasElement | null,
  }).current;
  const { ref } = useCanvas(
    (ctx, W, H, t, dt) => {
      const moving = stepAtmosphere(dt);
      const still = reducedMotion();

      // 해와 달의 길은 레이아웃을 따라 미끄러지듯 옮겨 간다
      const goal =
        PATHS[
          W > 560 ? 'desktop' : layout === 'tall' ? 'phoneTall' : 'phoneWide'
        ];
      const from = st.path ?? goal;
      const sliding = from.some((v, i) => Math.abs(v - goal[i]) > 0.0005);
      const k = still ? 1 : 1 - Math.exp(-dt * 3.2);
      const path = (st.path = sliding
        ? (from.map((v, i) => lerp(v, goal[i], k)) as SkyPath)
        : goal);

      // 배경은 30fps 면 충분하다. 시간대를 감는 중이거나 크기가 바뀐 직후(dt = 0)에는 반드시 그린다.
      if (dt > 0 && !moving && !sliding) {
        st.skip ^= 1;
        if (st.skip) return;
        if (still) {
          st.still += dt;
          if (st.still < 2) return;
          st.still = 0;
        }
      }
      if (still) t = 3;

      const { sky, hour, windowness: win } = atmosphere;
      if (win < 1) drawHorizon(ctx, W, H, hour, t, sky, path);
      if (win > 0) {
        st.room ??= document.createElement('canvas');
        if (win === 1) drawWindow(ctx, W, H, hour, t, sky, st.room);
        else {
          // 넘어가는 동안: 창가를 따로 그려 한 장으로 겹친다
          const over = (st.over ??= document.createElement('canvas'));
          const { width, height } = ctx.canvas;
          if (over.width !== width || over.height !== height) {
            over.width = width;
            over.height = height;
          }
          const o = over.getContext('2d');
          if (o) {
            o.setTransform(width / W, 0, 0, height / H, 0, 0);
            drawWindow(o, W, H, hour, t, sky, st.room);
            ctx.save();
            ctx.globalAlpha = win;
            ctx.drawImage(over, 0, 0, W, H);
            ctx.restore();
          }
        }
      }
      drawGrain(ctx, W, H, lerp(0.12, 0.16, sky.night), t);
    },
    { maxDpr: MAX_DPR },
  );

  return <canvas ref={ref} aria-hidden {...stylex.props(s.canvas)} />;
}
