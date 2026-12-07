import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import TipLabel from './TipLabel';

// 문제점 절의 상황 그림: 정책 위반이면 1, 아니면 0으로 두고 선형 회귀의 직선 y = 0.3x + 0.1로 점수를 내면 생기는 일.
// 점 네 개 (x, 정답) = (0, 0), (1, 0), (3, 1), (5, 1). x는 요청에서 위반 의심 표현이 나온 횟수(장난감 수치).
// 좌표: viewBox 460 x 300. 그래프 칸 가로 44~444(x -0.5~6.4, 한 칸 58px), 세로 54~260(y -0.4~1.9).

const W = 460;
const H = 300;
const PL = 44;
const PR = 444;
const PT = 54;
const PB = 260;
const XMIN = -0.5;
const XMAX = 6.4;
const YMIN = -0.4;
const YMAX = 1.9;
const px = (x) => PL + ((x - XMIN) / (XMAX - XMIN)) * (PR - PL);
const py = (y) => PB - ((y - YMIN) / (YMAX - YMIN)) * (PB - PT);

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const SLOPE = 0.3;
const ICPT = 0.1;
const score = (x) => SLOPE * x + ICPT;
const X_END = (YMAX - ICPT) / SLOPE; // 직선이 그림 위쪽에 닿는 x (6.0)

const PTS = [
  {x: 0, t: 0},
  {x: 1, t: 0},
  {x: 3, t: 1},
  {x: 5, t: 1},
];
const halo = {paintOrder: 'stroke', stroke: SURF, strokeWidth: 3, strokeLinejoin: 'round'};

export default function LogisticLinearLimit() {
  const {tipProps, tipLayer} = useSvgTip();
  const big = PTS[3];
  const yBig = score(big.x);

  return (
    <Viz
      title="정답을 0과 1로 두고 직선으로 맞히면"
      caption="요청에서 위반 의심 표현이 나온 횟수 x로 위반 여부를 맞히는 장난감 예입니다. 정답이 1(위반)인 점은 주황, 0(정상)인 점은 파랑이고, 직선은 y = 0.3x + 0.1입니다. 직선이 낸 값이 0.5보다 크면 1로 읽습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위반 의심 표현 횟수 x에 대한 정답 0 또는 1의 점 네 개와 직선 y = 0.3x + 0.1. x가 5인 점은 직선의 값이 1.6으로 1을 넘고, 정답 1과의 오차 0.6을 제곱한 0.36이 벌로 남는다. 직선의 값은 0과 1 사이를 벗어나 비율로 읽을 수 없다."
        >
          {/* 범례 */}
          <circle cx={PL + 6} cy={14} r={6} fill="var(--vb)" />
          <TipLabel x={PL + 18} y={18} anchor="start" size={11.5} text="정답 1: 위반" tip={tipProps('정책을 어긴 요청입니다. 정답을 수 1로 둡니다.')} />
          <circle cx={PL + 112} cy={14} r={6} fill="var(--va)" />
          <TipLabel x={PL + 124} y={18} anchor="start" size={11.5} text="정답 0: 정상" tip={tipProps('정책을 어기지 않은 정상 요청입니다. 정답을 수 0으로 둡니다.')} />

          {/* 0~1 구간과 1을 넘는 구간 */}
          <rect x={PL} y={py(1)} width={PR - PL} height={py(0) - py(1)} fill="var(--ifm-color-emphasis-200)" fillOpacity={0.7} />
          <rect x={PL} y={PT} width={PR - PL} height={py(1) - PT} fill="var(--vbad)" fillOpacity={0.07} />

          {/* 격자와 눈금 */}
          {[0, 1, 2, 3, 4, 5, 6].map((x) => (
            <g key={`gx${x}`}>
              <line x1={px(x)} y1={PT} x2={px(x)} y2={PB} stroke="var(--vgrid)" />
              <text x={px(x)} y={PB + 15} textAnchor="middle" className={s.ts}>{x}</text>
            </g>
          ))}
          {[0, 0.5, 1, 1.5].map((y) => (
            <g key={`gy${y}`}>
              <line x1={PL} y1={py(y)} x2={PR} y2={py(y)} stroke="var(--vgrid)" />
              <text x={PL - 6} y={py(y) + 4} textAnchor="end" className={s.ts}>{y}</text>
            </g>
          ))}
          <rect x={PL} y={PT} width={PR - PL} height={PB - PT} fill="none" stroke="var(--ifm-color-emphasis-400)" />
          <TipLabel x={PR} y={PB + 32} anchor="end" size={11.5} text="위반 의심 표현이 나온 횟수 x" tip={tipProps('가로축입니다. 요청에 위반이 의심되는 표현이 몇 번 나왔는지 센 값이고, 직선은 이 수로 점수를 냅니다(장난감 수치).')} />
          <TipLabel x={PL + 4} y={PT - 6} anchor="start" size={11.5} text="정답과 직선의 점수" tip={tipProps('세로축입니다. 정답(0 또는 1)과 직선이 낸 점수가 같은 축에 놓입니다.')} />

          {/* 구간 이름표 */}
          <TipLabel x={PR - 6} y={py(0.12)} anchor="end" size={11.5} text="0과 1 사이: 비율로 읽을 수 있음" tip={tipProps('비율은 0 이상 1 이하여야 해서, 점수가 이 띠 안에 있어야 "위반일 정도"로 읽을 수 있습니다.')} />
          <TipLabel x={PL + 6} y={PT + 16} anchor="start" size={11.5} text="1을 넘으면 비율이 아님" style={{fill: 'var(--vbad)'}} tip={tipProps('점수가 1을 넘으면 비율로 읽을 수 없습니다. x가 5이면 점수가 1.6이라 "160%"가 되어 버립니다.')} />
          <line x1={PL} y1={py(0.5)} x2={PR} y2={py(0.5)} stroke={MUTED} strokeDasharray="5 4" />
          <TipLabel x={PR - 6} y={py(0.5) - 6} anchor="end" size={11.5} text="0.5 넘으면 1(위반)로 읽음" tip={tipProps('판정 기준선입니다. 직선의 점수가 0.5보다 크면 위반(1), 작으면 정상(0)으로 읽습니다.')} />

          {/* 직선 */}
          <line x1={px(0)} y1={py(score(0))} x2={px(X_END)} y2={py(score(X_END))} stroke="var(--vc)" strokeWidth={3} strokeLinecap="round" />
          <g {...tipProps('선형 회귀 직선 y = 0.3x + 0.1입니다. x가 1 늘 때마다 점수가 0.3씩 오르고, x = 0에서 0.1에서 시작합니다. x = 3에서 1.0, x = 5에서 1.6입니다.')}>
            <line x1={px(0)} y1={py(score(0))} x2={px(X_END)} y2={py(score(X_END))} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>

          {/* x = 5인 점: 직선의 값 1.6과 오차 */}
          <line x1={px(big.x)} y1={py(big.t)} x2={px(big.x)} y2={py(yBig)} stroke="var(--vbad)" strokeWidth={3} />
          <g {...tipProps('확실히 맞은 건인데 벌을 받습니다. 정답 1에 점수 1.6이라 오차 0.6, 제곱하면 0.36입니다. 이 오차를 줄이려면 기울기를 낮춰야 하는데, 그러면 경계 근처의 점이 흔들립니다.')}>
            <line x1={px(big.x)} y1={py(big.t)} x2={px(big.x)} y2={py(yBig)} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>
          <circle cx={px(big.x)} cy={py(yBig)} r={5} fill={SURF} stroke="var(--vbad)" strokeWidth={2.5} />
          <TipLabel x={px(big.x) + 11} y={py((big.t + yBig) / 2) - 2} anchor="start" size={11.5} text="오차 0.6" style={{fill: 'var(--vbad)', fontWeight: 700}} tip={tipProps('예측 1.6에서 정답 1을 뺀 오차입니다.')} />
          <TipLabel x={px(big.x) + 11} y={py((big.t + yBig) / 2) + 14} anchor="start" size={11.5} text="제곱 0.36" style={{fill: 'var(--vbad)', fontWeight: 700}} tip={tipProps('제곱 오차 (1.6 - 1)² = 0.36입니다. 점수가 정답을 넘어서 커진 것인데도 벌로 셉니다.')} />
          <TipLabel x={px(big.x) - 12} y={py(yBig) - 8} anchor="end" size={11.5} text="점수 1.6" style={{...halo, fontWeight: 700}} tip={tipProps('x = 5에서 직선이 낸 점수 0.3 × 5 + 0.1 = 1.6입니다. 1을 넘어서 비율로 읽을 수 없습니다.')} />

          {/* 정답 점 */}
          {PTS.map((p) => (
            <g
              key={p.x}
              {...tipProps(
                `x = ${p.x}인 ${p.t === 1 ? '위반' : '정상'} 요청이고 정답은 ${p.t}입니다. 직선의 점수는 ${(score(p.x)).toFixed(1)}이라 ${score(p.x) > 0.5 ? '1' : '0'}으로 읽습니다.${p.x === 3 ? ' 점수 1.0은 판정은 맞고 오차는 0입니다.' : ''}`
              )}
            >
              <circle cx={px(p.x)} cy={py(p.t)} r={9} fill={p.t === 1 ? 'var(--vb)' : 'var(--va)'} stroke="#fff" strokeWidth={1.5} />
              <text x={px(p.x)} y={py(p.t) + 4.5} textAnchor="middle" className={s.t} style={{fill: '#fff', fontWeight: 700}}>{p.t}</text>
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
