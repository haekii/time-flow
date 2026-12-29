import * as stylex from '@stylexjs/stylex';
import { useLayout } from '../lib/display';
import {
  daysLeftInYear,
  now,
  pad2,
  secondsLeftToday,
  useSecond,
  WEEKDAYS,
  yearProgress,
} from '../lib/time';
import { color, dur, ease } from '../tokens.stylex';
import { FlowBar } from './FlowBar';
import { RollChar, RollText } from './Roll';
import { usePresence } from './ui';

const EXIT_MS = 280;
// 메인이 가로로 넓을 때. 달력이 열려 메인이 좁아지면 휴대폰처럼 가운데로 모인다
const LANDSCAPE = '@container (min-aspect-ratio: 1/1)';

const enter = stylex.keyframes({
  from: { opacity: 0, transform: 'translateY(18px)' },
  to: { opacity: 1, transform: 'translateY(0)' },
});
const exit = stylex.keyframes({ from: { opacity: 1 }, to: { opacity: 0 } });
const fill = stylex.keyframes({ from: { clipPath: 'inset(0 0 100% 0)' } });

const s = stylex.create({
  area: {
    position: 'relative',
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 0,
    containerType: 'size',
  },
  // 레이아웃이 바뀔 때 두 덩어리가 같은 자리에서 겹쳐 넘어간다
  layer: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    animationName: enter,
    animationDuration: dur.move,
    animationTimingFunction: ease.out,
    animationFillMode: 'both',
  },
  // 넓은 화면에서는 글자를 하늘 쪽으로 올려 수평선과 저녁 해를 비워 둔다
  layerWide: {
    alignItems: { default: 'center', [LANDSCAPE]: 'flex-start' },
    paddingTop: { default: 0, [LANDSCAPE]: '3.5cqb' },
  },
  layerOut: {
    animationName: exit,
    animationDuration: `${EXIT_MS}ms`,
    pointerEvents: 'none',
  },
  digits: {
    display: 'inline-flex',
    whiteSpace: 'nowrap',
    fontVariantNumeric: 'tabular-nums',
  },
  colon: { opacity: 0.6 },
  soft: { color: color.inkSoft, fontWeight: 500 },
  gap: { display: 'inline-block', width: '0.32em' },
});

// 가로: 연도 · 게이지 · 남은 시간이 같은 폭을 공유하는 한 덩어리. 안쪽 치수는 전부 이 폭의 비율(cqi)이다.
const wide = stylex.create({
  block: {
    width: {
      default: 'min(88cqi, 110cqb, 1080px)',
      [LANDSCAPE]: 'min(88cqi, 92cqb, 1080px)',
    },
    containerType: 'inline-size',
    display: 'flex',
    flexDirection: 'column',
  },
  year: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '37.5cqi',
    fontWeight: 900,
    lineHeight: 0.8,
    letterSpacing: '-0.02em',
  },
  gauge: { height: 'max(44px, 8.4cqi)', marginTop: '3.8cqi' },
  left: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: '5cqi',
    whiteSpace: 'nowrap',
  },
  days: { display: 'flex', alignItems: 'baseline' },
  daysNum: {
    fontSize: '26cqi',
    fontWeight: 200,
    lineHeight: 0.74,
    letterSpacing: '-0.05em',
    marginLeft: '-1cqi',
  },
  daysUnit: {
    fontSize: '5.4cqi',
    fontWeight: 700,
    lineHeight: 1,
    marginLeft: '1.8cqi',
  },
  rest: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: '1.4cqi',
  },
  restTime: { fontSize: '8.6cqi', fontWeight: 200, lineHeight: 1 },
  restWord: { fontSize: 'max(16px, 4.4cqi)', fontWeight: 700, lineHeight: 1 },
  now: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: '3.8cqi',
    paddingTop: '2.4cqi',
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: color.line,
    fontSize: 'max(15px, 3cqi)',
    fontWeight: 700,
    whiteSpace: 'nowrap',
  },
  nowTime: { display: 'inline-flex', alignItems: 'baseline', gap: '0.5em' },
  nowWord: { fontSize: 'max(12px, 0.78em)' },
});

// 세로: 연도를 눕혀 화면 높이를 채우고, 그 옆에 남은 시간을 둔다. 390 × 620 을 기준으로 비례한다.
// 눕힌 글자에서는 cqi 가 높이를 가리키므로 안쪽 치수는 폭의 비율(cqw)로 쓴다.
const tall = stylex.create({
  block: {
    width: 'min(100cqi, 62cqb, 560px)',
    aspectRatio: '390 / 612',
    containerType: 'inline-size',
    position: 'relative',
  },
  year: {
    position: 'absolute',
    top: 0,
    left: '1.5cqw',
    writingMode: 'vertical-rl',
    fontSize: '59.5cqw',
    fontWeight: 900,
    lineHeight: 0.88,
    letterSpacing: '-0.035em',
    whiteSpace: 'nowrap',
  },
  rest: { opacity: 0.3 },
  // 흐른 만큼만 진하게. 위에서부터 차오른다
  gone: {
    position: 'absolute',
    inset: 0,
    animationName: fill,
    animationDuration: '1400ms',
    animationTimingFunction: ease.inOut,
    animationFillMode: 'backwards',
    transitionProperty: 'clip-path',
    transitionDuration: dur.stage,
    transitionTimingFunction: ease.inOut,
  },
  side: {
    position: 'absolute',
    top: '2cqw',
    left: '56.9cqw',
    right: '4.1cqw',
    display: 'flex',
    flexDirection: 'column',
  },
  left: { display: 'flex', flexDirection: 'column', whiteSpace: 'nowrap' },
  title: { fontSize: 'max(14px, 4.36cqw)', fontWeight: 700, lineHeight: 1.2 },
  days: { display: 'flex', alignItems: 'baseline', marginTop: '5.1cqw' },
  daysNum: {
    fontSize: '26.2cqw',
    fontWeight: 200,
    lineHeight: 0.74,
    letterSpacing: '-0.05em',
    marginLeft: '-0.8cqw',
  },
  daysUnit: {
    fontSize: '6.2cqw',
    fontWeight: 700,
    lineHeight: 1,
    marginLeft: '1.5cqw',
  },
  // 100일이 넘으면 세 자리가 옆 칸에 들어가게 줄인다
  daysNum3: { fontSize: '16.8cqw' },
  restTime: {
    marginTop: '4.6cqw',
    fontSize: '7.95cqw',
    fontWeight: 200,
    lineHeight: 1,
  },
  now: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.5cqw',
    marginTop: '6.7cqw',
    paddingTop: '4.1cqw',
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: color.line,
    whiteSpace: 'nowrap',
  },
  nowWord: { fontSize: 'max(12px, 3.3cqw)' },
  nowTime: {
    fontSize: '5.6cqw',
    fontWeight: 700,
    lineHeight: 1.1,
    marginLeft: '-0.5cqw',
  },
  date: { fontSize: 'max(13px, 3.85cqw)', fontWeight: 700 },
});

/** 시:분:초 */
function Clock({ h, m, sec }: { h: number; m: number; sec: number }) {
  const colon = (
    <span {...stylex.props(s.colon)}>
      <RollChar ch=':' width='narrow' />
    </span>
  );
  return (
    <span {...stylex.props(s.digits)}>
      <RollText text={pad2(h)} />
      {colon}
      <RollText text={pad2(m)} />
      {colon}
      <RollText text={pad2(sec)} />
    </span>
  );
}

function Today({ d }: { d: Date }) {
  return (
    <time
      dateTime={`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`}
    >
      <RollText text={String(d.getMonth() + 1)} width='auto' />월
      <span {...stylex.props(s.gap)} />
      <RollText text={String(d.getDate())} width='auto' />일
      <span {...stylex.props(s.gap)} />
      {WEEKDAYS[d.getDay()]}
    </time>
  );
}

/** 메인: 연도와 올해 남은 시간을 가장 크게, 지금 시각은 그 아래에 작게 */
export function Hero() {
  const d = useSecond();
  const layout = useLayout();
  const wideView = usePresence(layout === 'wide', EXIT_MS);
  const tallView = usePresence(layout === 'tall', EXIT_MS);

  const year = d.getFullYear();
  const days = daysLeftInYear(d);
  const left = secondsLeftToday(d);
  const gone = yearProgress(d);
  const leftClock = (
    <Clock
      h={Math.floor(left / 3600)}
      m={Math.floor(left / 60) % 60}
      sec={left % 60}
    />
  );
  const nowClock = (
    <Clock h={d.getHours()} m={d.getMinutes()} sec={d.getSeconds()} />
  );
  const leftLabel = `올해 남은 시간 ${days}일 ${Math.floor(left / 3600)}시간 ${Math.floor(left / 60) % 60}분`;
  const goneLabel = `올해의 ${(gone * 100).toFixed(1)}퍼센트가 지났습니다`;

  return (
    <section {...stylex.props(s.area)}>
      {wideView.mounted && (
        <div
          aria-hidden={wideView.leaving || undefined}
          {...stylex.props(
            s.layer,
            s.layerWide,
            wideView.leaving && s.layerOut,
          )}
        >
          <div {...stylex.props(wide.block)}>
            <h1 {...stylex.props(wide.year)} aria-label={`${year}년`}>
              <RollText text={String(year)} width='auto' />
            </h1>
            <div
              {...stylex.props(wide.gauge)}
              role='img'
              aria-label={goneLabel}
            >
              <FlowBar progress={() => yearProgress(now())} months={{ year }} />
            </div>
            <div
              {...stylex.props(wide.left)}
              role='timer'
              aria-label={leftLabel}
            >
              <span {...stylex.props(wide.days)}>
                <span {...stylex.props(wide.daysNum)}>
                  <RollText text={String(days)} width='auto' />
                </span>
                <span {...stylex.props(wide.daysUnit)}>일</span>
              </span>
              <span {...stylex.props(wide.rest)}>
                <span {...stylex.props(wide.restTime)}>{leftClock}</span>
                <span {...stylex.props(wide.restWord)}>남았어요</span>
              </span>
            </div>
            <div {...stylex.props(wide.now)}>
              <Today d={d} />
              <span {...stylex.props(wide.nowTime)}>
                <span {...stylex.props(s.soft, wide.nowWord)}>지금</span>
                {nowClock}
              </span>
            </div>
          </div>
        </div>
      )}

      {tallView.mounted && (
        <div
          aria-hidden={tallView.leaving || undefined}
          {...stylex.props(s.layer, tallView.leaving && s.layerOut)}
        >
          <div {...stylex.props(tall.block)}>
            <h1
              key={year}
              {...stylex.props(tall.year)}
              aria-label={`${year}년, ${goneLabel}`}
            >
              <span aria-hidden {...stylex.props(tall.rest)}>
                {year}
              </span>
              <span
                aria-hidden
                {...stylex.props(tall.gone)}
                style={{
                  clipPath: `inset(0 0 ${((1 - gone) * 100).toFixed(2)}% 0)`,
                }}
              >
                {year}
              </span>
            </h1>
            <div {...stylex.props(tall.side)}>
              <div
                {...stylex.props(tall.left)}
                role='timer'
                aria-label={leftLabel}
              >
                <span {...stylex.props(tall.title)}>올해 남은 시간</span>
                <span {...stylex.props(tall.days)}>
                  <span
                    {...stylex.props(tall.daysNum, days > 99 && tall.daysNum3)}
                  >
                    <RollText text={String(days)} width='auto' />
                  </span>
                  <span {...stylex.props(tall.daysUnit)}>일</span>
                </span>
                <span {...stylex.props(tall.restTime)}>{leftClock}</span>
              </div>
              <div {...stylex.props(tall.now)}>
                <span {...stylex.props(s.soft, tall.nowWord)}>지금</span>
                <span {...stylex.props(tall.nowTime)}>{nowClock}</span>
                <span {...stylex.props(tall.date)}>
                  <Today d={d} />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
