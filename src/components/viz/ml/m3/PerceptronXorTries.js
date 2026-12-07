import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import TipLabel from '../m2/TipLabel';
import {clipHalfPlane, clipLine} from './geom';

// 문제점 절의 상황 그림: "의견이 뚜렷한 리뷰"(XOR) 네 점에 직선 하나를 세 가지로 그어 본다. 어느 선이든 틀린 점이 남는다.
// 점 (x1, x2) = (좋다 횟수, 나쁘다 횟수), 정답은 (1,0)과 (0,1)이 1, (0,0)과 (1,1)이 0.
// 좌표: viewBox 460 x 274. 패널 세 개(x 4, 156, 308)가 148px씩. 패널 안 평면은 128 x 128, 값 -0.35~1.35.

const W = 460;
const H = 274;
const PANEL_X = [4, 156, 308];
const PL = 16; // 패널 왼쪽에서 평면까지
const PS = 128; // 평면 한 변
const PT = 66;
const DMIN = -0.35;
const DMAX = 1.35;

const PTS = [
  {x: 0, y: 0, t: 0, desc: '좋다 0번, 나쁘다 0번'},
  {x: 1, y: 0, t: 1, desc: '좋다 1번, 나쁘다 0번'},
  {x: 0, y: 1, t: 1, desc: '좋다 0번, 나쁘다 1번'},
  {x: 1, y: 1, t: 0, desc: '좋다 1번, 나쁘다 1번'},
];
// 시도: a x1 + b x2 + c > 0 이면 1
const TRIES = [
  {a: 1, b: 1, c: -0.5, formula: 'x₁ + x₂ − 0.5 > 0', how: '둘 중 하나라도 나오면 1로 읽는 선입니다.'},
  {a: 1, b: -1, c: -0.5, formula: 'x₁ − x₂ − 0.5 > 0', how: '좋다만 나오고 나쁘다는 안 나왔을 때 1로 읽는 선입니다.'},
  {a: 1, b: 0, c: -0.5, formula: 'x₁ − 0.5 > 0', how: '좋다가 나왔으면 1로 읽는 선입니다.'},
];
const pred = (tr, p) => (tr.a * p.x + tr.b * p.y + tr.c > 0 ? 1 : 0);

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';

export default function PerceptronXorTries() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="직선 하나로 네 점을 가르려는 세 번의 시도"
      caption="점 안의 숫자와 색이 정답입니다(주황 1, 파랑 0). 평면의 점선이 점수 s가 0이 되는 직선이고, 옅은 주황으로 칠한 쪽이 퍼셉트론이 1로 읽는 쪽입니다. 읽은 값이 정답과 다른 점에는 빨간 테두리를 둘렀습니다. 가로축 x₁은 ‘좋다’가 나온 횟수, 세로축 x₂는 ‘나쁘다’가 나온 횟수입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="좋다와 나쁘다 횟수 평면의 네 점, (1,0)과 (0,1)은 정답 1이고 (0,0)과 (1,1)은 정답 0이다. 직선 세 개를 그어 보면 첫째는 (1,1)을, 둘째는 (0,1)을, 셋째는 (1,1)과 (0,1)을 잘못 읽는다."
        >
          {TRIES.map((tr, k) => {
            const x0 = PANEL_X[k];
            const L = x0 + PL;
            const X = (v) => L + ((v - DMIN) / (DMAX - DMIN)) * PS;
            const Y = (v) => PT + PS - ((v - DMIN) / (DMAX - DMIN)) * PS;
            const rect = [[DMIN, DMIN], [DMAX, DMIN], [DMAX, DMAX], [DMIN, DMAX]];
            const region = clipHalfPlane(rect, tr.a, tr.b, tr.c);
            const seg = clipLine(tr.a, tr.b, tr.c, DMIN, DMAX, DMIN, DMAX);
            const wrong = PTS.filter((p) => pred(tr, p) !== p.t);
            return (
              <g key={tr.formula}>
                {k > 0 ? <line x1={x0 - 2} y1={6} x2={x0 - 2} y2={H - 10} stroke={LINE} strokeDasharray="4 4" /> : null}
                <TipLabel x={x0 + 74} y={16} bold text={`시도 ${k + 1}`} tip={tipProps(`직선 하나를 이렇게 그어 보는 시도입니다. ${tr.how}`)} />
                <TipLabel
                  x={x0 + 74}
                  y={34}
                  size={11.5}
                  text={tr.formula}
                  tip={tipProps(`점수 s = ${tr.formula.replace(' > 0', '')}이고, s가 0보다 크면 1, 아니면 0으로 읽습니다. 점선은 s = 0인 곳입니다.`)}
                />

                {/* 평면 바탕과 1로 읽는 쪽 */}
                <rect x={L} y={PT} width={PS} height={PS} fill="none" stroke="var(--ifm-color-emphasis-400)" />
                {region.length >= 3 ? (
                  <g {...tipProps('퍼셉트론이 1로 읽는 쪽입니다. 이 안에 들어간 점은 정답과 상관없이 1로 판정됩니다.')}>
                    <polygon points={region.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')} fill="var(--vb)" fillOpacity={0.14} />
                  </g>
                ) : null}
                <line x1={X(0)} y1={PT} x2={X(0)} y2={PT + PS} stroke="var(--vgrid)" />
                <line x1={X(1)} y1={PT} x2={X(1)} y2={PT + PS} stroke="var(--vgrid)" />
                <line x1={L} y1={Y(0)} x2={L + PS} y2={Y(0)} stroke="var(--vgrid)" />
                <line x1={L} y1={Y(1)} x2={L + PS} y2={Y(1)} stroke="var(--vgrid)" />
                {[0, 1].map((v) => (
                  <g key={`tk${v}`}>
                    <text x={X(v)} y={PT + PS + 14} textAnchor="middle" className={s.ts}>{v}</text>
                    <text x={L - 5} y={Y(v) + 4} textAnchor="end" className={s.ts}>{v}</text>
                  </g>
                ))}
                <TipLabel x={L + PS} y={PT + PS + 28} anchor="end" size={11.5} text="x₁ 좋다 횟수" tip={tipProps('가로축입니다. 리뷰에 "좋다"가 나온 횟수 x₁이고 여기서는 0 또는 1입니다.')} />
                <TipLabel x={L} y={PT - 6} anchor="start" size={11.5} text="x₂ 나쁘다 횟수" tip={tipProps('세로축입니다. 리뷰에 "나쁘다"가 나온 횟수 x₂이고 여기서는 0 또는 1입니다.')} />

                {/* 경계선 */}
                {seg ? (
                  <g {...tipProps(`점수 s가 0이 되는 직선입니다. 퍼셉트론의 경계로, 이 선을 사이에 두고 한쪽은 1, 반대쪽은 0으로 읽습니다.`)}>
                    <line x1={X(seg[0][0])} y1={Y(seg[0][1])} x2={X(seg[1][0])} y2={Y(seg[1][1])} stroke="var(--ifm-font-color-base)" strokeWidth={2} strokeDasharray="5 4" />
                    <line x1={X(seg[0][0])} y1={Y(seg[0][1])} x2={X(seg[1][0])} y2={Y(seg[1][1])} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                  </g>
                ) : null}

                {/* 점 */}
                {PTS.map((p) => {
                  const bad = pred(tr, p) !== p.t;
                  return (
                    <g
                      key={`${p.x}${p.y}`}
                      {...tipProps(
                        `리뷰: ${p.desc}. 정답은 ${p.t}인데 이 직선으로는 ${pred(tr, p)}로 읽습니다.${bad ? ' 틀린 점입니다.' : ' 맞습니다.'}`
                      )}
                    >
                      {bad ? <circle cx={X(p.x)} cy={Y(p.y)} r={17} fill="none" stroke="var(--vbad)" strokeWidth={2.5} /> : null}
                      <circle cx={X(p.x)} cy={Y(p.y)} r={12} fill={p.t === 1 ? 'var(--vb)' : 'var(--va)'} stroke={SURF} strokeWidth={1.5} />
                      <text x={X(p.x)} y={Y(p.y) + 4.5} textAnchor="middle" className={s.t} style={{fill: '#fff', fontWeight: 700}}>{p.t}</text>
                      <circle cx={X(p.x)} cy={Y(p.y)} r={17} fill="transparent" pointerEvents="all" />
                    </g>
                  );
                })}

                {/* 결과 */}
                <TipLabel
                  x={x0 + 74}
                  y={PT + PS + 52}
                  bold
                  text={`틀린 점 ${wrong.length}개`}
                  style={{fill: 'var(--vbad)'}}
                  tip={tipProps(`정답과 다르게 읽은 점이 ${wrong.length}개입니다: ${wrong.map((p) => `(${p.x}, ${p.y})`).join(', ')}.`)}
                />
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
