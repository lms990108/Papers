import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import TipLabel from './TipLabel';

// 한계 절의 상황 그림: 점 세 개 (0, 3), (1, 3), (2, 5)에 세 방법을 대 본다.
//  ① 입력을 보지 않고 평균(3.67)만 답하기  ② 본 입력과 답을 표로 외우기  ③ 직선 y = x + 2.67
// 좌표: viewBox 460 x 536. 패널 3개가 세로로 176px씩. 패널 안에서 왼쪽 그래프(x 40~272), 오른쪽 카드(x 288~452).

const W = 460;
const PITCH = 176;
const H = PITCH * 3 + 4;
const PL = 40;
const PR = 272;
const PT = 42;
const PB = 132;
const CARD_X = 288;
const CARD_W = 164;
const XMAX = 3.2;
const YMIN = 1.5;
const YMAX = 6;
const px = (x) => PL + (x / XMAX) * (PR - PL);
const py = (y) => PB - ((y - YMIN) / (YMAX - YMIN)) * (PB - PT);

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';

const PTS = [
  {x: 0, t: 3},
  {x: 1, t: 3},
  {x: 2, t: 5},
];
const MEAN = 11 / 3;
const LW = 1;
const LB = 8 / 3;
const f2 = (v) => v.toFixed(2);

const hit = (x1, y1, x2, y2) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />;

export default function LinearThreeWays() {
  const {tipProps, tipLayer} = useSvgTip();

  const panels = [
    {
      title: '① 평균만 답하기',
      titleTip: '입력 x를 보지 않고 정답의 평균 (3 + 3 + 5) ÷ 3 = 3.67만 답하는 방법입니다.',
      pred: (x) => MEAN,
      lineTip: 'x가 0이든 1이든 2든 답은 3.67입니다. 입력이 알려 주는 정보를 쓰지 않습니다.',
      predName: '평균 3.67',
      big: 'MSE 0.89',
      calc: '(0.44 + 0.44 + 1.78) ÷ 3',
      lines: [
        ['x가 달라도 답이 같음', 'x가 0이든 2든 답은 3.67입니다. 입력이 가진 정보를 버립니다.'],
        ['입력의 정보를 버림', '입력과 정답 사이의 관계(x가 클수록 별점이 높다)를 전혀 쓰지 않습니다.'],
      ],
    },
    {
      title: '② 표로 외우기',
      titleTip: '본 입력과 정답을 표로 적어 두고, 같은 입력이 오면 적어 둔 답을 그대로 읽는 방법입니다.',
      pred: null,
      lineTip: null,
      predName: '표',
      big: '본 점은 오차 0',
      calc: '(0 + 0 + 0) ÷ 3 = 0',
      lines: [
        ['x = 1.5, 3은 표에 없음', '표에는 x가 0, 1, 2인 점만 있습니다. x = 1.5나 3처럼 처음 보는 값에는 읽어 줄 답이 없습니다.'],
        ['처음 보는 입력엔 답 못 함', '입력이 연속인 수이면 처음 보는 값이 거의 항상 나옵니다. 표로는 대응할 수 없습니다.'],
      ],
    },
    {
      title: '③ 직선 y = x + 2.67',
      titleTip: '입력이 1 늘 때 출력이 일정하게 오른다는 가정 하나를 두고, 기울기 1과 시작점 2.67 두 값만 정한 직선입니다.',
      pred: (x) => LW * x + LB,
      lineTip: '직선 위의 값이 예측입니다. 처음 보는 입력도 이 직선 위의 높이로 답할 수 있습니다.',
      predName: '직선',
      big: 'MSE 0.22',
      calc: '(0.11 + 0.44 + 0.11) ÷ 3',
      lines: [
        ['처음 보는 x에도 답함', 'x = 1.5이면 1.5 + 2.67 = 4.17로 답합니다. 표에 없는 입력도 직선 위의 값으로 답할 수 있습니다.'],
        ['값 두 개만 정하면 됨', '기울기(1)와 시작점(2.67) 두 수만 정하면 모든 x에 답이 나옵니다.'],
      ],
    },
  ];

  return (
    <Viz
      title="점 세 개에 세 방법을 대 보기"
      caption="검은 점이 정답, 주황 점이 예측, 빨간 세로선이 오차(예측 - 정답)입니다. 오른쪽 카드의 MSE는 오차를 제곱해 평균 낸 값이고, 괄호 안이 점마다 제곱한 오차입니다. 점 세 개 (0, 3), (1, 3), (2, 5)는 본문 예와 같습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="점 세 개 (0, 3), (1, 3), (2, 5)에 세 방법을 댄 모습. 평균만 답하면 MSE 0.89이고 x가 달라도 답이 같다. 표로 외우면 본 점은 오차 0이지만 x = 1.5와 3에는 답할 수 없다. 직선 y = x + 2.67은 MSE 0.22이고 처음 보는 입력에도 답한다."
        >
          {panels.map((pn, i) => {
            const oy = i * PITCH;
            return (
              <g key={pn.title} transform={`translate(0 ${oy})`}>
                {i > 0 ? <line x1={16} y1={-8} x2={W - 16} y2={-8} stroke={LINE} strokeDasharray="4 4" /> : null}
                <TipLabel x={PL} y={14} anchor="start" text={pn.title} bold tip={tipProps(pn.titleTip)} />

                {/* 격자와 눈금 */}
                {[0, 1, 2, 3].map((x) => (
                  <g key={`gx${x}`}>
                    <line x1={px(x)} y1={PT} x2={px(x)} y2={PB} stroke="var(--vgrid)" />
                    <text x={px(x)} y={PB + 14} textAnchor="middle" className={s.ts}>{x}</text>
                  </g>
                ))}
                {[2, 3, 4, 5, 6].map((y) => (
                  <g key={`gy${y}`}>
                    <line x1={PL} y1={py(y)} x2={PR} y2={py(y)} stroke="var(--vgrid)" />
                    <text x={PL - 6} y={py(y) + 4} textAnchor="end" className={s.ts}>{y}</text>
                  </g>
                ))}
                <TipLabel x={PR} y={PB + 29} anchor="end" size={11.5} text="입력 x" tip={tipProps('입력입니다. 리뷰의 "좋다" 횟수나 요청의 출력 token 수처럼 예측에 쓰는 수입니다.')} />
                <TipLabel x={PL + 2} y={PT - 6} anchor="start" size={11.5} text="정답·예측" tip={tipProps('세로축은 정답 t(검은 점)와 모델이 낸 예측 y(주황 점)가 놓이는 값입니다.')} />

                {/* 예측 */}
                {pn.pred ? (
                  <g>
                    <line x1={px(0)} y1={py(pn.pred(0))} x2={px(XMAX)} y2={py(pn.pred(XMAX))} stroke="var(--vb)" strokeWidth={2.5} />
                    <g {...tipProps(pn.lineTip)}>
                      <line x1={px(0)} y1={py(pn.pred(0))} x2={px(XMAX)} y2={py(pn.pred(XMAX))} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                    </g>
                  </g>
                ) : null}

                {/* 점마다 오차 */}
                {PTS.map((p) => {
                  if (!pn.pred) return null;
                  const y = pn.pred(p.x);
                  const d = y - p.t;
                  const tip = `x = ${p.x}: 예측 ${f2(y)}, 정답 ${p.t}이라 오차는 ${f2(d)}이고 제곱하면 ${f2(d * d)}입니다.`;
                  return (
                    <g key={`e${p.x}`}>
                      {Math.abs(d) > 1e-9 ? (
                        <g {...tipProps(tip)}>
                          <line x1={px(p.x)} y1={py(p.t)} x2={px(p.x)} y2={py(y)} stroke="var(--vbad)" strokeWidth={2.5} />
                          {hit(px(p.x), py(p.t), px(p.x), py(y))}
                        </g>
                      ) : null}
                      <circle cx={px(p.x)} cy={py(y)} r={4} fill="var(--vb)" stroke={SURF} strokeWidth={1} />
                    </g>
                  );
                })}

                {/* 정답 점 */}
                {PTS.map((p) => (
                  <g key={`t${p.x}`} {...tipProps(`정답 점입니다. 입력 x = ${p.x}일 때 정답은 ${p.t}입니다.`)}>
                    <circle cx={px(p.x)} cy={py(p.t)} r={5.5} fill={BASE} />
                    <circle cx={px(p.x)} cy={py(p.t)} r={11} fill="transparent" pointerEvents="all" />
                  </g>
                ))}

                {/* ② 표: 처음 보는 입력 */}
                {i === 1
                  ? [1.5, 3].map((x) => (
                      <g key={`q${x}`} {...tipProps(`x = ${x}는 표에 없는 입력입니다. 외워 둔 답이 없어서 답할 수 없습니다.`)}>
                        <line x1={px(x)} y1={PT} x2={px(x)} y2={PB} stroke={MUTED} strokeDasharray="3 3" />
                        <circle cx={px(x)} cy={py(4.3)} r={11} fill={SURF} stroke={MUTED} strokeWidth={1.5} />
                        <text x={px(x)} y={py(4.3) + 5} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>?</text>
                      </g>
                    ))
                  : null}

                {/* ③ 직선: 처음 보는 입력 x = 1.5 */}
                {i === 2 ? (
                  <g {...tipProps(`처음 보는 입력 x = 1.5입니다. 직선 위의 값 1.5 + 2.67 = ${f2(1.5 * LW + LB)}로 답합니다.`)}>
                    <line x1={px(1.5)} y1={PB} x2={px(1.5)} y2={py(1.5 * LW + LB)} stroke={MUTED} strokeDasharray="3 3" />
                    <circle cx={px(1.5)} cy={py(1.5 * LW + LB)} r={5.5} fill={SURF} stroke="var(--vb)" strokeWidth={2.5} />
                    <circle cx={px(1.5)} cy={py(1.5 * LW + LB)} r={11} fill="transparent" pointerEvents="all" />
                    <text x={px(1.5) - 10} y={py(1.5 * LW + LB) - 8} textAnchor="end" className={s.ts} style={{paintOrder: 'stroke', stroke: SURF, strokeWidth: 3, fontWeight: 700}}>
                      x = 1.5 → 4.17
                    </text>
                  </g>
                ) : null}

                {/* 오른쪽 카드 */}
                <rect x={CARD_X} y={PT} width={CARD_W} height={PB - PT} rx={8} fill="none" stroke={LINE} />
                <TipLabel
                  x={CARD_X + 10}
                  y={PT + 22}
                  anchor="start"
                  text={pn.big}
                  bold
                  tip={tipProps(
                    i === 1
                      ? '표에 있는 점 세 개는 외운 답을 그대로 읽으니 오차가 0입니다. 하지만 표에 없는 입력에는 답이 없어서 이 값만으로는 비교할 수 없습니다.'
                      : 'MSE는 오차를 제곱해 평균 낸 값으로, 클수록 많이 틀렸다는 뜻입니다. 같은 점 세 개에 대한 값이라 방법끼리 비교할 수 있습니다.'
                  )}
                />
                <TipLabel
                  x={CARD_X + 10}
                  y={PT + 42}
                  anchor="start"
                  size={11.5}
                  text={pn.calc}
                  tip={tipProps(i === 1 ? '점마다 오차가 0이라 제곱도 0입니다.' : '괄호 안은 점 세 개의 제곱 오차이고, 합을 점의 수 3으로 나눈 평균이 MSE입니다.')}
                />
                {pn.lines.map((ln, j) => (
                  <TipLabel key={ln[0]} x={CARD_X + 10} y={PT + 66 + j * 20} anchor="start" size={11.5} text={ln[0]} tip={tipProps(ln[1])} />
                ))}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
