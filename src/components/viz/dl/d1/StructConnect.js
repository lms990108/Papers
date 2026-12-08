import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// structure.md '배경': 같은 입력과 출력인데 연결 방식에 따라 가중치(선 위의 수)가 몇 개 필요한지가 달라진다는 점을 보여 주는 정적 그림.
// 본문의 28x28 이미지와 5x5 창을 1차원으로 줄인 예다: 입력 6칸, 창 3칸, 출력 4칸(창이 놓이는 자리 6 - 3 + 1 = 4곳).
// 세 가지: 전부 보기(선 24줄), 창만 보되 따로(선 12줄, 출력마다 가중치 묶음이 다름), 창만 보고 공유(선 12줄이지만 가중치는 3개).
// 색: 따로일 때는 출력 칸마다 색이 다르고(가중치 묶음이 다름), 공유일 때는 창 안의 위치(왼쪽·가운데·오른쪽)마다 색이 같다.
// 좌표: viewBox 460 x 390. 패널 높이 PH, 입력 상자 y0+28, 출력 상자 y0+90.

const W = 460;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-500)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NIN = 6;
const WIN = 3;
const NOUT = NIN - WIN + 1; // 4
const PER_OUT = ['var(--va)', 'var(--vb)', 'var(--vc)', 'var(--vok)']; // 출력 칸마다
const PER_POS = ['var(--va)', 'var(--vb)', 'var(--vc)']; // 창 안 위치마다
const POS_NAME = ['왼쪽', '가운데', '오른쪽'];

const CELL_W = 34;
const CELL_H = 26;
const CX = (i) => 54 + i * 70; // 입력 i번(0부터)의 가운데 x
const OUT_CX = (k) => CX(k + 1); // 출력 k번은 창의 가운데 입력 바로 아래
const PH = 130;
const IN_DY = 28;
const OUT_DY = 90;
const H = PH * 3;

const sub = (n) => String(n).replace(/[0-9]/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);

const PANELS = [
  {
    key: 'full',
    title: '전부 보기',
    count: '가중치 24개',
    titleTip: '출력 칸마다 입력 6칸을 모두 봅니다. 선이 6 × 4 = 24줄이고 선마다 가중치가 따로 있습니다. 완전 연결이라고 부릅니다.',
    countTip: '선 한 줄에 가중치가 하나입니다. 입력 6칸 × 출력 4칸 = 24개입니다. 본문의 784 × 576에 해당합니다.',
  },
  {
    key: 'own',
    title: '창만 보되 따로',
    count: '가중치 12개',
    titleTip: '출력 칸마다 이웃한 입력 3칸(창)만 봅니다. 선이 3 × 4 = 12줄이고 가중치도 12개입니다. 출력 칸마다 색이 다른 것은 가중치 묶음이 서로 다르다는 뜻입니다.',
    countTip: '출력 칸마다 가중치 3개를 따로 갖습니다. 3 × 4 = 12개입니다. 본문의 576 × 25에 해당합니다.',
  },
  {
    key: 'share',
    title: '창만 보고 공유',
    count: '가중치 3개',
    titleTip: '창 안의 가중치 3개 한 묶음을 모든 자리에서 돌려 씁니다. 같은 색 선은 같은 가중치입니다. 선은 12줄이지만 가중치는 3개뿐입니다.',
    countTip: '가중치 묶음이 하나라서 3개입니다. 창이 어느 자리에 놓이든 같은 값을 씁니다. 본문의 25에 해당합니다.',
  },
];

// 패널 안 선 목록: {i: 입력 번호, k: 출력 번호}
const linksFor = (key) => {
  const out = [];
  for (let k = 0; k < NOUT; k += 1) {
    if (key === 'full') for (let i = 0; i < NIN; i += 1) out.push({i, k});
    else for (let i = k; i < k + WIN; i += 1) out.push({i, k});
  }
  return out;
};

export default function StructConnect() {
  const {tipProps, tipLayer} = useSvgTip();

  const lineColor = (key, i, k) => (key === 'own' ? PER_OUT[k] : key === 'share' ? PER_POS[i - k] : MUTED);
  const lineTip = (key, i, k) => {
    if (key === 'full') return `입력 x${sub(i + 1)}에서 출력 o${sub(k + 1)}로 가는 선입니다. 선마다 가중치가 따로 있어서 모두 서로 다른 값을 배웁니다.`;
    if (key === 'own') return `입력 x${sub(i + 1)}에서 출력 o${sub(k + 1)}로 가는 선입니다. o${sub(k + 1)}의 창에 속한 선이고, 이 색의 가중치 3개는 o${sub(k + 1)}만 씁니다.`;
    return `입력 x${sub(i + 1)}에서 출력 o${sub(k + 1)}로 가는 선입니다. 창의 ${POS_NAME[i - k]} 가중치이고, 같은 색 선 4줄이 이 값 하나를 돌려 씁니다.`;
  };
  const outTip = (key, k) => {
    if (key === 'full') return `출력 칸 o${sub(k + 1)}입니다. 입력 6칸을 모두 보고 값을 냅니다.`;
    if (key === 'own') return `출력 칸 o${sub(k + 1)}입니다. 입력 x${sub(k + 1)}에서 x${sub(k + 3)}까지 3칸만 보고, 자기만의 가중치 3개를 씁니다.`;
    return `출력 칸 o${sub(k + 1)}입니다. 입력 x${sub(k + 1)}에서 x${sub(k + 3)}까지 3칸만 보고, 다른 출력 칸과 같은 가중치 3개를 씁니다.`;
  };

  return (
    <Viz
      title="같은 입력과 출력, 연결 방식에 따라 달라지는 가중치 수"
      caption="28×28 이미지에 5×5 창을 씌우는 일을 한 줄짜리로 줄인 그림입니다. 입력 6칸에 창 3칸을 한 칸씩 옮기면 놓이는 자리가 4곳이라 출력이 4칸이고, 세 방식 모두 입력 6칸과 출력 4칸은 같습니다. 바이어스(입력과 상관없이 더하는 상수)는 뺀 수입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="입력 6칸과 출력 4칸을 잇는 세 가지 방식. 전부 보기는 선이 24줄이고 가중치도 24개다. 창만 보되 따로는 출력 칸마다 이웃한 입력 3칸만 보아 선이 12줄이고 가중치도 12개다. 창만 보고 공유는 선은 12줄이지만 같은 위치의 선이 같은 가중치를 써서 가중치가 3개다."
        >
          {PANELS.map((pn, pi) => {
            const y0 = pi * PH;
            const yIn = y0 + IN_DY;
            const yOut = y0 + OUT_DY;
            const links = linksFor(pn.key);
            return (
              <g key={pn.key}>
                {pi > 0 ? <line x1={6} y1={y0 - 4} x2={W - 6} y2={y0 - 4} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" /> : null}

                <g {...tipProps(pn.titleTip)}>
                  <text x={6} y={y0 + 18} className={s.t} style={{fontWeight: 700}}>
                    {pn.title}
                  </text>
                  <TipMark x={6} y={y0 + 18} text={pn.title} bold anchor="start" dy={3} />
                </g>
                <g {...tipProps(pn.countTip)}>
                  <text x={W - 6} y={y0 + 18} textAnchor="end" className={s.t} style={{fontWeight: 700, fill: 'var(--vb)'}}>
                    {pn.count}
                  </text>
                  <TipMark x={W - 6} y={y0 + 18} text={pn.count} bold anchor="end" dy={3} />
                </g>

                {/* 선 */}
                {links.map(({i, k}) => (
                  <g key={`ln-${pn.key}-${i}-${k}`} {...tipProps(lineTip(pn.key, i, k))}>
                    <line x1={CX(i)} y1={yIn + CELL_H} x2={OUT_CX(k)} y2={yOut} stroke={lineColor(pn.key, i, k)} strokeWidth={pn.key === 'full' ? 1.2 : 2} strokeOpacity={pn.key === 'full' ? 0.6 : 0.85} />
                    <line x1={CX(i)} y1={yIn + CELL_H} x2={OUT_CX(k)} y2={yOut} stroke="transparent" strokeWidth={7} pointerEvents="stroke" />
                  </g>
                ))}

                {/* 입력 칸 */}
                {Array.from({length: NIN}, (_, i) => (
                  <g key={`in-${pn.key}-${i}`} {...tipProps(`입력 칸 x${sub(i + 1)}입니다. 이미지라면 이웃한 픽셀 하나에 해당합니다.`)}>
                    <rect x={CX(i) - CELL_W / 2} y={yIn} width={CELL_W} height={CELL_H} rx={5} fill="var(--ifm-color-emphasis-100)" stroke={LINE} strokeWidth={1.2} />
                    <text x={CX(i)} y={yIn + 17.5} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
                      {`x${sub(i + 1)}`}
                    </text>
                  </g>
                ))}

                {/* 출력 칸 */}
                {Array.from({length: NOUT}, (_, k) => {
                  const c = pn.key === 'own' ? PER_OUT[k] : null;
                  return (
                    <g key={`out-${pn.key}-${k}`} {...tipProps(outTip(pn.key, k))}>
                      <rect x={OUT_CX(k) - CELL_W / 2} y={yOut} width={CELL_W} height={CELL_H} rx={5} fill={c ? tint(c, 22) : 'var(--ifm-color-emphasis-100)'} stroke={c || LINE} strokeWidth={c ? 2 : 1.2} />
                      <text x={OUT_CX(k)} y={yOut + 17.5} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
                        {`o${sub(k + 1)}`}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
