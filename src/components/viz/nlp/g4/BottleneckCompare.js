import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 입력을 벡터 하나로 요약해 넘길 때(위)와, token 벡터를 모두 남겨 두고 비율로 골라 읽을 때(아래)를 나란히 보여 주는 정적 그림.
// 색: 입력 token 파랑(--va), 지금 쓰는 출력 단어와 읽는 선 주황(--vb), 요약 벡터는 회색 + 굵은 테두리.
// 좌표: viewBox 460 x 494. 위 패널은 y 0~236, 구분선 y 250, 아래 패널은 y 262부터.

const W = 460;
const H = 494;
const CX = W / 2; // 가운데 축

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const INPUTS = ['I', 'read', 'a', 'book'];
const OUTPUTS = ['나는', '책을', '읽었다'];
const RATIOS = [0.05, 0.1, 0.05, 0.8]; // 합 1, 설명용 예
const FOCUS = 1; // 지금 쓰는 단어: 책을

// 상자 크기
const BOX_H = 28;
const IN_W = 68;
const IN_STEP = 96;
const IN_CX = INPUTS.map((_, i) => CX + (i - 1.5) * IN_STEP); // 입력 token 가운데 x: 86, 182, 278, 374
const OUT_W = 84;
const OUT_STEP = 120;
const OUT_CX = OUTPUTS.map((_, i) => CX + (i - 1) * OUT_STEP); // 출력 단어 가운데 x: 110, 230, 350

// 위 패널 (요약 벡터 하나)
const T_HEAD_Y = 18;
const T_IN_Y = 30;
const SUM_W = 150;
const SUM_H = 36;
const SUM_Y = 104;
const T_OUT_Y = 186;
const T_NOTE_Y = 238;
const SPREAD = 36; // 요약 상자 위·아래에서 화살표가 닿는 간격

// 아래 패널 (token 벡터를 모두 남김)
const DIV_Y = 250;
const B_HEAD_Y = 274;
const B_TAG_Y = 298;
const B_OUT_Y = 306;
const B_IN_Y = 430;
const B_NOTE_Y = 484;
const PILL_W = 36;
const PILL_H = 18;
const PILL_T = 0.55; // 선 위에서 숫자가 놓이는 위치(0=출력 쪽, 1=입력 쪽)
const MIN_STROKE = 1;
const STROKE_PER_RATIO = 9;

const fmt2 = (x) => x.toFixed(2);

function Box({cx, y, w, label, fill, stroke, sw = 1.5, dash, textFill = BASE, bold = false, opacity = 1}) {
  return (
    <g opacity={opacity}>
      <rect x={cx - w / 2} y={y} width={w} height={BOX_H} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
      <text x={cx} y={y + 19} textAnchor="middle" className={s.t} style={{fill: textFill, fontWeight: bold ? 700 : 500}}>
        {label}
      </text>
    </g>
  );
}

export default function BottleneckCompare() {
  const sumX = CX - SUM_W / 2;
  const sumTop = SUM_Y;
  const sumBottom = SUM_Y + SUM_H;
  const topInBottom = T_IN_Y + BOX_H;
  const bOutBottom = B_OUT_Y + BOX_H;

  return (
    <Viz
      title="입력을 한 벡터로 요약할 때와 어텐션으로 읽을 때"
      caption="위: 입력 문장 전체가 512칸짜리 벡터 하나를 거쳐야 출력 쪽에 닿습니다. 아래: 입력 token의 벡터를 모두 남겨 두고, 출력 단어를 하나 쓸 때마다 어느 token을 얼마나 읽을지 비율을 새로 정합니다. 선의 굵기와 숫자가 그 비율이고, 합은 1입니다. 비율 값은 설명을 위한 예입니다."
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label="위 그림은 입력 단어 I, read, a, book이 모두 512칸짜리 요약 벡터 하나로 모인 뒤 출력 단어 나는, 책을, 읽었다로 전달되는 모습이다. 아래 그림은 입력 token의 벡터를 모두 남겨 두고, 출력 단어 '책을'을 쓸 때 I 0.05, read 0.10, a 0.05, book 0.80의 비율로 읽는 모습이다."
      >
        <defs>
          <marker id="bnArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
          </marker>
        </defs>

        {/* ---------- 위 패널: 요약 벡터 하나 ---------- */}
        <text x={CX} y={T_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
          요약 벡터 하나로 넘기기 (RNN)
        </text>

        {/* 입력 -> 요약 벡터: 한 곳으로 모이는 화살표 */}
        {IN_CX.map((x, i) => (
          <line
            key={`ti-${INPUTS[i]}`}
            x1={x}
            y1={topInBottom}
            x2={CX + (i - 1.5) * SPREAD}
            y2={sumTop - 1}
            stroke={MUTED}
            strokeWidth={1.5}
            markerEnd="url(#bnArrow)"
          />
        ))}
        {/* 요약 벡터 -> 출력: 출력은 이 상자만 볼 수 있다 */}
        {OUT_CX.map((x, i) => (
          <line
            key={`to-${OUTPUTS[i]}`}
            x1={CX + (i - 1) * SPREAD}
            y1={sumBottom}
            x2={x}
            y2={T_OUT_Y - 1}
            stroke={MUTED}
            strokeWidth={1.5}
            markerEnd="url(#bnArrow)"
          />
        ))}

        {INPUTS.map((t, i) => (
          <Box key={`tin-${t}`} cx={IN_CX[i]} y={T_IN_Y} w={IN_W} label={t} fill={tint(CA, 14)} stroke={CA} />
        ))}
        <rect x={sumX} y={SUM_Y} width={SUM_W} height={SUM_H} rx={8} fill="var(--ifm-color-emphasis-200)" stroke={MUTED} strokeWidth={3.5} />
        <text x={CX} y={SUM_Y + 23} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
          요약 벡터 (512칸)
        </text>
        {OUTPUTS.map((t, i) => (
          <Box key={`tout-${t}`} cx={OUT_CX[i]} y={T_OUT_Y} w={OUT_W} label={t} fill={tint(CB, 14)} stroke={CB} />
        ))}
        <text x={CX} y={T_NOTE_Y} textAnchor="middle" className={s.ts}>
          출력 단어는 요약 벡터만 볼 수 있습니다
        </text>

        <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

        {/* ---------- 아래 패널: token 벡터를 모두 남기고 골라 읽기 ---------- */}
        <text x={CX} y={B_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
          token 벡터를 모두 남기고 골라 읽기 (어텐션)
        </text>

        {/* 책을 -> 입력 token: 선 굵기가 읽는 비율 */}
        {IN_CX.map((x, i) => (
          <line
            key={`bl-${INPUTS[i]}`}
            x1={OUT_CX[FOCUS]}
            y1={bOutBottom}
            x2={x}
            y2={B_IN_Y}
            stroke={CB}
            strokeOpacity={0.85}
            strokeWidth={MIN_STROKE + RATIOS[i] * STROKE_PER_RATIO}
            strokeLinecap="round"
          />
        ))}

        {OUTPUTS.map((t, i) =>
          i === FOCUS ? (
            <Box key={`bout-${t}`} cx={OUT_CX[i]} y={B_OUT_Y} w={OUT_W} label={t} fill={tint(CB, 26)} stroke={CB} sw={3} bold />
          ) : (
            <Box key={`bout-${t}`} cx={OUT_CX[i]} y={B_OUT_Y} w={OUT_W} label={t} fill="none" stroke={MUTED} sw={1} dash="4 3" textFill={MUTED} opacity={0.5} />
          )
        )}
        <text x={OUT_CX[FOCUS]} y={B_TAG_Y} textAnchor="middle" className={s.ts} style={{fill: CB, fontWeight: 700}}>
          지금 쓰는 단어
        </text>

        {INPUTS.map((t, i) => (
          <Box key={`bin-${t}`} cx={IN_CX[i]} y={B_IN_Y} w={IN_W} label={t} fill={tint(CA, 14)} stroke={CA} />
        ))}

        {/* 비율 숫자: 선 위에 작은 받침을 깔아 선과 글자가 겹쳐 보이지 않게 한다 */}
        {IN_CX.map((x, i) => {
          const px = OUT_CX[FOCUS] + (x - OUT_CX[FOCUS]) * PILL_T;
          const py = bOutBottom + (B_IN_Y - bOutBottom) * PILL_T;
          const top = i === RATIOS.indexOf(Math.max(...RATIOS));
          return (
            <g key={`bp-${INPUTS[i]}`}>
              <rect x={px - PILL_W / 2} y={py - PILL_H / 2} width={PILL_W} height={PILL_H} rx={PILL_H / 2} fill={SURF} stroke={top ? CB : LINE} strokeWidth={top ? 1.5 : 1} />
              <text x={px} y={py + 4.2} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: top ? 700 : 500, fontVariantNumeric: 'tabular-nums'}}>
                {fmt2(RATIOS[i])}
              </text>
            </g>
          );
        })}

        <text x={CX} y={B_NOTE_Y} textAnchor="middle" className={s.ts}>
          입력 token마다 벡터를 하나씩 그대로 남겨 둡니다 (비율의 합 1)
        </text>
      </svg>
    </Viz>
  );
}
