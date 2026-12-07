import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// token 6개를 계산할 때 순환 구조는 한 단계에 한 token씩 6단계가 걸리고, 셀프 어텐션은 한 단계에 6개를 동시에 계산한다는 점을 비교하는 정적 그림.
// 가로축은 계산 단계(시간), 세로축은 token 번호. 칠한 칸이 그 단계에 계산하는 token이다.
// 색: 칠한 칸은 주황(--vb), 이미 끝난 칸은 옅은 회색, 아직 차례가 안 온 칸은 빈 칸.
// 좌표: viewBox 460 x 262. 패널 폭 220(x 0~220, 240~460). 제목 y16, 단계 숫자 y46, 격자 y54~198(칸 24), 요약 y222와 y242.

const W = 460;
const H = 262;
const N = 6;
const CELL = 24;
const GRID_X = 58; // 패널 안에서 격자 왼쪽
const GRID_Y = 54;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const CB = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const PANELS = [
  {
    x0: 0,
    title: '순환 신경망',
    titleTip: '순환 신경망(RNN)은 앞 token의 상태가 나와야 다음 token을 계산할 수 있어서 token을 한 칸씩 차례로 계산합니다.',
    stepOf: (r) => r,
    total: '6 token = 6단계',
    totalTip: '6 token이면 계산이 6단계 직렬로 이어집니다. 앞 단계가 끝나야 다음 단계를 시작할 수 있습니다.',
    big: '1,000 token이면 1,000단계',
    bigTip: '학습 문장 하나가 1,000 token이면 1,000단계가 직렬로 필요합니다. GPU가 놀고 있어도 앞 단계를 기다려야 합니다.',
  },
  {
    x0: 240,
    title: '셀프 어텐션',
    titleTip: '셀프 어텐션은 각 token이 같은 문장의 모든 token을 직접 읽어서, 한 층에서 모든 자리를 동시에 계산합니다.',
    stepOf: () => 0,
    total: '6 token = 1단계',
    totalTip: '6 token이 모두 같은 단계에서 계산됩니다. 서로 기다릴 필요가 없습니다.',
    big: '1,000 token이어도 1단계',
    bigTip: '1,000 token이어도 한 층 안에서는 모든 자리를 동시에 계산해서 GPU를 충분히 쓸 수 있습니다. 단계 수는 같고 계산량만 늘어납니다.',
  },
];

function Label({x, y, text, size = 13, bold = false, fill, anchor = 'middle', tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <text x={x} y={y} textAnchor={anchor} className={s.t} style={{fontSize: size, fontWeight: bold ? 700 : 400, fill: fill || BASE}}>{text}</text>
      <TipMark x={x} y={y} text={text} size={size} bold={bold} anchor={anchor} />
    </g>
  );
}

export default function SerialVsParallel() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="token 6개를 계산하는 순서"
      caption="가로는 계산 단계(시간), 세로는 token 번호이고 주황으로 칠한 칸이 그 단계에 계산하는 token입니다. 옅은 회색은 이미 계산이 끝난 칸, 점선 빈 칸은 차례를 기다리는 칸입니다. 왼쪽 순환 신경망은 한 단계에 token 하나씩이라 6단계가 걸리고, 오른쪽 셀프 어텐션은 6개를 한 단계에 계산합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="token 6개를 계산하는 순서를 비교하는 격자. 순환 신경망은 단계 1부터 6까지 한 단계에 token 하나씩 대각선으로 계산해서 6단계가 걸린다. 셀프 어텐션은 단계 1 하나에서 token 6개를 모두 계산한다. 1,000 token이면 순환 신경망은 1,000단계가 걸리고 셀프 어텐션은 1단계다."
        >
          <line x1={230} y1={6} x2={230} y2={H - 6} stroke={LINE} strokeDasharray="3 3" />
          {PANELS.map((p) => (
            <g key={p.title} transform={`translate(${p.x0} 0)`}>
              <Label x={110} y={16} text={p.title} bold tip={p.titleTip} tipProps={tipProps} />

              <Label x={GRID_X - 8} y={GRID_Y - 18} text="단계" size={11.5} fill={MUTED} anchor="end" tip="계산을 하는 차례입니다. 같은 단계에 있는 token은 동시에 계산합니다." tipProps={tipProps} />
              {Array.from({length: N}, (_, c) => (
                <text key={`c-${c}`} x={GRID_X + c * CELL + CELL / 2} y={GRID_Y - 8} textAnchor="middle" className={s.ts}>{c + 1}</text>
              ))}

              {Array.from({length: N}, (_, r) => (
                <g key={`r-${r}`}>
                  <g {...tipProps(`문장의 ${r + 1}번째 token입니다.`)}>
                    <rect x={GRID_X - 54} y={GRID_Y + r * CELL + 2} width={50} height={CELL - 4} fill="transparent" pointerEvents="all" />
                    <text x={GRID_X - 8} y={GRID_Y + r * CELL + CELL / 2 + 4} textAnchor="end" className={s.ts}>token {r + 1}</text>
                  </g>
                  {Array.from({length: N}, (_, c) => {
                    const at = p.stepOf(r);
                    const on = c === at;
                    const past = c < at;
                    const tip = on
                      ? `단계 ${c + 1}: token ${r + 1}의 계산 차례입니다. ${p.x0 === 0 ? '앞 token의 계산이 끝난 뒤에야 시작할 수 있습니다.' : '같은 단계에서 다른 token들도 함께 계산합니다.'}`
                      : past
                        ? `단계 ${c + 1}: 앞 token들이 계산되는 동안 token ${r + 1}의 차례는 아직 오지 않았습니다.`
                        : `단계 ${c + 1}: token ${r + 1}의 계산은 이미 끝나서 할 일이 없습니다.`;
                    return (
                      <rect
                        key={`g-${r}-${c}`}
                        x={GRID_X + c * CELL + 1}
                        y={GRID_Y + r * CELL + 1}
                        width={CELL - 2}
                        height={CELL - 2}
                        rx={4}
                        fill={on ? tint(CB, 55) : past ? 'none' : tint(MUTED, 10)}
                        stroke={on ? CB : LINE}
                        strokeWidth={on ? 2 : 1}
                        strokeDasharray={past ? '3 3' : undefined}
                        pointerEvents="all"
                        {...tipProps(tip)}
                      />
                    );
                  })}
                </g>
              ))}

              <Label x={110} y={GRID_Y + N * CELL + 26} text={p.total} bold tip={p.totalTip} tipProps={tipProps} />
              <Label x={110} y={GRID_Y + N * CELL + 46} text={p.big} size={12} fill={MUTED} tip={p.bigTip} tipProps={tipProps} />
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
