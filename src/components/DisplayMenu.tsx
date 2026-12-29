import * as stylex from '@stylexjs/stylex';
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  atmosphere,
  atmosphereSnapshot,
  PHASES,
  phaseOf,
  setPreview,
  subscribeAtmosphere,
} from '../lib/atmosphere';
import { reducedMotion, useCanvas } from '../lib/canvas';
import {
  LAYOUTS,
  setDisplay,
  THEMES,
  useDisplay,
  useLayout,
  type Layout,
  type Theme,
} from '../lib/display';
import { drawHorizon, PATHS } from '../lib/sceneHorizon';
import { drawWindow } from '../lib/sceneWindow';
import { now } from '../lib/time';
import { color, dur, ease, radius, type } from '../tokens.stylex';
import { PhaseIcon } from './PhaseIcon';
import { Sheet, sheetItem } from './Sheet';
import { ui } from './ui';

const s = stylex.create({
  icon: { display: 'block', width: 20, height: 20 },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    paddingInline: 8,
    marginBottom: 26,
  },
  head: { display: 'flex', flexDirection: 'column', gap: 3 },
  name: { fontSize: type.body, fontWeight: 800 },
  hint: { fontSize: type.small, color: color.inkSoft, lineHeight: 1.45 },
  three: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: 8,
  },
  four: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: 8,
  },
  double: { gridColumnEnd: 'span 2' },
  option: {
    minWidth: 0,
    minHeight: 44,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 6,
    paddingBottom: 9,
    borderWidth: 1.5,
    borderStyle: 'solid',
    borderColor: color.line,
    borderRadius: 14,
    color: color.inkSoft,
    fontSize: type.small,
    fontWeight: 600,
    whiteSpace: 'nowrap',
    backgroundColor: {
      default: 'transparent',
      ':hover': { default: null, '@media (hover: hover)': color.wash },
      ':active': color.washStrong,
    },
    transitionProperty: 'background-color, border-color, color, scale',
    transitionDuration: dur.quick,
    transitionTimingFunction: ease.out,
    // 등장 애니메이션이 transform 을 쥐고 있어 누름 반응은 scale 로 한다
    scale: { default: '1', ':active': '0.96' },
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: 2,
    outlineColor: color.ink,
    outlineOffset: 2,
  },
  on: {
    borderColor: color.ink,
    color: color.ink,
    fontWeight: 800,
    backgroundColor: color.wash,
  },
  phase: { height: 68, paddingBlock: 0 },
  label: { display: 'inline-flex', alignItems: 'center', gap: 5 },
  // 실제 지금 시간대를 가리키는 점
  nowDot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: color.ink,
  },
  thumb: { display: 'block', width: '100%', height: 72, borderRadius: 9 },
  glyph: { display: 'block', width: '100%', height: 54 },
});

/** 지금 시각의 배경을 작게 그린 그림. 자동은 두 테마를 비스듬히 나눠 보여 준다 */
function SceneThumb({ theme }: { theme: Theme | 'auto' }) {
  const st = useRef({ wait: 0, buf: null as HTMLCanvasElement | null }).current;
  const { ref } = useCanvas((ctx, w, h, t, dt) => {
    // 작은 그림이라 초당 12번이면 충분하다
    st.wait -= dt;
    if (dt > 0 && st.wait > 0) return;
    st.wait = 1 / 12;
    if (reducedMotion()) t = 3;
    const { hour, sky } = atmosphere;
    // 실제 화면을 줄여 놓은 것처럼 보이게 네 배 크기로 그려 줄인다
    const Z = 4;
    const W = w * Z;
    const H = h * Z;
    ctx.scale(1 / Z, 1 / Z);
    if (theme !== 'window')
      drawHorizon(ctx, W, H, hour, t, sky, PATHS.phoneWide);
    if (theme === 'horizon') return;
    ctx.save();
    if (theme === 'auto') {
      ctx.beginPath();
      ctx.moveTo(W * 0.62, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, H);
      ctx.lineTo(W * 0.38, H);
      ctx.clip();
    }
    st.buf ??= document.createElement('canvas');
    drawWindow(ctx, W, H, hour, t, sky, st.buf);
    ctx.restore();
  });
  return <canvas ref={ref} aria-hidden {...stylex.props(s.thumb)} />;
}

/** 레이아웃을 줄여 그린 그림: 굵은 막대 = 연도, 가는 선 = 남은 시간 */
function LayoutGlyph({ id }: { id: Layout | 'auto' }) {
  return (
    <svg
      viewBox='0 0 72 48'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.6'
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden
      {...stylex.props(s.glyph)}
    >
      {id === 'wide' && (
        <>
          <rect x='8' y='6' width='56' height='36' rx='4' />
          <rect
            x='20'
            y='13'
            width='32'
            height='11'
            rx='2'
            fill='currentColor'
            stroke='none'
          />
          <path d='M21 30h12M43 30h8M21 35.5h30' />
        </>
      )}
      {id === 'tall' && (
        <>
          <rect x='23' y='3' width='26' height='42' rx='4' />
          <rect
            x='27.5'
            y='9'
            width='9'
            height='30'
            rx='2'
            fill='currentColor'
            stroke='none'
          />
          <path d='M40.5 12h4M40.5 17h4M40.5 24h4' />
        </>
      )}
      {id === 'auto' && (
        <>
          <rect x='6' y='8' width='40' height='28' rx='4' />
          <rect
            x='14'
            y='14'
            width='24'
            height='8'
            rx='2'
            fill='currentColor'
            stroke='none'
          />
          <path d='M15 28.5h22' />
          <rect x='51' y='8' width='17' height='28' rx='3.5' />
          <rect
            x='54.5'
            y='13'
            width='5'
            height='18'
            rx='1.5'
            fill='currentColor'
            stroke='none'
          />
          <path d='M63 15.5h1.5M63 20h1.5' />
        </>
      )}
    </svg>
  );
}

function Section({
  name,
  hint,
  children,
}: {
  name: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div role='group' aria-label={name} {...stylex.props(s.section)}>
      <div {...stylex.props(s.head)}>
        <span {...stylex.props(s.name)}>{name}</span>
        <span {...stylex.props(s.hint)}>{hint}</span>
      </div>
      {children}
    </div>
  );
}

/** 화면 바꾸기: 배경 · 레이아웃 · 시간대를 버튼 하나에 모았다 */
export function DisplayMenu() {
  const [open, setOpen] = useState(false);
  useSyncExternalStore(subscribeAtmosphere, atmosphereSnapshot);
  const display = useDisplay();
  const layout = useLayout();
  const d = now();
  const real = phaseOf(d.getHours() + d.getMinutes() / 60);
  const shown =
    atmosphere.preview === null ? null : phaseOf(atmosphere.preview);
  const themeKo = THEMES.find((t) => t.id === atmosphere.theme)?.ko;
  const layoutKo = LAYOUTS.find((l) => l.id === layout)?.ko;
  const delay = (i: number) => ({ animationDelay: `${120 + i * 50}ms` });

  return (
    <>
      <button
        type='button'
        aria-label='화면 바꾸기'
        title='화면 바꾸기'
        aria-haspopup='dialog'
        aria-expanded={open}
        onClick={() => setOpen(true)}
        {...stylex.props(ui.iconButton)}
      >
        <svg
          viewBox='0 0 20 20'
          fill='none'
          stroke='currentColor'
          strokeWidth='1.6'
          strokeLinecap='round'
          aria-hidden
          {...stylex.props(s.icon)}
        >
          <path d='M3 6.5h6.2M14.2 6.5H17M3 13.5h2.8M10.8 13.5H17' />
          <circle cx='11.7' cy='6.5' r='2.3' />
          <circle cx='8.3' cy='13.5' r='2.3' />
        </svg>
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title='화면 바꾸기'
        subtitle='고르는 대로 바로 바뀌어요'
      >
        <Section
          name='배경'
          hint={
            display.theme === 'auto'
              ? `시간대가 바뀔 때마다 무작위로 골라요. 지금은 ${themeKo}입니다`
              : `언제나 ${themeKo} 배경으로 보여요`
          }
        >
          <div {...stylex.props(s.three)}>
            {[{ id: 'auto' as const, ko: '자동' }, ...THEMES].map((t, i) => (
              <button
                key={t.id}
                type='button'
                aria-pressed={display.theme === t.id}
                onClick={() => setDisplay({ theme: t.id })}
                {...stylex.props(
                  s.option,
                  sheetItem.enter,
                  display.theme === t.id && s.on,
                )}
                style={delay(i)}
              >
                <SceneThumb theme={t.id} />
                {t.ko}
              </button>
            ))}
          </div>
        </Section>

        <Section
          name='레이아웃'
          hint={
            display.layout === 'auto'
              ? `휴대폰은 세로, PC는 가로로 보여요. 지금은 ${layoutKo}입니다`
              : `이 기기에서는 언제나 ${layoutKo}로 보여요`
          }
        >
          <div {...stylex.props(s.three)}>
            {[{ id: 'auto' as const, ko: '자동' }, ...LAYOUTS].map((l, i) => (
              <button
                key={l.id}
                type='button'
                aria-pressed={display.layout === l.id}
                onClick={() => setDisplay({ layout: l.id })}
                {...stylex.props(
                  s.option,
                  sheetItem.enter,
                  display.layout === l.id && s.on,
                )}
                style={delay(i + 2)}
              >
                <LayoutGlyph id={l.id} />
                {l.ko}
              </button>
            ))}
          </div>
        </Section>

        <Section
          name='시간대'
          hint={
            shown
              ? `${shown.ko} 화면을 보고 있어요. 앱을 새로 열면 자동으로 돌아가요`
              : `지금 시각을 따라가요. 지금은 ${real.ko}입니다`
          }
        >
          <div {...stylex.props(s.four)}>
            <button
              type='button'
              aria-pressed={!shown}
              onClick={() => setPreview(null)}
              {...stylex.props(
                s.option,
                s.phase,
                s.double,
                sheetItem.enter,
                !shown && s.on,
              )}
              style={delay(4)}
            >
              <PhaseIcon id={real.id} />
              자동
            </button>
            {PHASES.map((p, i) => (
              <button
                key={p.id}
                type='button'
                aria-pressed={shown?.id === p.id}
                aria-label={p.id === real.id ? `${p.ko}, 지금 시간대` : p.ko}
                onClick={() => setPreview(p.show)}
                {...stylex.props(
                  s.option,
                  s.phase,
                  sheetItem.enter,
                  shown?.id === p.id && s.on,
                )}
                style={delay(5 + i)}
              >
                <PhaseIcon id={p.id} />
                <span {...stylex.props(s.label)}>
                  {p.ko}
                  {p.id === real.id && (
                    <span aria-hidden {...stylex.props(s.nowDot)} />
                  )}
                </span>
              </button>
            ))}
          </div>
        </Section>
      </Sheet>
    </>
  );
}
