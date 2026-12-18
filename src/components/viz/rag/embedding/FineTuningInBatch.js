import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// batch 4개(질문 q1~q4, 정답 청크 p1~p4)의 in-batch negatives를 4x4 코사인 표로 보여 주는 정적 그림.
// 대각선(맞는 짝)은 초록 테두리, 정답보다 점수가 높은 틀린 칸(q2-p1)은 빨강 테두리.
// 오른쪽 열은 scale 20을 곱해 소프트맥스를 한 뒤의 정답 확률과 오차(−ln p).
// 좌표: viewBox 460 x 296.

const W = 460;
const H = 296;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const Q = ['출장비 정산 기한?', '해외 출장에 노트북?', '연차 이월돼?', '법인카드 분실'];
const P = ['출장 경비\n정산', '전산 자산\n반출', '연차 이월\n규정', '법인카드\n분실 신고'];
const M = [
  [0.62, 0.55, 0.3, 0.2],
  [0.58, 0.51, 0.25, 0.33],
  [0.18, 0.22, 0.71, 0.4],
  [0.21, 0.35, 0.38, 0.66],
];
const SCALE = 20;

const rowStat = (i) => {
  const z = M[i].map((v) => v * SCALE);
  const e = z.map((v) => Math.exp(v - z[i]));
  const sum = e.reduce((a, b) => a + b, 0);
  const p = 1 / sum;
  return {p, loss: -Math.log(p)};
};

const LABEL_W = 118;
const X0 = 16 + LABEL_W; // 표 왼쪽
const CW = 52;
const CH = 40;
const Y0 = 70; // 표 위쪽
const STAT_X = X0 + 4 * CW + 14;

export default function FineTuningInBatch() {
  const {tipProps, tipLayer} = useSvgTip();
  const stats = M.map((_, i) => rowStat(i));
  const mean = stats.reduce((a, b) => a + b.loss, 0) / stats.length;

  return (
    <Viz
      title="batch 4개 안에서 질문마다 정답 1개와 틀린 청크 3개"
      caption="행이 질문, 열이 청크입니다. 초록 테두리(대각선)가 맞는 짝이고 나머지 세 칸이 in-batch negatives입니다. q2 행에서는 틀린 칸 p1(0.58)이 정답 p2(0.51)보다 높아 오차가 크게 나옵니다. 오른쪽은 코사인에 scale 20을 곱해 행마다 소프트맥스를 한 결과입니다. 값은 설명용입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="질문 4개와 청크 4개의 코사인 유사도 표다. 대각선 칸 0.62, 0.51, 0.71, 0.66이 맞는 짝이다. 둘째 행에서는 틀린 칸 0.58이 정답 칸 0.51보다 높다. 오른쪽 열에 행별 정답 확률과 오차가 0.801과 0.222, 0.197과 1.627, 0.998과 0.002, 0.994와 0.006으로 적혀 있고, 평균 오차는 0.464다."
        >
          {P.map((label, j) => {
            const cx = X0 + j * CW + CW / 2;
            const [a, b] = label.split('\n');
            return (
              <g key={`p-${j}`} {...tipProps(`p${j + 1}: q${j + 1}의 정답 청크입니다. 같은 batch의 다른 질문 세 개에게는 틀린 청크(in-batch negative)로 쓰입니다.`)}>
                <rect x={cx - CW / 2} y={18} width={CW} height={46} fill="transparent" pointerEvents="all" />
                <text x={cx} y={30} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                  p{j + 1}
                </text>
                <text x={cx} y={45} textAnchor="middle" className={s.ts}>
                  {a}
                </text>
                <text x={cx} y={58} textAnchor="middle" className={s.ts}>
                  {b}
                </text>
              </g>
            );
          })}
          <g {...tipProps('정답 확률은 행마다 네 칸에 scale 20을 곱하고 소프트맥스를 해서 얻은 정답 칸의 몫입니다. 오차는 −ln(정답 확률)이라 정답 확률이 1에 가까우면 0에 가깝습니다.')}>
            <rect x={STAT_X - 4} y={30} width={W - STAT_X} height={34} fill="transparent" pointerEvents="all" />
            <text x={STAT_X + 28} y={45} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              정답 확률
            </text>
            <TipMark x={STAT_X + 28} y={45} text="정답 확률" size={11.5} bold />
            <text x={STAT_X + 78} y={45} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              오차
            </text>
          </g>

          {Q.map((q, i) => {
            const cy = Y0 + i * CH + CH / 2;
            const st = stats[i];
            const bad = st.loss > 1;
            return (
              <g key={`q-${i}`}>
                <g {...tipProps(`q${i + 1}: "${q}" 이 행에서 학습은 네 청크 중 p${i + 1}을 고르는 4지선다를 냅니다.`)}>
                  <rect x={16} y={cy - CH / 2} width={LABEL_W - 6} height={CH} fill="transparent" pointerEvents="all" />
                  <text x={20} y={cy - 3} className={s.ts} style={{fontWeight: 700}}>
                    q{i + 1}
                  </text>
                  <text x={20} y={cy + 12} className={s.ts}>
                    {q}
                  </text>
                </g>
                {M[i].map((v, j) => {
                  const x = X0 + j * CW;
                  const diag = i === j;
                  const wrong = !diag && v > M[i][i];
                  const stroke = diag ? 'var(--vok)' : wrong ? 'var(--vbad)' : LINE;
                  const tip = diag
                    ? `q${i + 1}과 p${i + 1}: 맞는 짝입니다. 코사인 ${v.toFixed(2)}, scale을 곱하면 ${(v * SCALE).toFixed(1)}. 학습은 이 칸을 키우는 쪽으로 움직입니다.`
                    : wrong
                      ? `q${i + 1}과 p${j + 1}: 틀린 짝인데 코사인 ${v.toFixed(2)}로 정답 칸(${M[i][i].toFixed(2)})보다 높습니다. "출장"이 겹쳐 원래 모델이 가깝다고 본 경우이고, 이 행의 오차 대부분이 이 칸에서 나옵니다.`
                      : `q${i + 1}과 p${j + 1}: 틀린 짝(in-batch negative)입니다. 코사인 ${v.toFixed(2)}, scale을 곱하면 ${(v * SCALE).toFixed(1)}. 학습은 이 칸을 줄이는 쪽으로 움직입니다.`;
                  return (
                    <g key={`c-${i}-${j}`} {...tipProps(tip)}>
                      <rect
                        x={x + 2}
                        y={cy - CH / 2 + 2}
                        width={CW - 4}
                        height={CH - 4}
                        rx={5}
                        fill={tint(diag ? 'var(--vok)' : wrong ? 'var(--vbad)' : 'var(--va)', Math.round(6 + v * 30))}
                        stroke={stroke}
                        strokeWidth={diag || wrong ? 2 : 1}
                        pointerEvents="all"
                      />
                      <text x={x + CW / 2} y={cy + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: diag || wrong ? 700 : 400}}>
                        {v.toFixed(2)}
                      </text>
                    </g>
                  );
                })}
                <g
                  {...tipProps(
                    bad
                      ? `q${i + 1} 행: 정답 확률 ${st.p.toFixed(3)}, 오차 −ln ${st.p.toFixed(3)} = ${st.loss.toFixed(3)}. 틀린 칸이 정답보다 높아 batch 오차의 대부분을 이 행이 차지합니다.`
                      : `q${i + 1} 행: 정답 확률 ${st.p.toFixed(3)}, 오차 ${st.loss.toFixed(3)}. 정답 칸이 이미 가장 높아 학습이 이 행을 거의 건드리지 않습니다.`
                  )}
                >
                  <rect x={STAT_X - 4} y={cy - CH / 2 + 2} width={W - STAT_X - 12} height={CH - 4} rx={5} fill={bad ? tint('var(--vbad)', 12) : 'transparent'} pointerEvents="all" />
                  <text x={STAT_X + 28} y={cy + 4.5} textAnchor="middle" className={s.t}>
                    {st.p.toFixed(3)}
                  </text>
                  <text x={STAT_X + 78} y={cy + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: bad ? 700 : 400, fill: bad ? 'var(--vbad)' : undefined}}>
                    {st.loss.toFixed(3)}
                  </text>
                </g>
              </g>
            );
          })}

          <line x1={16} y1={Y0 + 4 * CH + 10} x2={W - 16} y2={Y0 + 4 * CH + 10} stroke={LINE} strokeWidth={1} />
          <g {...tipProps(`batch 오차는 네 행 오차의 평균입니다: (${stats.map((x) => x.loss.toFixed(3)).join(' + ')}) ÷ 4 = ${mean.toFixed(3)}. 가중치는 이 값이 줄어드는 방향으로 고쳐집니다.`)}>
            <rect x={STAT_X - 80} y={Y0 + 4 * CH + 14} width={W - STAT_X + 68} height={26} fill="transparent" pointerEvents="all" />
            <text x={W - 28} y={Y0 + 4 * CH + 32} textAnchor="end" className={s.t} style={{fontWeight: 700}}>
              batch 오차 = 평균 {mean.toFixed(3)}
            </text>
            <TipMark x={W - 28} y={Y0 + 4 * CH + 32} text={`batch 오차 = 평균 ${mean.toFixed(3)}`} anchor="end" bold />
          </g>
          <text x={16} y={Y0 + 4 * CH + 54} className={s.ts}>
            초록: 맞는 짝 · 빨강: 정답보다 높은 틀린 짝
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
