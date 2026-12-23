import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 결정 그루터기(문턱 하나)로는 정답이 세 번 바뀌는 열 점을 8개까지만 맞힌다는 점을 보여 주는 정적 그림.
// 위: 점 x = 1..10과 정답(+1 파랑, -1 주황), 정답이 바뀌는 세 곳. 아래: 문턱을 0.5~10.5에 둘 때 맞히는 개수(막대).
// 그루터기는 x가 문턱보다 작으면 +1, 아니면 -1이라고 답한다. 반대 방향(작으면 -1)은 맞히는 개수가 10에서 뺀 값이라 5를 넘지 못해 따로 그리지 않는다.
// 좌표: viewBox 440 x 362. 머리말 y 18, 점 번호 y 50, 점 중심 y 76(반지름 13), 바뀜 표시 y 94~114, 바뀜 설명 y 130,
//   막대 바닥 y 300, 막대 최대 높이 150(개수 10, 위 점선 y 150), 문턱 숫자 y 316, 축 설명 y 336, 요약 y 354.

const W = 440;
const H = 362;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CPOS = 'var(--va)'; // 정답 +1
const CNEG = 'var(--vb)'; // 정답 -1
const CHI = 'var(--vc)'; // 가장 많이 맞히는 문턱, 정답이 바뀌는 곳
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const YS = [1, 1, 1, -1, -1, 1, 1, -1, -1, -1];
const N = YS.length;
const PX = (i) => 40 + (i - 1) * 40; // 점 i의 가로 중심(1~10): 40 ~ 400
const TX = (k) => PX(1) - 20 + k * 40; // 문턱 k+0.5의 가로 위치(k = 0~10): 20 ~ 420

// 문턱 k + 0.5에서 x < k+0.5 이면 +1, 아니면 -1 로 답했을 때 틀리는 점과 맞히는 개수
const STUMPS = Array.from({length: N + 1}, (_, k) => {
  const wrong = YS.map((y, i) => (i + 1 < k + 0.5 ? 1 : -1) !== y ? i + 1 : 0).filter((v) => v > 0);
  return {t: k + 0.5, wrong, right: N - wrong.length};
});
const BEST = Math.max(...STUMPS.map((r) => r.right));
const FLIPS = YS.map((y, i) => (i > 0 && YS[i - 1] !== y ? i : 0)).filter((v) => v > 0); // 점 i와 i+1 사이: 3, 5, 7

const BAR_BASE = 300;
const BAR_UNIT = 15;
const BAR_W = 26;

export default function BoostingStumpLimit() {
  const {tipProps, tipLayer} = useSvgTip();
  const topY = BAR_BASE - N * BAR_UNIT;

  const listWrong = (a) => a.join(', ');
  const tipBar = (r) =>
    r.wrong.length === 0
      ? `문턱 ${r.t}: 열 점을 모두 맞힙니다.`
      : `문턱 ${r.t}: x가 ${r.t}보다 작으면 +1, 아니면 -1이라고 답합니다. ${listWrong(r.wrong)}번을 틀려서 ${r.right}개를 맞힙니다.${r.right === BEST ? ` 이 값이 가장 높은 ${BEST}개입니다.` : ''}`;

  return (
    <Viz
      title="문턱 하나로는 열 점을 다 맞힐 수 없다"
      caption="위: 점 열 개와 정답입니다. 정답이 +1에서 -1로, 다시 +1로, 다시 -1로 세 번 바뀝니다. 아래: 결정 그루터기의 문턱을 점 사이 열한 곳에 하나씩 두었을 때 열 점 중 몇 개를 맞히는지입니다. 문턱 왼쪽은 +1, 오른쪽은 -1이라고 답하는 그루터기입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="점 열 개가 x = 1부터 10까지 직선 위에 있고 정답은 순서대로 +1, +1, +1, -1, -1, +1, +1, -1, -1, -1이라 정답이 세 번 바뀐다. 아래 막대그래프는 문턱을 0.5부터 10.5까지 점 사이 열한 곳에 두었을 때 맞히는 개수로 5, 6, 7, 8, 7, 6, 7, 8, 7, 6, 5이다. 가장 높은 막대는 문턱 3.5와 7.5의 8개이고 열 개를 모두 맞히는 문턱은 없다."
        >
          <text x={W / 2} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            점 열 개와 정답
          </text>

          {/* 점 번호, 점, 정답 */}
          {YS.map((y, i) => {
            const x = i + 1;
            const c = y > 0 ? CPOS : CNEG;
            return (
              <g key={`pt-${x}`} {...tipProps(`점 x = ${x}입니다. 정답은 ${y > 0 ? '+1' : '-1'}입니다.`)}>
                <text x={PX(x)} y={50} textAnchor="middle" className={s.ts}>
                  {x}
                </text>
                <circle cx={PX(x)} cy={76} r={13} fill={c} />
                <text x={PX(x)} y={81} textAnchor="middle" style={{fill: '#fff', fontSize: 15, fontWeight: 700, pointerEvents: 'none'}}>
                  {y > 0 ? '+' : '−'}
                </text>
              </g>
            );
          })}

          {/* 정답이 바뀌는 곳 */}
          {FLIPS.map((i) => (
            <g key={`fl-${i}`} {...tipProps(`x = ${i}와 ${i + 1} 사이에서 정답이 ${YS[i - 1] > 0 ? '+1에서 -1' : '-1에서 +1'}로 바뀝니다. 문턱 하나는 이런 곳을 한 군데만 잡을 수 있습니다.`)}>
              <line x1={TX(i)} y1={102} x2={TX(i)} y2={114} stroke={CHI} strokeWidth={2} />
              <path d={`M${TX(i) - 5} 102 L${TX(i) + 5} 102 L${TX(i)} 94 Z`} fill={CHI} />
              <rect x={TX(i) - 12} y={92} width={24} height={24} fill="transparent" pointerEvents="all" />
            </g>
          ))}
          <g {...tipProps('정답이 바뀌는 곳입니다. 열 점에서는 세 군데(3과 4 사이, 5와 6 사이, 7과 8 사이)인데 결정 그루터기는 문턱이 하나라서 한 군데만 나눌 수 있습니다.')}>
            <text x={W / 2} y={130} textAnchor="middle" className={s.ts} style={{fill: CHI, fontWeight: 700}}>
              ▲ 정답이 바뀌는 곳 세 군데
            </text>
             <TipMark x={W / 2} y={130} text="▲ 정답이 바뀌는 곳 세 군데" size={11.5} bold />
          </g>

          {/* 막대그래프: 문턱마다 맞히는 개수 */}
          <g {...tipProps('열 점을 모두 맞히는 경우의 막대 높이(10)입니다. 문턱 하나로는 어디에 두어도 여기에 도달하지 못합니다.')}>
            <line x1={14} y1={topY} x2={W - 14} y2={topY} stroke={CBAD} strokeWidth={1.2} strokeDasharray="5 4" />
            <line x1={14} y1={topY} x2={W - 14} y2={topY} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          </g>
          <text x={W - 14} y={topY - 6} textAnchor="end" className={s.ts} style={{fill: CBAD, fontWeight: 700}}>
            10개 (모두 맞힘)
          </text>
          <line x1={14} y1={BAR_BASE} x2={W - 14} y2={BAR_BASE} stroke={MUTED} strokeWidth={1} />

          {STUMPS.map((r, k) => {
            const h = r.right * BAR_UNIT;
            const best = r.right === BEST;
            return (
              <g key={`bar-${k}`} {...tipProps(tipBar(r))}>
                <rect x={TX(k) - BAR_W / 2} y={BAR_BASE - h} width={BAR_W} height={h} rx={3} fill={best ? CHI : tint(BASE, 14)} stroke={best ? CHI : LINE} strokeWidth={1} />
                <rect x={TX(k) - 20} y={topY - 4} width={40} height={BAR_BASE - topY + 4} fill="transparent" pointerEvents="all" />
                <text x={TX(k)} y={BAR_BASE - h - 5} textAnchor="middle" className={s.t} style={{fontWeight: best ? 700 : 400, fill: best ? CHI : BASE, fontVariantNumeric: 'tabular-nums'}}>
                  {r.right}
                </text>
                <text x={TX(k)} y={BAR_BASE + 16} textAnchor="middle" className={s.ts} style={{fontVariantNumeric: 'tabular-nums'}}>
                  {r.t}
                </text>
              </g>
            );
          })}

          <g {...tipProps('문턱의 위치입니다. 3.5는 x = 3과 4 사이를 가르는 문턱이고, x가 3.5보다 작으면 +1, 아니면 -1이라고 답합니다.')}>
            <text x={W / 2} y={336} textAnchor="middle" className={s.ts}>
              문턱 위치 (막대 위 숫자: 맞힌 점 수)
            </text>
            <TipMark x={W / 2} y={336} text="문턱 위치 (막대 위 숫자: 맞힌 점 수)" size={11.5} />
          </g>
          <text x={W / 2} y={356} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            가장 높아도 {BEST} / {N} (문턱 3.5와 7.5)
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
