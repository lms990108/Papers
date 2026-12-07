import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import TipLabel from './TipLabel';
import {softmax} from './mlCore';

// 한계 절의 상황 그림: 점수 (2, 1, 0)과 (2, 1.9, 0)에서 "가장 높은 칸만 고르면" 두 경우가 똑같은 답이 되고,
// 소프트맥스는 둘째 칸이 따라붙는 차이를 비율로 남긴다.
// 좌표: viewBox 460 x 452. 열 두 개(x 8~222, 238~452), 행 세 개(점수, 1등만, 소프트맥스)가 140px 간격.

const W = 460;
const H = 452;
const COL_W = 214;
const COL_X = [8, 238];
const BAR_W = 36;
const BAR_GAP = 22;
const BARS_W = BAR_W * 3 + BAR_GAP * 2; // 152
const ROW_Y = [46, 186, 326]; // 행 제목 baseline
const BASE_OFF = 104; // 행 제목 baseline에서 막대 바닥까지
const BAR_MAX = 64;

const CASES = [
  {name: '(2, 1, 0)', sc: [2, 1, 0]},
  {name: '(2, 1.9, 0)', sc: [2, 1.9, 0]},
];
CASES.forEach((c) => {
  c.p = softmax(c.sc);
  c.top = c.sc.indexOf(Math.max(...c.sc));
});
const NAMES = ['칸 1', '칸 2', '칸 3'];
const f3 = (v) => v.toFixed(3);
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';

export default function SoftmaxArgmaxLimit() {
  const {tipProps, tipLayer} = useSvgTip();

  // 한 열 안의 막대 세 개. values는 0~1로 정규화한 높이.
  const bars = (ci, row, heights, labels, fill, tipOf) => {
    const x0 = COL_X[ci] + (COL_W - BARS_W) / 2;
    const base = ROW_Y[row] + BASE_OFF;
    return heights.map((h, i) => {
      const bx = x0 + i * (BAR_W + BAR_GAP);
      const bh = Math.max(h * BAR_MAX, 1.5);
      return (
        <g key={`b${ci}-${row}-${i}`}>
          <g {...tipProps(tipOf(i))}>
            <rect x={bx} y={base - bh} width={BAR_W} height={bh} rx={3} fill={fill(i)} />
            <rect x={bx} y={base - BAR_MAX} width={BAR_W} height={BAR_MAX} fill="transparent" pointerEvents="all" />
          </g>
          <TipLabel x={bx + BAR_W / 2} y={base - bh - 5} size={11.5} bold={fill(i) !== 'var(--ifm-color-emphasis-400)'} text={labels[i]} tip={tipProps(tipOf(i))} />
          <TipLabel x={bx + BAR_W / 2} y={base + 15} size={11.5} text={NAMES[i]} tip={tipProps(`${NAMES[i]}입니다. 모델이 후보마다 낸 점수가 한 칸에 하나씩 들어갑니다. LLM이면 칸 하나가 token 후보 하나입니다.`)} />
        </g>
      );
    });
  };

  const sc = (c, i) => c.sc[i];

  return (
    <Viz
      title="점수가 조금 달라도 가장 높은 칸만 고르면 같은 답"
      caption="점수가 (2, 1, 0)인 경우와 (2, 1.9, 0)인 경우입니다. 둘 다 칸 1이 1등이라 ‘가장 높은 칸만 고르기’는 같은 답을 내지만, 둘째 칸이 거의 따라붙은 정도는 비율에서만 드러납니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="점수 (2, 1, 0)과 (2, 1.9, 0)에서 가장 높은 칸만 고르면 둘 다 칸 1이 답이다. 소프트맥스 비율은 (0.665, 0.245, 0.090)과 (0.490, 0.444, 0.066)으로 둘째 칸이 따라붙은 정도가 드러난다."
        >
          {/* 열 제목 */}
          {CASES.map((c, ci) => (
            <TipLabel
              key={`h${ci}`}
              x={COL_X[ci] + COL_W / 2}
              y={14}
              bold
              text={`점수 ${c.name}`}
              tip={tipProps(
                ci === 0
                  ? '칸 세 개의 점수가 2, 1, 0입니다. 칸 1이 1등이고 칸 2와 점수 차이가 1입니다.'
                  : '칸 세 개의 점수가 2, 1.9, 0입니다. 칸 1이 1등이지만 칸 2가 0.1 차이로 거의 동률입니다.'
              )}
            />
          ))}
          {ROW_Y.map((y) => (
            <line key={`dv${y}`} x1={W / 2} y1={y + 20} x2={W / 2} y2={y + BASE_OFF + 22} stroke={LINE} strokeDasharray="4 4" />
          ))}

          {/* 행 제목 */}
          <TipLabel x={W / 2} y={ROW_Y[0] + 12} bold text="① 모델이 낸 점수" tip={tipProps('모델이 칸마다 내는 값입니다. 음수일 수도 있고 어떤 크기든 될 수 있어서 그대로는 비율로 읽을 수 없습니다.')} />
          <TipLabel x={W / 2} y={ROW_Y[1] + 12} bold text="② 가장 높은 칸만 고르면" tip={tipProps('점수가 가장 높은 칸 하나만 답으로 삼는 방법입니다. 선택한 칸은 1, 나머지는 0이 됩니다.')} />
          <TipLabel x={W / 2} y={ROW_Y[2] + 12} bold text="③ 소프트맥스를 거치면" tip={tipProps('점수를 합이 1인 비율로 바꿉니다. 점수의 순서와 차이가 비율에 그대로 남습니다.')} />

          {/* ① 점수 */}
          {CASES.map((c, ci) =>
            bars(
              ci,
              0,
              c.sc.map((v) => v / 2),
              c.sc.map((v) => String(v)),
              (i) => (i === c.top ? 'var(--ifm-color-emphasis-600)' : 'var(--ifm-color-emphasis-400)'),
              (i) => `${NAMES[i]}의 점수는 ${sc(c, i)}입니다.${i === 0 ? '' : ` 1등인 칸 1과의 차이는 ${(2 - sc(c, i)).toFixed(1).replace('.0', '')}입니다.`}`
            )
          )}

          {/* ② 1등만 고르기: 두 열이 똑같다 */}
          {CASES.map((c, ci) =>
            bars(
              ci,
              1,
              c.sc.map((v, i) => (i === c.top ? 1 : 0)),
              c.sc.map((v, i) => (i === c.top ? '1' : '0')),
              (i) => (i === c.top ? 'var(--vc)' : 'var(--ifm-color-emphasis-400)'),
              (i) => (i === c.top ? `${NAMES[i]}이 1등이라 이 칸만 1을 받습니다. 점수가 (2, 1, 0)이든 (2, 1.9, 0)이든 같은 결과입니다.` : `${NAMES[i]}은 1등이 아니라 0입니다. 둘째 칸이 1.9로 거의 따라붙어도 0이 됩니다.`)
            )
          )}
          <g {...tipProps('두 경우의 답이 똑같습니다. 둘째 칸이 1점 뒤인지 0.1점 뒤인지는 이 방법에서 사라집니다. 같은 입력에는 매번 같은 답만 나와 후보를 골고루 시도할 수도 없습니다.')}>
            <rect x={W / 2 - 14} y={ROW_Y[1] + 40} width={28} height={36} rx={6} fill={SURF} stroke="var(--vok)" strokeWidth={1.5} />
            <text x={W / 2} y={ROW_Y[1] + 66} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 22, fill: 'var(--vok)'}}>=</text>
          </g>

          {/* ③ 소프트맥스 */}
          {CASES.map((c, ci) =>
            bars(
              ci,
              2,
              c.p,
              c.p.map(f3),
              () => 'var(--vb)',
              (i) => `${NAMES[i]}의 비율은 ${f3(c.p[i])}입니다.${i === 1 ? (ci === 1 ? ' 점수가 1.9로 따라붙어서 칸 1의 0.490에 가까워졌습니다.' : ' 점수가 1이라 칸 1보다 한참 낮습니다.') : ''} 세 칸의 합은 1입니다.`
            )
          )}
          <g {...tipProps('두 경우의 비율이 다릅니다. 칸 1은 0.665에서 0.490으로 내려가고 칸 2는 0.245에서 0.444로 올라옵니다. 점수 차이가 비율로 남아서 비율대로 뽑거나 학습에 쓸 수 있습니다.')}>
            <rect x={W / 2 - 14} y={ROW_Y[2] + 40} width={28} height={36} rx={6} fill={SURF} stroke="var(--vbad)" strokeWidth={1.5} />
            <text x={W / 2} y={ROW_Y[2] + 66} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 22, fill: 'var(--vbad)'}}>≠</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
