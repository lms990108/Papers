import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 2시간짜리 시험에서 과제 16개를 푸는 시간을 두 줄로 비교하는 정적 그림.
// 위: 매니페스트를 처음부터 손으로 쓸 때. 13개에서 114분을 써 과제 14~16을 못 푼다.
// 아래: 명령형 명령으로 뼈대를 만들 때. 16개를 98분에 풀고 22분을 돌아보기에 쓴다.
// 과제별 시간은 설명을 위한 예시다. 색: 매니페스트를 새로 만드는 과제 주황(--vb), 고치기·확인 과제 파랑(--va),
// 남은 시간 초록(--vok), 못 푼 과제 빨강(--vbad).
// 좌표: viewBox 460 x 214. 시간축 x 20~440 (120분, 분당 3.5px).

const W = 460;
const H = 214;
const X0 = 20;
const X1 = 440;
const T = 120;
const x = (m) => X0 + ((X1 - X0) * m) / T;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const YAML = 'var(--vb)';
const FIX = 'var(--va)';

// [종류, 손으로 쓸 때 분, 뼈대로 할 때 분]
const TASKS = [
  ['yaml', 9, 6], ['fix', 6, 5], ['yaml', 11, 7], ['fix', 7, 5], ['yaml', 10, 7], ['fix', 8, 6],
  ['yaml', 12, 8], ['fix', 6, 5], ['fix', 9, 6], ['yaml', 10, 7], ['fix', 7, 5], ['yaml', 11, 7],
  ['fix', 8, 6], ['fix', null, 6], ['yaml', null, 7], ['fix', null, 5],
];

const ROW_A = 52;
const ROW_B = 128;
const BAR_H = 30;

function Row({y, col, title, tipProps}) {
  let t = 0;
  const segs = [];
  TASKS.forEach(([kind, a, b], i) => {
    const d = col === 1 ? a : b;
    if (d == null) return;
    const c = kind === 'yaml' ? YAML : FIX;
    const what = kind === 'yaml' ? '매니페스트를 새로 만드는 과제' : '이미 있는 것을 고치거나 확인하는 과제';
    const how =
      col === 1
        ? kind === 'yaml'
          ? `빈 파일에서 YAML을 쓰고 들여쓰기 오류를 찾느라 ${d}분`
          : `${d}분. 고치는 과제는 차이가 작지만 새로 만드는 과제가 시간을 끌어 와 여유가 없습니다`
        : kind === 'yaml'
          ? `create … --dry-run=client -o yaml로 뼈대를 뽑고 명령에 없는 칸만 더해 ${d}분`
          : `set, scale, patch, label 같은 명령 한 줄로 ${d}분`;
    segs.push(
      <g key={i} {...tipProps(`과제 ${i + 1}: ${what}. ${how}.`)}>
        <rect x={x(t) + 0.5} y={y} width={x(t + d) - x(t) - 1} height={BAR_H} rx={2} fill={tint(c, 28)} stroke={c} strokeWidth={1} pointerEvents="all" />
        {d >= 5 ? (
          <text x={(x(t) + x(t + d)) / 2} y={y + 19} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fill: 'var(--ifm-font-color-base)'}}>
            {i + 1}
          </text>
        ) : null}
      </g>
    );
    t += d;
  });
  return {segs, used: t, title, y};
}

export default function KubectlFluencyTimeBudget() {
  const {tipProps, tipLayer} = useSvgTip();
  const a = Row({y: ROW_A, col: 1, title: '처음부터 손으로 쓸 때', tipProps});
  const b = Row({y: ROW_B, col: 2, title: '명령형으로 뼈대를 만들 때', tipProps});
  const ticks = [0, 30, 60, 90, 120];

  return (
    <Viz
      title="2시간 안에 과제 16개: 매니페스트를 손으로 쓸 때와 뼈대를 뽑을 때"
      caption="칸 하나가 과제 하나이고 너비가 걸린 시간입니다. 주황은 매니페스트를 새로 만드는 과제, 파랑은 이미 있는 것을 고치거나 확인하는 과제입니다. 위: 새로 만드는 과제마다 3~4분씩 더 들어 과제 14~16에 손을 못 댑니다. 아래: 16개를 98분에 끝내고 22분을 돌아보기에 씁니다. 과제별 시간은 설명을 위한 예시입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="120분 시간축 위의 두 막대. 위 막대는 과제 1부터 13까지가 114분을 차지하고 6분이 남아 과제 14, 15, 16을 풀지 못한다. 아래 막대는 과제 1부터 16까지가 98분을 차지하고 22분이 돌아보기 시간으로 남는다."
        >
          {/* 시간축 */}
          {ticks.map((m) => (
            <g key={m}>
              <line x1={x(m)} y1={30} x2={x(m)} y2={ROW_B + BAR_H + 30} stroke={LINE} strokeWidth={1} strokeDasharray="2 3" />
              <text x={x(m)} y={22} textAnchor="middle" className={s.ts}>
                {m}분
              </text>
            </g>
          ))}

          {/* 위 줄 */}
          <text x={X0} y={ROW_A - 6} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            {a.title}
          </text>
          {a.segs}
          <g {...tipProps('과제 13까지 114분을 썼습니다. 남은 6분으로는 과제 하나도 끝내기 어렵습니다.')}>
            <rect x={x(a.used) + 0.5} y={ROW_A} width={x(T) - x(a.used) - 1} height={BAR_H} rx={2} fill={tint('var(--vbad)', 12)} stroke="var(--vbad)" strokeDasharray="3 2" pointerEvents="all" />
          </g>
          <g {...tipProps('과제 14, 15, 16은 손도 대지 못하고 시간이 끝납니다. 앞에서 푼 과제를 다시 확인할 시간도 없습니다.')}>
            <rect x={x(84)} y={ROW_A + BAR_H + 4} width={x(T) - x(84)} height={16} fill="none" pointerEvents="all" />
            <text x={x(T)} y={ROW_A + BAR_H + 16} textAnchor="end" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              과제 14~16 못 풂
            </text>
            <TipMark x={x(T)} y={ROW_A + BAR_H + 16} text="과제 14~16 못 풂" size={11} bold anchor="end" dy={3} />
          </g>

          {/* 아래 줄 */}
          <text x={X0} y={ROW_B - 6} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            {b.title}
          </text>
          {b.segs}
          <g {...tipProps('16개를 98분에 끝내고 22분이 남습니다. 넘겼던 과제를 다시 보고, 앞에서 만든 객체가 맞는 namespace에 Ready로 있는지 확인합니다.')}>
            <rect x={x(b.used) + 0.5} y={ROW_B} width={x(T) - x(b.used) - 1} height={BAR_H} rx={2} fill={tint('var(--vok)', 22)} stroke="var(--vok)" pointerEvents="all" />
            <text x={(x(b.used) + x(T)) / 2} y={ROW_B + 19} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
              돌아보기
            </text>
            <TipMark x={(x(b.used) + x(T)) / 2} y={ROW_B + 19} text="돌아보기" size={11} dy={3} />
          </g>
          <text x={x(T)} y={ROW_B + BAR_H + 16} textAnchor="end" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>
            16개 98분, 22분 남음
          </text>

          <text x={X0} y={H - 6} className={s.ts} style={{fill: MUTED}}>
            과제당 평균 예산 120 ÷ 16 = 7.5분
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
