import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 전체를 다 읽고 한 번 갱신하는 방식이 왜 낭비인지를 두 장면으로 보여 주는 정적 그림.
// 위: 정답이 거의 같은 표본 열 개의 기울기를 수직선에 찍으면 한곳에 모이고, 열 개의 평균과 하나만 본 값이 거의 같다(설명용 값).
// 아래: 표본이 100만 개일 때 갱신 한 번에 전부 읽는 방식과 8개만 읽는 방식에서, 같은 계산 10억 번으로 할 수 있는 갱신 횟수.
// 색: 파랑(--va) 전부 읽기, 주황(--vb) 일부만 읽기와 하나만 본 값, 초록(--vok) 평균.
// 좌표: viewBox 460 x 374. 위 패널 y 0~160(축 바닥 y 118), 구분선 y 168, 아래 패널 y 186~358.

const W = 460;
const H = 374;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// ---------- 위 패널: 비슷한 표본의 기울기 ----------
const GRADS = [-6.2, -5.8, -6.1, -5.9, -6.3, -6.0, -5.7, -6.1, -5.9, -6.0]; // 평균 -6.0
const MEAN = GRADS.reduce((a, b) => a + b, 0) / GRADS.length;
const PICK = 3; // 하나만 읽은 값으로 짚는 표본(-5.9)
const L = 50;
const R = 430;
const V0 = -7;
const V1 = -5;
const AX_Y = 118;
const DOT_BASE = 106;
const DOT_STEP = 13;
const DOT_R = 5;
const gx = (v) => L + ((v - V0) / (V1 - V0)) * (R - L);
const fmtG = (v) => v.toFixed(1).replace('-', '−');
// 같은 값이 겹치면 위로 쌓는다
const STACK = (() => {
  const seen = {};
  return GRADS.map((v) => {
    const k = v.toFixed(1);
    seen[k] = (seen[k] || 0) + 1;
    return seen[k] - 1;
  });
})();

// ---------- 아래 패널: 같은 계산량으로 할 수 있는 갱신 ----------
const B_HEAD_Y = 188;
const ROW_TOP = [212, 298];
const BOX_H = 34;
const BOX1_X = 24;
const BOX2_X = 236;
const BOX2_W = 84;
const BOX3_X = 342;
const BOX3_W = 94;
const ROWS = [
  {
    key: 'full',
    color: CA,
    title: '전부 읽고 한 번 갱신 (full batch)',
    w1: 190,
    l1: '표본 100만 개',
    l2: '순방향 + 역전파 × 100만',
    result: '계산 10억 번이면 갱신 1,000번',
    tipTitle: '표본을 하나도 빼지 않고 전부 읽어 평균 기울기를 구한 뒤 한 번 갱신하는 방식입니다.',
    tipBox1: '표본 100만 개를 모두 읽습니다. 표본마다 순방향 계산과 역전파를 한 번씩 해야 하니 갱신 한 번에 100만 번씩입니다.',
    tipResult: '갱신 한 번에 계산이 100만 번 들어서, 계산 10억 번이면 1,000번 갱신합니다(10억 ÷ 100만).',
  },
  {
    key: 'mini',
    color: CB,
    title: '일부만 읽고 한 번 갱신 (batch size 8)',
    w1: 120,
    l1: '표본 8개',
    l2: '순방향 + 역전파 × 8',
    result: '계산 10억 번이면 갱신 1억 2,500만 번',
    tipTitle: '표본을 8개만 읽어 그 평균 기울기로 바로 갱신하는 방식(mini-batch SGD)입니다.',
    tipBox1: '표본 8개만 읽습니다. 순방향 계산과 역전파를 8번씩만 하면 한 번 갱신할 수 있습니다.',
    tipResult: '갱신 한 번에 계산이 8번 들어서, 계산 10억 번이면 1억 2,500만 번 갱신합니다(10억 ÷ 8). 전부 읽는 방식의 12만 5천 배입니다.',
  },
];

export default function SgdProblemSituation() {
  const {tipProps, tipLayer} = useSvgTip();
  const pickX = gx(GRADS[PICK]);
  const pickY = DOT_BASE - STACK[PICK] * DOT_STEP;

  return (
    <Viz
      title="갱신 한 번을 위해 표본을 전부 읽어야 할까"
      caption="위: 정답이 거의 같은 표본 열 개의 기울기는 한곳에 모여 있어서, 열 개를 모두 읽은 평균과 하나만 읽은 값이 거의 같습니다. 아래: 표본이 100만 개일 때 같은 계산 10억 번으로 할 수 있는 갱신 횟수를 견준 것입니다. 기울기 값은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="위 그림은 정답이 거의 같은 표본 열 개의 기울기를 수직선에 찍은 것이다. 값은 마이너스 6.3에서 마이너스 5.7 사이에 모여 있고 열 개의 평균은 마이너스 6.0이며, 하나만 읽은 값 마이너스 5.9와 거의 같다. 아래 그림은 표본이 100만 개일 때 전부 읽고 갱신하면 계산 10억 번으로 1000번 갱신하고, 8개만 읽고 갱신하면 1억 2500만 번 갱신함을 보여 준다."
        >
          <defs>
            <marker id="sgpArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널 ---------- */}
          <text x={W / 2} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            정답이 거의 같은 표본 열 개의 기울기 (예)
          </text>

          {/* 축 */}
          <line x1={L} y1={AX_Y} x2={R} y2={AX_Y} stroke="var(--ifm-color-emphasis-500)" />
          {[-7, -6.5, -6, -5.5, -5].map((v) => (
            <g key={v}>
              <line x1={gx(v)} y1={AX_Y} x2={gx(v)} y2={AX_Y + 4} stroke="var(--ifm-color-emphasis-500)" />
              <text x={gx(v)} y={AX_Y + 17} textAnchor="middle" className={s.ts}>
                {String(v).replace('-', '−')}
              </text>
            </g>
          ))}
          <g {...tipProps('표본 하나가 가리키는 기울기입니다. w를 조금 올릴 때 그 표본의 오차가 변하는 비율이고, 음수이면 w를 키워야 오차가 줄어듭니다. 모두 같은 자리의 w에서 구한 값입니다.')}>
            <rect x={L + 40} y={AX_Y + 20} width={R - L - 80} height={18} fill="transparent" pointerEvents="all" />
            <text x={(L + R) / 2} y={AX_Y + 33} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              표본 하나의 기울기
            </text>
            <TipMark x={(L + R) / 2} y={AX_Y + 33} text="표본 하나의 기울기" size={11.5} bold />
          </g>

          {/* 평균 */}
          <g {...tipProps(`열 개의 기울기를 모두 더해 10으로 나눈 평균입니다. (${GRADS.map(fmtG).join(' + ')}) ÷ 10 = ${fmtG(MEAN)}.`)}>
            <rect x={gx(MEAN) - 6} y={34} width={12} height={AX_Y - 34} fill="transparent" pointerEvents="all" />
            <line x1={gx(MEAN)} y1={40} x2={gx(MEAN)} y2={AX_Y} stroke={COK} strokeWidth={2} strokeDasharray="5 3" />
            <text x={gx(MEAN) - 8} y={48} textAnchor="end" className={s.ts} style={{fill: COK, fontWeight: 700}}>
              열 개의 평균 {fmtG(MEAN)}
            </text>
            <TipMark x={gx(MEAN) - 8} y={48} text={`열 개의 평균 ${fmtG(MEAN)}`} size={11.5} bold anchor="end" />
          </g>

          {/* 점 */}
          {GRADS.map((v, i) => {
            const y = DOT_BASE - STACK[i] * DOT_STEP;
            const pick = i === PICK;
            return (
              <g key={`g-${i}`} {...tipProps(`${i + 1}번째 표본의 기울기 ${fmtG(v)}입니다. 정답이 거의 같은 표본이라 다른 표본들과 거의 같은 값입니다.`)}>
                <circle cx={gx(v)} cy={y} r={DOT_R + 3} fill="transparent" pointerEvents="all" />
                <circle cx={gx(v)} cy={y} r={DOT_R} fill={pick ? CB : tint(CA, 55)} stroke={pick ? CB : CA} strokeWidth={1.5} />
              </g>
            );
          })}

          {/* 하나만 읽은 값 */}
          <line x1={pickX + 4} y1={pickY - 3} x2={316} y2={78} stroke={CB} strokeWidth={1.2} />
          <g {...tipProps(`열 개 중 하나만 읽었을 때의 기울기입니다. 열 개를 모두 읽은 평균 ${fmtG(MEAN)}과 ${fmtG(Math.abs(GRADS[PICK] - MEAN))}밖에 차이가 나지 않아서, 하나만 읽어도 가리키는 쪽과 크기가 거의 같습니다.`)}>
            <rect x={316} y={64} width={112} height={22} rx={6} fill={tint(CB, 14)} stroke={CB} strokeWidth={1.2} pointerEvents="all" />
            <text x={322} y={79} className={s.ts} style={{fill: CB, fontWeight: 700}}>
              하나만 읽은 값 {fmtG(GRADS[PICK])}
            </text>
            <TipMark x={322} y={79} text={`하나만 읽은 값 ${fmtG(GRADS[PICK])}`} size={11.5} bold anchor="start" />
          </g>

          <line x1={16} y1={168} x2={W - 16} y2={168} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널 ---------- */}
          <text x={W / 2} y={B_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            표본이 100만 개일 때, 갱신 한 번에 읽는 개수
          </text>

          {ROWS.map((r, i) => {
            const y = ROW_TOP[i];
            const by = y + 12;
            const mid = by + BOX_H / 2;
            return (
              <g key={r.key}>
                <g {...tipProps(r.tipTitle)}>
                  <rect x={BOX1_X} y={y - 8} width={W - 48} height={16} fill="transparent" pointerEvents="all" />
                  <text x={BOX1_X} y={y + 4} className={s.ts} style={{fill: r.color, fontWeight: 700}}>
                    {r.title}
                  </text>
                  <TipMark x={BOX1_X} y={y + 4} text={r.title} size={11.5} bold anchor="start" />
                </g>

                <line x1={BOX1_X + r.w1 + 1} y1={mid} x2={BOX2_X - 3} y2={mid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#sgpArrow)" />
                <line x1={BOX2_X + BOX2_W + 1} y1={mid} x2={BOX3_X - 3} y2={mid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#sgpArrow)" />

                <g {...tipProps(r.tipBox1)}>
                  <rect x={BOX1_X} y={by} width={r.w1} height={BOX_H} rx={7} fill={tint(r.color, 16)} stroke={r.color} strokeWidth={1.5} />
                  <text x={BOX1_X + r.w1 / 2} y={by + 14} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                    {r.l1}
                  </text>
                  <text x={BOX1_X + r.w1 / 2} y={by + 28} textAnchor="middle" className={s.ts}>
                    {r.l2}
                  </text>
                  <TipMark x={BOX1_X + r.w1 / 2} y={by + 14} text={r.l1} bold dy={3} />
                </g>

                <g {...tipProps('읽은 표본의 기울기를 평균 내어 이번 갱신의 방향으로 씁니다.')}>
                  <rect x={BOX2_X} y={by} width={BOX2_W} height={BOX_H} rx={7} fill="none" stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
                  <text x={BOX2_X + BOX2_W / 2} y={by + 21} textAnchor="middle" className={s.t}>
                    평균 기울기
                  </text>
                  <TipMark x={BOX2_X + BOX2_W / 2} y={by + 21} text="평균 기울기" dy={3} />
                </g>

                <g {...tipProps('평균 기울기로 파라미터를 한 번 갱신하는 일입니다. 두 방식 모두 갱신할 때마다 횟수가 하나 늘어납니다.')}>
                  <rect x={BOX3_X} y={by} width={BOX3_W} height={BOX_H} rx={7} fill="none" stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
                  <text x={BOX3_X + BOX3_W / 2} y={by + 21} textAnchor="middle" className={s.t}>
                    갱신 1번
                  </text>
                  <TipMark x={BOX3_X + BOX3_W / 2} y={by + 21} text="갱신 1번" dy={3} />
                </g>

                <g {...tipProps(r.tipResult)}>
                  <rect x={BOX1_X} y={by + BOX_H + 8} width={W - 48} height={20} fill="transparent" pointerEvents="all" />
                  <text x={BOX1_X} y={by + BOX_H + 23} className={s.t} style={{fill: r.color, fontWeight: 700}}>
                    {r.result}
                  </text>
                  <TipMark x={BOX1_X} y={by + BOX_H + 23} text={r.result} bold anchor="start" />
                </g>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
