import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 단어 '은행'이 두 문장에서 처음엔 같은 벡터였다가, 옆 token을 비율대로 읽어 섞으면 서로 다른 벡터가 되는 과정을 보여 주는 정적 그림.
// 벡터는 칸 두 개짜리 설명용 값이다(첫 칸 물가 성분, 둘째 칸 돈 성분). 읽는 비율은 문장마다 합 1.
// 색: 첫 이웃 파랑(--va), 둘째 이웃 보라(--vc), 은행 주황(--vb), 섞은 결과 초록(--vok).
// 좌표: viewBox 460 x 276. 문장 열은 x 0~220과 240~460. 제목 y16, token y28~56, 라벨 y74, 벡터 y82~110, 선 y112~176, 결과 상자 y176~222, 막대 y232~.

const W = 460;
const H = 276;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CC = 'var(--vc)';
const CB = 'var(--vb)';
const CO = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLS = [
  {
    x0: 0,
    title: '문장 1 (강 옆의 은행)',
    toks: ['강', '옆', '은행'],
    v: [[1, 0], [0.5, 0], [0.5, 0.5]],
    r: [0.5, 0.2, 0.3],
  },
  {
    x0: 240,
    title: '문장 2 (대출 받는 은행)',
    toks: ['대출', '받는', '은행'],
    v: [[0, 1], [0, 0.5], [0.5, 0.5]],
    r: [0.6, 0.1, 0.3],
  },
];
const COLOR = [CA, CC, CB];

const trim = (x) => String(+x.toFixed(2));
const vecText = (v) => `[${v.map(trim).join(', ')}]`;
const mix = (v, r) => [0, 1].map((c) => v.reduce((a, vec, i) => a + vec[c] * r[i], 0));

const TOK_Y = 28;
const TOK_H = 28;
const CHIP_W = 68;
const CHIP_Y = 82;
const CHIP_H = 28;
const CHIP_CX = (i) => 38 + 72 * i;
const RES_Y = 176;
const RES_H = 46;
const RES_W = 124;
const RES_CX = 110;
const BAR_X = 70;
const BAR_MAX = 110;
const BAR_H = 12;
const BAR_Y = [232, 250];
const BAR_LABEL = ['물가 성분', '돈 성분'];

function Cell({cx, y, w, h, fill, stroke, sw = 1.5, label, size = 13, bold = false, tip, dash}) {
  return (
    <g {...tip}>
      <rect x={cx - w / 2} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      <text x={cx} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontSize: size, fontWeight: bold ? 700 : 500}}>
        {label}
      </text>
      <TipMark x={cx} y={y + h / 2 + 4.5} text={label} size={size} bold={bold} />
    </g>
  );
}

export default function ContextVectorShift() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="같은 단어 '은행'이 문장에 따라 달라지는 과정"
      caption="벡터는 칸 두 개짜리 설명용 값입니다(첫 칸은 물가 성분, 둘째 칸은 돈 성분). 위쪽 칸에서 은행의 벡터는 두 문장 모두 [0.5, 0.5]로 같습니다. 선의 굵기와 숫자는 은행이 각 token을 읽는 비율이고, 비율대로 벡터를 섞으면 아래쪽 새 벡터가 됩니다. 비율은 설명을 위해 정한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="문장 1은 강, 옆, 은행이고 문장 2는 대출, 받는, 은행이다. 읽기 전에는 두 문장의 은행 벡터가 모두 0.5, 0.5로 같다. 은행이 문장 1에서는 강 0.5, 옆 0.2, 자기 0.3의 비율로 읽어 0.75, 0.15가 되고, 문장 2에서는 대출 0.6, 받는 0.1, 자기 0.3의 비율로 읽어 0.15, 0.80이 된다. 같은 은행이지만 문장 1은 물가 성분이 크고 문장 2는 돈 성분이 크다."
        >
          <line x1={230} y1={6} x2={230} y2={H - 6} stroke={LINE} strokeDasharray="3 3" />
          {COLS.map((col, ci) => {
            const res = mix(col.v, col.r);
            const resTop = RES_Y;
            const bank = col.toks[2];
            return (
              <g key={col.title} transform={`translate(${col.x0} 0)`}>
                <g {...tipProps(ci === 0 ? '강가에 있는 은행(물가)을 뜻하는 문장입니다. 은행 옆에 강이 나옵니다.' : '돈을 맡기고 빌리는 은행을 뜻하는 문장입니다. 은행 옆에 대출이 나옵니다.')}>
                  <rect x={10} y={2} width={200} height={20} fill="transparent" pointerEvents="all" />
                  <text x={110} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{col.title}</text>
                  <TipMark x={110} y={16} text={col.title} bold />
                </g>

                {col.toks.map((t, i) => (
                  <Cell
                    key={`t-${t}`}
                    cx={CHIP_CX(i)}
                    y={TOK_Y}
                    w={CHIP_W}
                    h={TOK_H}
                    label={t}
                    fill={tint(COLOR[i], 20)}
                    stroke={COLOR[i]}
                    bold={i === 2}
                    tip={tipProps(i === 2 ? `이 줄에서 의미를 알아내려는 단어입니다. 두 문장 모두 '${t}'입니다.` : `'${t}'은 문장 속 token입니다. 은행이 읽을 단서가 됩니다.`)}
                  />
                ))}

                <text x={110} y={74} textAnchor="middle" className={s.ts}>
                  읽기 전: 단어마다 벡터 하나
                </text>

                {col.toks.map((t, i) => (
                  <Cell
                    key={`v-${t}`}
                    cx={CHIP_CX(i)}
                    y={CHIP_Y}
                    w={CHIP_W}
                    h={CHIP_H}
                    label={vecText(col.v[i])}
                    size={11}
                    fill={tint(COLOR[i], 14)}
                    stroke={COLOR[i]}
                    sw={i === 2 ? 3 : 1.5}
                    tip={tipProps(
                      i === 2
                        ? `읽기 전 '${bank}'의 벡터입니다. 어느 문장에 있든 ${vecText(col.v[i])}로 같고, 물가 성분과 돈 성분이 반반이라 뜻을 가를 수 없습니다.`
                        : `'${t}'의 벡터 ${vecText(col.v[i])}입니다. 첫 칸이 물가 성분, 둘째 칸이 돈 성분이고 설명용 값입니다.`
                    )}
                  />
                ))}

                {col.toks.map((t, i) => {
                  const x1 = CHIP_CX(i);
                  const x2 = RES_CX + (i - 1) * 34;
                  const mx = (x1 + x2) / 2;
                  const my = (CHIP_Y + CHIP_H + 2 + resTop - 1) / 2;
                  const tip = `'${bank}'이 '${t}'의 벡터를 ${col.r[i].toFixed(1)}만큼 가져옵니다. 세 비율의 합은 1입니다.`;
                  return (
                    <g key={`l-${t}`}>
                      <line x1={x1} y1={CHIP_Y + CHIP_H + 2} x2={x2} y2={resTop - 1} stroke={COLOR[i]} strokeWidth={1 + col.r[i] * 6} strokeLinecap="round" opacity={0.75} />
                      <line x1={x1} y1={CHIP_Y + CHIP_H + 2} x2={x2} y2={resTop - 1} stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps(tip)} />
                      <g {...tipProps(tip)}>
                        <rect x={mx - 15} y={my - 9} width={30} height={18} rx={5} fill={SURF} stroke={LINE} pointerEvents="all" />
                        <text x={mx} y={my + 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>{col.r[i].toFixed(1)}</text>
                        <TipMark x={mx} y={my + 4} text={col.r[i].toFixed(1)} size={11.5} bold dy={3} />
                      </g>
                    </g>
                  );
                })}

                <g {...tipProps(`세 벡터를 비율대로 섞은 '${bank}'의 새 벡터입니다. ${col.r[0].toFixed(1)} × ${vecText(col.v[0])} + ${col.r[1].toFixed(1)} × ${vecText(col.v[1])} + ${col.r[2].toFixed(1)} × ${vecText(col.v[2])} = ${vecText(res.map((x) => +x.toFixed(2)))}`)}>
                  <rect x={RES_CX - RES_W / 2} y={RES_Y} width={RES_W} height={RES_H} rx={8} fill={tint(CO, 18)} stroke={CO} strokeWidth={2.5} pointerEvents="all" />
                  <text x={RES_CX} y={RES_Y + 17} textAnchor="middle" className={s.ts}>섞은 뒤 {bank}</text>
                  <TipMark x={RES_CX} y={RES_Y + 17} text={`섞은 뒤 ${bank}`} size={11.5} dy={2.5} />
                  <text x={RES_CX} y={RES_Y + 36} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{`[${res[0].toFixed(2)}, ${res[1].toFixed(2)}]`}</text>
                </g>

                {res.map((val, k) => (
                  <g key={BAR_LABEL[k]} {...tipProps(`${BAR_LABEL[k]} ${val.toFixed(2)}: 새 벡터의 ${k === 0 ? '첫' : '둘째'} 칸입니다. ${val > 0.5 ? (k === 0 ? '물가 쪽 뜻이 강해져 강 옆의 은행에 가깝습니다.' : '돈 쪽 뜻이 강해져 대출하는 은행에 가깝습니다.') : (k === 0 ? '물가 성분은 작습니다.' : '돈 성분은 작습니다.')}`)}>
                    <rect x={4} y={BAR_Y[k] - 3} width={212} height={BAR_H + 6} fill="transparent" pointerEvents="all" />
                    <text x={BAR_X - 6} y={BAR_Y[k] + 10} textAnchor="end" className={s.ts}>{BAR_LABEL[k]}</text>
                    <TipMark x={BAR_X - 6} y={BAR_Y[k] + 10} text={BAR_LABEL[k]} size={11.5} anchor="end" dy={2.5} />
                    <rect x={BAR_X} y={BAR_Y[k]} width={BAR_MAX} height={BAR_H} rx={3} fill="none" stroke={LINE} />
                    <rect x={BAR_X} y={BAR_Y[k]} width={Math.max(1, BAR_MAX * val)} height={BAR_H} rx={3} fill={tint(CO, 55)} />
                    <text x={BAR_X + BAR_MAX + 6} y={BAR_Y[k] + 10} className={s.ts} style={{fill: BASE, fontWeight: 700}}>{val.toFixed(2)}</text>
                  </g>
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
