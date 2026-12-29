import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 본문의 작은 예와 같은 값: 흑백 4×4 이미지, 패치 한 변 P = 2
const IMG = [
  [1, 2, 5, 6],
  [3, 4, 7, 8],
  [9, 0, 3, 4],
  [1, 2, 5, 6],
];
const P = 2;
const COLORS = ['var(--va)', 'var(--vb)', 'var(--vc)', 'var(--vok)'];
const MARK = ['①', '②', '③', '④'];
const CELL = 40;
const GX = 16;
const GY = 34;
const W = 440;
const H = 206;
const RX = 204; // 펼친 값 열
const TX = 338; // token 열

const STEPS = [
  '흑백 4×4 이미지입니다. 칸(픽셀)마다 값이 하나 있습니다.',
  '패치 한 변 P = 2로 자릅니다. 패치 하나가 가로 2칸, 세로 2칸이어서 한 줄에 4 ÷ 2 = 2개, 패치는 모두 4개입니다.',
  '패치마다 안의 값을 왼쪽에서 오른쪽, 위에서 아래 순서로 한 줄로 펼칩니다. 이 줄이 선형 투영의 입력입니다.',
  '같은 행렬 E(윗줄 평균, 아랫줄 평균)를 곱하면 패치마다 길이 2인 token 벡터가 하나씩 나옵니다. 이 4개가 트랜스포머에 들어가는 token입니다.',
];

// hover 설명
const TIP_IMG = '가로 4칸, 세로 4칸인 흑백 이미지입니다. 칸 하나가 픽셀이고 안의 숫자는 밝기입니다. 모두 16칸입니다.';
const TIP_P = '패치 한 변 P는 패치 하나의 가로(= 세로)에 든 칸 수입니다. P = 2이면 패치 하나가 2 × 2 = 4칸이고, 4 ÷ 2 = 2이므로 한 줄에 패치가 2개씩 놓입니다.';
const TIP_FLAT = '패치마다 안의 값을 왼쪽에서 오른쪽, 위에서 아래 순서로 한 줄로 늘어놓은 것입니다. 예를 들어 ①은 윗줄 1, 2와 아랫줄 3, 4라서 [1, 2, 3, 4]입니다.';
const TIP_TOK = '펼친 값에 행렬 E를 곱해 얻은 token 벡터입니다. E는 윗줄 평균과 아랫줄 평균을 내는 행렬이라, ①은 (1+2)/2 = 1.5와 (3+4)/2 = 3.5로 [1.5, 3.5]가 됩니다.';

const patchOf = (r, c) => Math.floor(r / P) * 2 + Math.floor(c / P);
const flat = (p) => {
  const pr = Math.floor(p / 2) * P;
  const pc = (p % 2) * P;
  return [IMG[pr][pc], IMG[pr][pc + 1], IMG[pr + 1][pc], IMG[pr + 1][pc + 1]];
};
const tok = (p) => {
  const [a, b, c, d] = flat(p);
  return [(a + b) / 2, (c + d) / 2];
};

export default function PatchSlice() {
  const [st, setSt] = useState(0);
  const cut = st >= 1;
  const rowY = (p) => GY + 8 + p * 40;
  const {tipProps, tipLayer} = useSvgTip();
  const tipPatch = (p) => {
    const f = flat(p);
    return `패치 ${MARK[p]}: 이미지의 ${p < 2 ? '위' : '아래'} 두 줄, ${p % 2 === 0 ? '왼쪽' : '오른쪽'} 두 칸입니다. 값은 윗줄 ${f[0]}, ${f[1]}과 아랫줄 ${f[2]}, ${f[3]}입니다.`;
  };
  const tipRow = (p) => {
    const f = flat(p);
    return `패치 ${MARK[p]}를 펼친 값 [${f.join(', ')}]입니다.`;
  };
  const tipTokRow = (p) => {
    const f = flat(p);
    const t = tok(p);
    return `[${f.join(', ')}]에 E를 곱한 token입니다. 윗줄 평균 (${f[0]}+${f[1]})/2 = ${fmt(t[0], 1)}, 아랫줄 평균 (${f[2]}+${f[3]})/2 = ${fmt(t[1], 1)}.`;
  };

  return (
    <Viz
      title="4×4 이미지를 패치로 자르고 token으로 만들기"
      caption="패치 한 변(P)은 패치 하나의 가로(= 세로)에 든 칸 수입니다. 색은 같은 패치를 뜻합니다. 행렬 E는 계산이 보이게 고른 값이고, 실제로는 학습으로 정해집니다."
    >
      <Controls>
        <Btn onClick={() => setSt(Math.max(0, st - 1))}>Prev</Btn>
        <Btn onClick={() => setSt(Math.min(STEPS.length - 1, st + 1))}>Next</Btn>
        <span className={s.ts}>{st + 1} / {STEPS.length}단계</span>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="4×4 이미지를 2×2 패치 네 개로 자르고 펼쳐 token으로 바꾸는 과정">
        <g {...tipProps(TIP_IMG)}>
          <text x={GX} y={16} className={s.ts}>이미지 (4×4)</text>
          <TipMark x={GX} y={16} text="이미지 (4×4)" size={11.5} anchor="start" />
        </g>
        {IMG.map((row, r) =>
          row.map((v, c) => {
            const p = patchOf(r, c);
            return (
              <g key={`${r}-${c}`}>
                <rect
                  x={GX + c * CELL}
                  y={GY + r * CELL}
                  width={CELL}
                  height={CELL}
                  fill={cut ? COLORS[p] : 'none'}
                  fillOpacity={cut ? 0.2 : 0}
                  stroke="var(--ifm-color-emphasis-400)"
                  strokeWidth={1}
                />
                <text
                  x={GX + c * CELL + CELL / 2}
                  y={GY + r * CELL + CELL / 2 + 5}
                  textAnchor="middle"
                  className={s.t}
                  style={{fontWeight: 600}}
                >
                  {v}
                </text>
              </g>
            );
          })
        )}
        {cut
          ? [0, 1, 2, 3].map((p) => {
              const x = GX + (p % 2) * P * CELL;
              const y = GY + Math.floor(p / 2) * P * CELL;
              return (
                <g key={p} {...tipProps(tipPatch(p))}>
                  <rect x={x} y={y} width={P * CELL} height={P * CELL} fill="none" stroke={COLORS[p]} strokeWidth={3} pointerEvents="all" />
                  <text x={x + 6} y={y + 15} style={{fill: COLORS[p], fontSize: 14, fontWeight: 700}}>{MARK[p]}</text>
                </g>
              );
            })
          : null}
        {cut ? (
          <g {...tipProps(TIP_P)}>
            <line x1={GX} y1={GY - 6} x2={GX + P * CELL} y2={GY - 6} stroke="var(--ifm-font-color-base)" strokeWidth={1.5} />
            <line x1={GX} y1={GY - 10} x2={GX} y2={GY - 2} stroke="var(--ifm-font-color-base)" strokeWidth={1.5} />
            <line x1={GX + P * CELL} y1={GY - 10} x2={GX + P * CELL} y2={GY - 2} stroke="var(--ifm-font-color-base)" strokeWidth={1.5} />
            <rect x={GX} y={GY - 16} width={P * CELL + 8 + 90} height={16} fill="none" pointerEvents="all" />
            <text x={GX + P * CELL + 8} y={GY - 3} className={s.ts}>패치 한 변 P = {P}</text>
            <TipMark x={GX + P * CELL + 8} y={GY - 3} text={`패치 한 변 P = ${P}`} size={11.5} anchor="start" />
          </g>
        ) : null}

        {st >= 2 ? (
          <g>
            <g {...tipProps(TIP_FLAT)}>
              <text x={RX} y={16} className={s.ts}>펼친 값 (4개)</text>
              <TipMark x={RX} y={16} text="펼친 값 (4개)" size={11.5} anchor="start" />
            </g>
            {[0, 1, 2, 3].map((p) => (
              <g key={p} {...tipProps(tipRow(p))}>
                <rect x={RX} y={rowY(p) + 4} width={110} height={24} fill="none" pointerEvents="all" />
                <text x={RX} y={rowY(p) + 20} style={{fill: COLORS[p], fontSize: 14, fontWeight: 700}}>{MARK[p]}</text>
                <text x={RX + 22} y={rowY(p) + 20} className={s.t} style={{fontWeight: 600}}>[{flat(p).join(', ')}]</text>
              </g>
            ))}
          </g>
        ) : null}

        {st >= 3 ? (
          <g>
            <g {...tipProps(TIP_TOK)}>
              <text x={TX - 18} y={16} className={s.ts}>× E → token</text>
              <TipMark x={TX - 18} y={16} text="× E → token" size={11.5} anchor="start" />
            </g>
            {[0, 1, 2, 3].map((p) => (
              <g key={p} {...tipProps(tipTokRow(p))}>
                <rect x={TX - 18} y={rowY(p) + 4} width={90} height={24} fill="none" pointerEvents="all" />
                <text x={TX - 18} y={rowY(p) + 20} className={s.ts}>→</text>
                <text x={TX} y={rowY(p) + 20} className={s.t} style={{fontWeight: 700, fill: COLORS[p]}}>
                  [{tok(p).map((v) => fmt(v, 1)).join(', ')}]
                </text>
              </g>
            ))}
          </g>
        ) : null}
      </svg>
      {tipLayer}
      </div>
      <Note>{STEPS[st]}</Note>
    </Viz>
  );
}
