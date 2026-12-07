import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 문장의 1번 token과 50번 token이 정보를 주고받기까지 순환 신경망은 49번 건네야 하고, 셀프 어텐션은 한 번에 직접 읽는다는 점을 비교하는 정적 그림.
// 색: 건넴 화살표와 직접 읽는 호는 주황(--vb), 두 끝 token은 파랑(--va)과 주황 테두리.
// 좌표: viewBox 460 x 228. 위 패널 y 2~104(제목 y16, 상자 y28~56, 괄호 y64~70, 설명 y86과 y102), 구분선 y112, 아래 패널(제목 y132, 상자 y144~172, 호 y174~220).

const W = 460;
const H = 228;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BOXES = [
  {label: '1번', sub: '강', end: true},
  {label: '2번'},
  {label: '3번'},
  {label: '…', gap: true},
  {label: '49번'},
  {label: '50번', sub: '은행', end: true},
];
const BW = 54;
const BH = 28;
const X0 = 4;
const GAPW = (W - 2 * X0 - BOXES.length * BW) / (BOXES.length - 1);
const CX = BOXES.map((_, i) => X0 + BW / 2 + i * (BW + GAPW));
const STEP_LABEL = ['1', '2', '3', '…', '49'];

const T1 = 28; // 위 패널 상자 y
const T2 = 144; // 아래 패널 상자 y

function Boxes({y, tipProps, tipText}) {
  return (
    <>
      {BOXES.map((b, i) => (
        <g key={b.label} {...tipProps(tipText(b))}>
          <rect x={CX[i] - BW / 2} y={y} width={BW} height={BH} rx={7} fill={b.end ? tint(CA, 20) : b.gap ? 'none' : tint(MUTED, 8)} stroke={b.end ? CB : b.gap ? MUTED : LINE} strokeWidth={b.end ? 2.5 : 1.5} strokeDasharray={b.gap ? '4 3' : undefined} pointerEvents="all" />
          <text x={CX[i]} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: b.end ? 700 : 500}}>{b.label}</text>
          <TipMark x={CX[i]} y={y + 18} text={b.label} bold={b.end} />
        </g>
      ))}
    </>
  );
}

const boxTip = (b) => {
  if (b.gap) return '4번부터 48번까지 token이 이어집니다. 문장이 50 token이라고 해 본 예입니다.';
  if (b.end) return `${b.label} token '${b.sub}'입니다. 문장의 ${b.label === '1번' ? '맨 앞' : '맨 끝'}이라 둘 사이는 49칸 떨어져 있습니다.`;
  return `문장의 ${b.label} token입니다.`;
};

export default function ReachCompare() {
  const {tipProps, tipLayer} = useSvgTip();
  const arrowY = T1 + BH / 2;
  const arcTop = T2 + BH + 2;

  return (
    <Viz
      title="멀리 떨어진 두 token이 정보를 주고받기까지"
      caption="문장이 50 token이라고 해 본 예입니다. 위: 순환 신경망은 정보를 한 칸씩 건네서 1번의 내용이 50번에 닿으려면 49번을 거칩니다. 아래: 셀프 어텐션은 50번 token이 1번을 직접 읽어서 거리와 상관없이 한 번에 닿습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="문장이 50 token일 때, 위 그림은 순환 신경망이 1번 token의 정보를 2번, 3번, 그렇게 49번까지 한 칸씩 건네 50번에 닿게 하므로 49번 건너야 함을 보여 준다. 아래 그림은 셀프 어텐션에서 50번 token이 1번 token을 한 번에 직접 읽는 모습이다."
        >
          <defs>
            <marker id="rcArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={CB} />
            </marker>
          </defs>

          {/* 위: 순환 신경망 */}
          <g {...tipProps('순환 신경망(RNN)은 token을 한 칸씩 읽으며 상태를 갱신합니다. 앞 token의 내용은 상태에 담겨 다음 칸으로 전해집니다.')}>
            <rect x={90} y={2} width={280} height={20} fill="transparent" pointerEvents="all" />
            <text x={W / 2} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>순환 신경망: 한 칸씩 건네기</text>
            <TipMark x={W / 2} y={16} text="순환 신경망: 한 칸씩 건네기" bold />
          </g>
          <Boxes y={T1} tipProps={tipProps} tipText={boxTip} />
          {CX.slice(0, -1).map((x, i) => {
            const x1 = x + BW / 2 + 2;
            const x2 = CX[i + 1] - BW / 2 - 2;
            return (
              <g key={`ar-${i}`}>
                <line x1={x1} y1={arrowY} x2={x2} y2={arrowY} stroke={CB} strokeWidth={2} markerEnd="url(#rcArrow)" />
                <line x1={x1} y1={arrowY} x2={x2} y2={arrowY} stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps(i === 3 ? '건넴이 여러 번 더 이어집니다. 마지막은 49번이 50번에 건네는 49번째입니다.' : `${STEP_LABEL[i]}번째 건넴입니다. 앞 token의 내용이 다음 칸의 상태에 합쳐집니다.`)} />
                <text x={(x1 + x2) / 2} y={arrowY - 6} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CB}}>{STEP_LABEL[i]}</text>
              </g>
            );
          })}
          {/* 괄호: 1번에서 50번까지 */}
          <g {...tipProps('1번의 내용이 50번에 닿으려면 건넴이 49번 필요합니다. 건넬 때마다 내용이 덮어 쓰여 희미해질 수 있고, 앞 칸부터 차례로 계산해야 합니다.')}>
            <path d={`M${CX[0]} ${T1 + BH + 8} V${T1 + BH + 14} H${CX[5]} V${T1 + BH + 8}`} fill="none" stroke={MUTED} strokeWidth={1.5} />
            <rect x={CX[0]} y={T1 + BH + 6} width={CX[5] - CX[0]} height={12} fill="transparent" pointerEvents="all" />
            <text x={W / 2} y={T1 + BH + 30} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>건넴 49번</text>
            <TipMark x={W / 2} y={T1 + BH + 30} text="건넴 49번" bold />
            <text x={W / 2} y={T1 + BH + 46} textAnchor="middle" className={s.ts}>앞부터 차례로 계산해야 하고, 내용이 덮어 쓰이며 흐려집니다</text>
          </g>

          <line x1={0} y1={112} x2={W} y2={112} stroke={LINE} strokeDasharray="3 3" />

          {/* 아래: 셀프 어텐션 */}
          <g {...tipProps('셀프 어텐션은 각 token이 같은 문장의 모든 token을 직접 읽습니다. 거리와 상관없이 한 층에서 닿습니다.')}>
            <rect x={90} y={118} width={280} height={20} fill="transparent" pointerEvents="all" />
            <text x={W / 2} y={132} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>셀프 어텐션: 직접 읽기</text>
            <TipMark x={W / 2} y={132} text="셀프 어텐션: 직접 읽기" bold />
          </g>
          <Boxes y={T2} tipProps={tipProps} tipText={boxTip} />
          <g {...tipProps('50번 token이 1번 token의 벡터를 한 번에 읽습니다. 사이의 token을 거치지 않으므로 49칸 떨어져 있어도 한 번이고, 모든 자리가 동시에 계산됩니다.')}>
            <path d={`M${CX[5]} ${arcTop} C${CX[5]} ${arcTop + 44} ${CX[0]} ${arcTop + 44} ${CX[0]} ${arcTop + 2}`} fill="none" stroke={CB} strokeWidth={2.5} markerEnd="url(#rcArrow)" />
            <path d={`M${CX[5]} ${arcTop} C${CX[5]} ${arcTop + 44} ${CX[0]} ${arcTop + 44} ${CX[0]} ${arcTop + 2}`} fill="none" stroke="transparent" strokeWidth={16} pointerEvents="stroke" />
            <rect x={W / 2 - 62} y={arcTop + 24} width={124} height={22} rx={6} fill={SURF} stroke={LINE} pointerEvents="all" />
            <text x={W / 2} y={arcTop + 39} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: BASE}}>한 번에 읽기</text>
            <TipMark x={W / 2} y={arcTop + 39} text="한 번에 읽기" bold />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
