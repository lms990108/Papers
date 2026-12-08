import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 본문 계산 예(정답 3, 3, 1, 3 / w = 0에서 시작 / learning rate 0.1)를 그림으로 따라가는 정적 그림.
// 가로는 읽은 표본 수(= 기울기를 계산한 횟수), 세로는 w. SGD(주황)는 표본 하나를 읽을 때마다 w를 갱신하고,
// batch 방식(파랑)은 표본 네 개를 모두 읽은 뒤 평균 기울기 -5로 한 번만 갱신한다. 표본 네 개 전체의 오차가 가장 작은 w는 정답의 평균 2.5.
// 좌표: viewBox 460 x 344. 범례 y 18~36, 그래프 y 74(w = 2.8)~262(w = 0), x 60~420, 가로 눈금 이름 y 278~292, 축 이름 y 308, 요약 y 328.

const W = 460;
const H = 344;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TARGETS = [3, 3, 1, 3];
const EPS = 0.1;
const SGD_W = (() => {
  const out = [0];
  let w = 0;
  TARGETS.forEach((t) => {
    w -= EPS * 2 * (w - t);
    out.push(w);
  });
  return out; // 0, 0.6, 1.08, 1.064, 1.4512
})();
const BATCH_W = (() => {
  const g = TARGETS.reduce((a, t) => a + 2 * (0 - t), 0) / TARGETS.length; // -5
  return -EPS * g; // 0.5
})();
const GOAL = TARGETS.reduce((a, b) => a + b, 0) / TARGETS.length; // 2.5

const L = 60;
const R = 420;
const T = 74;
const B = 262;
const W_MAX = 2.8;
const gx = (k) => L + (k / 4) * (R - L);
const gy = (w) => B - (w / W_MAX) * (B - T);
const f = (v) => String(parseFloat(v.toFixed(4)));

const grads = (() => {
  let w = 0;
  return TARGETS.map((t) => {
    const g = 2 * (w - t);
    w -= EPS * g;
    return g;
  });
})();

export default function SgdStepCompare() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="같은 기울기 계산 4번 뒤의 w"
      caption="정답이 3, 3, 1, 3인 표본 네 개를 읽으며 w = 0에서 출발한 모습입니다(learning rate 0.1). 가로는 읽은 표본 수이고, 표본 하나를 읽을 때마다 기울기 계산이 한 번 듭니다. 주황은 표본 하나씩 읽고 바로 갱신하는 SGD, 파랑은 표본 네 개를 모아 한 번만 갱신하는 batch 방식입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="가로는 읽은 표본 수, 세로는 w이다. SGD는 표본을 하나 읽을 때마다 w를 갱신해 0, 0.6, 1.08, 1.064, 1.4512가 된다. 정답이 1인 세 번째 표본에서는 w가 조금 줄어든다. batch 방식은 표본 네 개를 모두 읽을 때까지 w가 0이고, 표본 네 개의 평균 기울기 마이너스 5로 한 번 갱신해 0.5가 된다. 표본 네 개 전체의 오차를 가장 작게 하는 w는 정답의 평균 2.5이다."
        >
          {/* 범례 */}
          <g {...tipProps('SGD는 표본 하나의 기울기로 바로 w를 갱신합니다. 표본 네 개를 읽는 동안 갱신이 네 번 일어납니다.')}>
            <rect x={L} y={8} width={260} height={16} fill="transparent" pointerEvents="all" />
            <circle cx={L + 6} cy={16} r={5} fill={CB} />
            <text x={L + 18} y={20} className={s.ts} style={{fill: CB, fontWeight: 700}}>
              SGD: 표본 하나를 읽을 때마다 갱신
            </text>
            <TipMark x={L + 18} y={20} text="SGD: 표본 하나를 읽을 때마다 갱신" size={11.5} bold anchor="start" />
          </g>
          <g {...tipProps('batch 방식은 표본 네 개의 기울기를 모두 구해 평균을 낸 뒤에야 w를 갱신합니다. 그 전까지 w는 그대로입니다.')}>
            <rect x={L} y={28} width={260} height={16} fill="transparent" pointerEvents="all" />
            <circle cx={L + 6} cy={36} r={5} fill={CA} />
            <text x={L + 18} y={40} className={s.ts} style={{fill: CA, fontWeight: 700}}>
              batch: 표본 네 개를 모아 한 번만 갱신
            </text>
            <TipMark x={L + 18} y={40} text="batch: 표본 네 개를 모아 한 번만 갱신" size={11.5} bold anchor="start" />
          </g>

          {/* 축 */}
          <line x1={L} y1={B} x2={R + 12} y2={B} stroke="var(--ifm-color-emphasis-500)" />
          <line x1={L} y1={T - 6} x2={L} y2={B} stroke="var(--ifm-color-emphasis-400)" />
          {[0, 1, 2].map((v) => (
            <g key={v}>
              <line x1={L - 4} y1={gy(v)} x2={L} y2={gy(v)} stroke="var(--ifm-color-emphasis-500)" />
              <text x={L - 8} y={gy(v) + 4} textAnchor="end" className={s.ts}>
                {v}
              </text>
            </g>
          ))}
          <g {...tipProps('파라미터 w의 값입니다. 그림의 모든 점이 w의 위치를 가리킵니다.')}>
            <rect x={L - 40} y={T - 22} width={40} height={18} fill="transparent" pointerEvents="all" />
            <text x={L - 8} y={T - 9} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>
              w
            </text>
            <TipMark x={L - 8} y={T - 9} text="w" size={11.5} bold anchor="end" />
          </g>

          {/* 목표 */}
          <g {...tipProps(`표본 네 개 전체의 오차를 가장 작게 하는 w입니다. 정답 3, 3, 1, 3의 평균 ${GOAL}입니다.`)}>
            <rect x={L} y={gy(GOAL) - 20} width={R - L + 12} height={26} fill="transparent" pointerEvents="all" />
            <line x1={L} y1={gy(GOAL)} x2={R + 12} y2={gy(GOAL)} stroke={COK} strokeWidth={1.5} strokeDasharray="5 3" />
            <text x={R + 12} y={gy(GOAL) - 6} textAnchor="end" className={s.ts} style={{fill: COK, fontWeight: 700}}>
              목표 w = {GOAL}
            </text>
            <TipMark x={R + 12} y={gy(GOAL) - 6} text={`목표 w = ${GOAL}`} size={11.5} bold anchor="end" />
          </g>

          {/* 가로 눈금 이름 */}
          {[0, 1, 2, 3, 4].map((k) => (
            <g key={k}>
              <line x1={gx(k)} y1={B} x2={gx(k)} y2={B + 4} stroke="var(--ifm-color-emphasis-500)" />
              {k === 0 ? (
                <g {...tipProps('출발점입니다. 두 방식 모두 w = 0에서 시작합니다.')}>
                  <rect x={gx(k) - 26} y={B + 6} width={52} height={32} fill="transparent" pointerEvents="all" />
                  <text x={gx(k)} y={B + 18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                    시작
                  </text>
                  <TipMark x={gx(k)} y={B + 18} text="시작" size={11.5} bold />
                  <text x={gx(k)} y={B + 32} textAnchor="middle" className={s.ts}>
                    w = 0
                  </text>
                </g>
              ) : (
                <g {...tipProps(`${k}번째 표본입니다. 정답은 ${TARGETS[k - 1]}이고, 이 표본의 기울기는 2(w − ${TARGETS[k - 1]})로 ${f(grads[k - 1])}입니다.`)}>
                  <rect x={gx(k) - 26} y={B + 6} width={52} height={32} fill="transparent" pointerEvents="all" />
                  <text x={gx(k)} y={B + 18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                    {`표본 ${k}`}
                  </text>
                  <TipMark x={gx(k)} y={B + 18} text={`표본 ${k}`} size={11.5} bold />
                  <text x={gx(k)} y={B + 32} textAnchor="middle" className={s.ts}>
                    {`정답 ${TARGETS[k - 1]}`}
                  </text>
                </g>
              )}
            </g>
          ))}
          <text x={(L + R) / 2} y={B + 50} textAnchor="middle" className={s.ts}>
            읽은 표본 수 (기울기를 계산한 횟수)
          </text>

          {/* batch: 네 번 읽는 동안 그대로, 마지막에 한 번 고침 */}
          <g {...tipProps(`표본 네 개를 모두 읽을 때까지 w는 0에서 움직이지 않습니다. 기울기는 −6, −6, −2, −6이고 평균은 −5입니다.`)}>
            <line x1={L} y1={B} x2={gx(4)} y2={B} stroke={CA} strokeWidth={4} strokeLinecap="round" />
            <line x1={L} y1={B} x2={gx(4)} y2={B} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>
          <g {...tipProps(`평균 기울기 −5로 한 번 갱신한 결과입니다. w = 0 − 0.1 × (−5) = ${f(BATCH_W)}.`)}>
            <line x1={gx(4)} y1={B} x2={gx(4)} y2={gy(BATCH_W) + 6} stroke={CA} strokeWidth={2.5} strokeDasharray="4 3" />
            <circle cx={gx(4)} cy={gy(BATCH_W)} r={11} fill="transparent" pointerEvents="all" />
            <circle cx={gx(4)} cy={gy(BATCH_W)} r={6} fill={CA} stroke={SURF} strokeWidth={2} />
          </g>
          <text x={gx(4) - 12} y={gy(BATCH_W) + 4} textAnchor="end" className={s.t} style={{fill: CA, fontWeight: 700}}>
            {f(BATCH_W)}
          </text>

          {/* SGD */}
          <polyline points={SGD_W.map((w, k) => `${gx(k)},${gy(w)}`).join(' ')} fill="none" stroke={CB} strokeWidth={2.5} strokeLinejoin="round" />
          {SGD_W.map((w, k) => {
            if (k === 0) return null;
            const label =
              k === 3
                ? {x: gx(k), y: gy(w) + 17, a: 'middle'}
                : k === 2
                  ? {x: gx(k), y: gy(w) - 11, a: 'middle'}
                  : k === 1
                    ? {x: gx(k) - 10, y: gy(w) - 7, a: 'end'}
                    : {x: gx(k) - 12, y: gy(w) - 7, a: 'end'};
            const g = grads[k - 1];
            const prev = SGD_W[k - 1];
            const tip =
              k === 3
                ? `정답이 1인 표본이라 기울기는 2 × (${f(prev)} − 1) = ${f(g)}로 양수입니다. 그래서 w를 왼쪽으로 밀어 ${f(prev)}에서 ${f(w)}로 조금 줄어듭니다.`
                : `기울기 ${f(g)}를 써서 w = ${f(prev)} − 0.1 × (${f(g)}) = ${f(w)}가 됩니다.`;
            return (
              <g key={k} {...tipProps(tip)}>
                <circle cx={gx(k)} cy={gy(w)} r={11} fill="transparent" pointerEvents="all" />
                <circle cx={gx(k)} cy={gy(w)} r={6} fill={CB} stroke={SURF} strokeWidth={2} />
                <text x={label.x} y={label.y} textAnchor={label.a} className={s.t} style={{fill: CB, fontWeight: 700}}>
                  {f(w)}
                </text>
              </g>
            );
          })}
          <circle cx={gx(0)} cy={gy(0)} r={6} fill={SURF} stroke={BASE} strokeWidth={2} pointerEvents="none" />

          {/* 줄어든 갱신 설명 */}
          <g {...tipProps('세 번째 표본은 정답이 1이라 w를 왼쪽으로 밀었습니다. 표본 하나의 기울기는 전체 평균과 다른 쪽을 가리킬 수 있습니다.')}>
            <rect x={228} y={gy(SGD_W[3]) + 26} width={178} height={32} fill="transparent" pointerEvents="all" />
            <text x={gx(3) - 10} y={gy(SGD_W[3]) + 38} textAnchor="middle" className={s.ts}>
              정답 1인 표본이 왼쪽으로 밀어
            </text>
            <text x={gx(3) - 10} y={gy(SGD_W[3]) + 52} textAnchor="middle" className={s.ts}>
              1.08에서 1.064로 줄어듦
            </text>
            <TipMark x={gx(3) - 10} y={gy(SGD_W[3]) + 52} text="1.08에서 1.064로 줄어듦" size={11.5} />
          </g>

          <g {...tipProps('기울기 계산은 두 방식 모두 네 번인데, SGD는 w를 네 번 고쳐 1.4512까지 갔고 batch 방식은 한 번 고쳐 0.5입니다. 목표 2.5에는 SGD가 더 가깝습니다.')}>
            <rect x={L - 20} y={B + 56} width={R - L + 40} height={22} fill="transparent" pointerEvents="all" />
            <text x={(L + R) / 2} y={B + 72} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              계산은 같은 4번, 갱신은 SGD 4번 · batch 1번
            </text>
            <TipMark x={(L + R) / 2} y={B + 72} text="계산은 같은 4번, 갱신은 SGD 4번 · batch 1번" bold />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
