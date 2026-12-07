import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// RNN은 단어를 읽을 때마다 상태를 갱신해 마지막 상태 하나만 넘기고(위), 어텐션은 token 벡터를 모두 남겨 두고 비율로 골라 읽는다(아래)는 점을 비교하는 정적 그림.
// 색: 입력 token마다 고정색(I 파랑, read 보라, a 초록, book 장미색), 출력 단어와 읽는 선은 주황(--vb), 요약 벡터는 회색 굵은 테두리.
// 좌표: viewBox 460 x 674. 범례 y 0~24, 위 패널 y 30~262, 구분선 y 270, 아래 패널 y 282부터(표는 y 520~640).

const W = 460;
const H = 674;
const CX = W / 2; // 가운데 축

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CB = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const INPUTS = ['I', 'read', 'a', 'book'];
// 입력 token마다 고정색: 파랑, 보라, 초록, 그리고 주황과 보라를 섞은 장미색(주황은 출력 단어에 쓰므로 피한다)
const TOK_COLOR = ['var(--va)', 'var(--vc)', 'var(--vok)', 'color-mix(in srgb, var(--vb) 45%, var(--vc))'];
const OUTPUTS = ['나는', '책을', '읽었다'];
const FOCUS = 1; // 지금 쓰는 단어: 책을

// 상태가 들고 있는 각 token의 몫(설명용 예, 줄마다 합 1)
const SHARES = [
  [1],
  [0.45, 0.55],
  [0.2, 0.3, 0.5],
  [0.08, 0.17, 0.25, 0.5],
];
// 출력 단어마다 입력 token을 읽는 비율(설명용 예, 줄마다 합 1)
const RATIO_TABLE = [
  [0.85, 0.05, 0.05, 0.05],
  [0.05, 0.1, 0.05, 0.8],
  [0.05, 0.8, 0.05, 0.1],
];
const RATIOS = RATIO_TABLE[FOCUS];

// 가로 배치
const BOX_H = 28;
const IN_W = 68;
const IN_STEP = 96;
const IN_CX = INPUTS.map((_, i) => CX + (i - 1.5) * IN_STEP); // 86, 182, 278, 374
const OUT_W = 84;
const OUT_STEP = 120;
const OUT_CX = OUTPUTS.map((_, i) => CX + (i - 1) * OUT_STEP); // 110, 230, 350

// 범례
const LEG_Y = 16;
const LEG_LABEL_X = 117;
const LEG_X = [185, 215, 269, 301]; // 색 칸 왼쪽 x (글자는 14 오른쪽)
const SW = 10;

// 위 패널 (요약 벡터 하나)
const T_HEAD_Y = 44;
const T_IN_Y = 54;
const ST_Y = 102;
const ST_W = 76;
const ST_H = 46;
const ST_PAD = 6;
const STRIP_H = 14;
const STRIP_DY = 24; // 상태 상자 위에서 띠까지
const T_NOTE_Y = 166;
const BUS_Y = 192;
const T_OUT_Y = 208;
const T_OUT_NOTE_Y = 256;

// 아래 패널 (token 벡터를 모두 남김)
const DIV_Y = 270;
const B_HEAD_Y = 292;
const B_TAG_Y = 316;
const B_OUT_Y = 324;
const B_IN_Y = 450;
const VEC_H = 40;
const PILL_W = 36;
const PILL_H = 18;
const PILL_T = 0.55; // 선 위에서 숫자가 놓이는 위치(0=출력 쪽, 1=입력 쪽)
const MIN_STROKE = 1;
const STROKE_PER_RATIO = 9;

// 비율 표
const TB_TITLE_Y = 520;
const TB_X = 46;
const TB_LAB_W = 64;
const TB_COL_W = 76;
const TB_HEAD_Y = 530;
const TB_HEAD_H = 24;
const TB_ROW_Y = 556;
const TB_ROW_H = 28;
const TB_NOTE_Y = 662;
const TB_W = TB_LAB_W + TB_COL_W * INPUTS.length;

const fmt2 = (x) => x.toFixed(2);
const pctText = (x) => `${Math.round(x * 100)}%`;

// 조사 을/를: 한글은 받침으로, 영어 token은 읽는 소리로 정한다(I 아이, read 리드, a 에이, book 북).
const LATIN_EUL = {I: '를', read: '를', a: '를', book: '을'};
const eul = (w) => {
  const c = w.charCodeAt(w.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 ? '을' : '를';
  return LATIN_EUL[w] || '를';
};

// hover 설명
const SHARE_NOTE = ' 띠의 색은 이 상태에 남은 단어별 몫입니다(예).';
const TIP_TOP_IN = '입력 단어입니다. 순환 신경망은 왼쪽부터 한 단어씩 읽습니다.';
const TIP_STATE = [
  `h1: I만 읽은 상태입니다. 지금까지 읽은 내용을 숫자 512개에 담아 둡니다.${SHARE_NOTE}`,
  `h2: h1에 read를 더해 덮어쓴 상태입니다. 칸 수는 512개 그대로라서 I가 차지하던 몫이 줄어듭니다.${SHARE_NOTE}`,
  `h3: a까지 읽은 상태입니다. I의 몫은 20%로 줄었습니다.${SHARE_NOTE}`,
  `h4: 네 단어를 모두 읽은 마지막 상태입니다. 출력 쪽이 받는 것은 이 숫자 512개뿐입니다.${SHARE_NOTE}`,
];
const TIP_VECTOR = '벡터는 숫자를 한 줄로 늘어놓은 묶음이고, 칸 하나가 숫자 하나입니다. 문장이 5 token이든 100 token이든 이 512칸에 담아야 합니다.';
const TIP_TOP_OUT = '번역문의 단어입니다. 어느 단어를 쓰든 h4 하나만 보고 씁니다.';
const TIP_FOCUS_OUT = '지금 쓰는 출력 단어입니다. 단어를 하나 쓸 때마다 입력 token을 읽을 비율을 새로 정합니다.';
const TIP_DIM_OUT = '앞뒤에 쓰는 출력 단어입니다. 이 단어들의 비율은 아래 표에 있습니다.';
const tipVec = (tok) => `${tok}의 벡터입니다. 입력 token마다 만든 벡터를 요약하지 않고 그대로 남겨 둡니다.`;
const tipLink = (tok, ratio) => `'${OUTPUTS[FOCUS]}'${eul(OUTPUTS[FOCUS])} 쓸 때 ${tok}의 벡터를 ${ratio}만큼 섞습니다.`;
const tipRow = (word) => `'${word}'${eul(word)} 쓸 때의 비율입니다. 한 줄의 합은 1입니다.`;
const tipCol = (tok) => `${tok}${eul(tok)} 출력 단어마다 얼마나 읽는지 보여 주는 열입니다.`;
const tipCell = (word, tok, v) => `'${word}'${eul(word)} 쓸 때 ${tok}${eul(tok)} ${v}만큼 읽습니다.`;

// tip: tipProps(...)가 돌려준 props. 있으면 상자 전체가 hover 대상이 되고 라벨 밑에 점선이 붙는다.
function Box({cx, y, w, label, fill, stroke, sw = 1.5, dash, textFill = BASE, bold = false, opacity = 1, tip}) {
  return (
    <g opacity={opacity} {...tip}>
      <rect x={cx - w / 2} y={y} width={w} height={BOX_H} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      <text x={cx} y={y + 19} textAnchor="middle" className={s.t} style={{fill: textFill, fontWeight: bold ? 700 : 500}}>
        {label}
      </text>
      {tip ? <TipMark x={cx} y={y + 19} text={label} bold={bold} /> : null}
    </g>
  );
}

export default function BottleneckCompare() {
  const topInBottom = T_IN_Y + BOX_H;
  const stBottom = ST_Y + ST_H;
  const stripW = ST_W - ST_PAD * 2;
  const bOutBottom = B_OUT_Y + BOX_H;
  const last = INPUTS.length - 1;
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="입력을 한 벡터로 요약할 때와 어텐션으로 읽을 때"
      caption="위: 순환 신경망은 단어를 하나씩 읽으며 상태를 갱신하고, 마지막 상태 하나만 출력 쪽에 넘깁니다. 띠의 색은 그 상태에 남은 각 단어의 몫으로, 앞 단어일수록 줄어듭니다. 아래: 어텐션은 입력 token의 벡터를 모두 남겨 두고, 출력 단어를 하나 쓸 때마다 어느 token을 얼마나 읽을지 비율을 새로 정합니다. 띠의 몫과 비율 값은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label="위 그림은 순환 신경망이 I, read, a, book을 왼쪽에서 오른쪽으로 읽으며 상태 h1부터 h4까지 갱신하는 모습이다. 상태마다 색 띠로 각 단어의 몫을 나타내며, h1은 I가 100퍼센트이고 h4는 I 8, read 17, a 25, book 50퍼센트로 앞 단어의 몫이 줄어든다. 마지막 상태 h4, 곧 512칸짜리 요약 벡터 하나만 출력 단어 나는, 책을, 읽었다로 전달된다. 아래 그림은 입력 token의 벡터를 모두 남겨 두고, 출력 단어 책을을 쓸 때 I 0.05, read 0.10, a 0.05, book 0.80의 비율로 읽는 모습이다. 표는 출력 단어마다 비율이 새로 정해지고 줄마다 합이 1임을 보여 준다. 나는은 I를 0.85, 책을은 book을 0.80, 읽었다는 read를 0.80 읽는다."
      >
        <defs>
          <marker id="bnArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
          </marker>
        </defs>

        {/* ---------- 범례: 입력 token마다 고정색 ---------- */}
        <text x={LEG_LABEL_X} y={LEG_Y + 8.5} className={s.ts}>
          단어별 색
        </text>
        {INPUTS.map((t, i) => (
          <g key={`lg-${t}`}>
            <rect x={LEG_X[i]} y={LEG_Y} width={SW} height={SW} rx={2} fill={TOK_COLOR[i]} />
            <text x={LEG_X[i] + SW + 5} y={LEG_Y + 8.5} className={s.ts}>
              {t}
            </text>
          </g>
        ))}

        {/* ---------- 위 패널: 요약 벡터 하나 ---------- */}
        <text x={CX} y={T_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
          요약 벡터 하나로 넘기기 (RNN)
        </text>

        {/* token -> 상태 */}
        {IN_CX.map((x, i) => (
          <line key={`ti-${INPUTS[i]}`} x1={x} y1={topInBottom} x2={x} y2={ST_Y - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#bnArrow)" />
        ))}
        {/* 상태 -> 다음 상태 */}
        {IN_CX.slice(0, last).map((x, i) => (
          <line
            key={`hh-${i}`}
            x1={x + ST_W / 2 + 1}
            y1={ST_Y + ST_H / 2}
            x2={IN_CX[i + 1] - ST_W / 2 - 1}
            y2={ST_Y + ST_H / 2}
            stroke={MUTED}
            strokeWidth={1.5}
            markerEnd="url(#bnArrow)"
          />
        ))}

        {INPUTS.map((t, i) => (
          <Box key={`tin-${t}`} cx={IN_CX[i]} y={T_IN_Y} w={IN_W} label={t} fill={tint(TOK_COLOR[i], 24)} stroke={TOK_COLOR[i]} tip={tipProps(TIP_TOP_IN)} />
        ))}

        {/* 상태 상자: 이름, I의 몫, 각 token의 몫을 보여 주는 띠 */}
        {IN_CX.map((x, i) => {
          const isLast = i === last;
          const x0 = x - ST_W / 2;
          let acc = 0;
          return (
            <g key={`st-${i}`} {...tipProps(TIP_STATE[i])}>
              <rect
                x={x0}
                y={ST_Y}
                width={ST_W}
                height={ST_H}
                rx={8}
                fill={isLast ? 'var(--ifm-color-emphasis-200)' : SURF}
                stroke={isLast ? MUTED : LINE}
                strokeWidth={isLast ? 3.5 : 1.5}
              />
              <text x={x0 + 8} y={ST_Y + 16} className={s.t} style={{fontWeight: 700}}>
                {`h${i + 1}`}
              </text>
              <TipMark x={x0 + 8} y={ST_Y + 16} text={`h${i + 1}`} bold anchor="start" />
              <text x={x0 + ST_W - 8} y={ST_Y + 16} textAnchor="end" className={s.ts} style={{fill: TOK_COLOR[0], fontWeight: 600}}>
                {`I ${pctText(SHARES[i][0])}`}
              </text>
              {SHARES[i].map((p, j) => {
                const sx = x0 + ST_PAD + acc * stripW;
                acc += p;
                return <rect key={`sg-${i}-${j}`} x={sx} y={ST_Y + STRIP_DY} width={p * stripW} height={STRIP_H} fill={TOK_COLOR[j]} />;
              })}
              <rect x={x0 + ST_PAD} y={ST_Y + STRIP_DY} width={stripW} height={STRIP_H} fill="none" stroke={SURF} strokeWidth={1} />
            </g>
          );
        })}

        <text x={CX - 20} y={T_NOTE_Y} textAnchor="middle" className={s.ts}>
          앞 단어의 몫이 점점 줄어듭니다
        </text>

        {/* h4 -> 출력: 한 줄기로 내려와 세 출력 단어로 갈라진다 */}
        <path
          d={`M${IN_CX[last]} ${stBottom + 2} L${IN_CX[last]} ${BUS_Y} L${OUT_CX[0]} ${BUS_Y}`}
          fill="none"
          stroke={MUTED}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        {OUT_CX.map((x, i) => (
          <line key={`to-${OUTPUTS[i]}`} x1={x} y1={BUS_Y} x2={x} y2={T_OUT_Y - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#bnArrow)" />
        ))}
        <g {...tipProps(TIP_VECTOR)}>
          <rect x={IN_CX[last] + 5} y={stBottom + 4} width={62} height={32} fill="none" pointerEvents="all" />
          <text x={IN_CX[last] + 7} y={stBottom + 16} className={s.ts} style={{fontWeight: 700}}>
            요약 벡터
          </text>
          <TipMark x={IN_CX[last] + 7} y={stBottom + 16} text="요약 벡터" size={11.5} bold anchor="start" />
          <text x={IN_CX[last] + 7} y={stBottom + 30} className={s.ts} style={{fontWeight: 700}}>
            (512칸)
          </text>
          <TipMark x={IN_CX[last] + 7} y={stBottom + 30} text="(512칸)" size={11.5} bold anchor="start" />
        </g>

        {OUTPUTS.map((t, i) => (
          <Box key={`tout-${t}`} cx={OUT_CX[i]} y={T_OUT_Y} w={OUT_W} label={t} fill={tint(CB, 14)} stroke={CB} tip={tipProps(TIP_TOP_OUT)} />
        ))}
        <text x={CX} y={T_OUT_NOTE_Y} textAnchor="middle" className={s.ts}>
          출력 단어는 모두 h4만 봅니다
        </text>

        <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

        {/* ---------- 아래 패널: token 벡터를 모두 남기고 골라 읽기 ---------- */}
        <text x={CX} y={B_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
          token 벡터를 모두 남기고 골라 읽기 (어텐션)
        </text>

        {/* 책을 -> 입력 token 벡터: 선 굵기가 읽는 비율 */}
        {IN_CX.map((x, i) => (
          <g key={`bl-${INPUTS[i]}`} {...tipProps(tipLink(INPUTS[i], fmt2(RATIOS[i])))}>
            <line
              x1={OUT_CX[FOCUS]}
              y1={bOutBottom}
              x2={x}
              y2={B_IN_Y}
              stroke={CB}
              strokeOpacity={0.85}
              strokeWidth={MIN_STROKE + RATIOS[i] * STROKE_PER_RATIO}
              strokeLinecap="round"
            />
            {/* 얇은 선에서도 잘 잡히도록 투명한 굵은 선을 겹친다 */}
            <line x1={OUT_CX[FOCUS]} y1={bOutBottom} x2={x} y2={B_IN_Y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>
        ))}

        {OUTPUTS.map((t, i) =>
          i === FOCUS ? (
            <Box key={`bout-${t}`} cx={OUT_CX[i]} y={B_OUT_Y} w={OUT_W} label={t} fill={tint(CB, 26)} stroke={CB} sw={3} bold tip={tipProps(TIP_FOCUS_OUT)} />
          ) : (
            <Box key={`bout-${t}`} cx={OUT_CX[i]} y={B_OUT_Y} w={OUT_W} label={t} fill="none" stroke={MUTED} sw={1} dash="4 3" textFill={MUTED} opacity={0.5} tip={tipProps(TIP_DIM_OUT)} />
          )
        )}
        <text x={OUT_CX[FOCUS]} y={B_TAG_Y} textAnchor="middle" className={s.ts} style={{fill: CB, fontWeight: 700}}>
          지금 쓰는 단어
        </text>

        {/* 입력 token 벡터: 합치지 않고 하나씩 그대로 */}
        {INPUTS.map((t, i) => (
          <g key={`bin-${t}`} {...tipProps(tipVec(t))}>
            <rect x={IN_CX[i] - IN_W / 2} y={B_IN_Y} width={IN_W} height={VEC_H} rx={7} fill={tint(TOK_COLOR[i], 24)} stroke={TOK_COLOR[i]} strokeWidth={1.5} />
            <text x={IN_CX[i]} y={B_IN_Y + 17} textAnchor="middle" className={s.t} style={{fontWeight: 500}}>
              {t}
            </text>
            <text x={IN_CX[i]} y={B_IN_Y + 32} textAnchor="middle" className={s.ts}>
              벡터
            </text>
            <TipMark x={IN_CX[i]} y={B_IN_Y + 32} text="벡터" size={11.5} dy={3} />
          </g>
        ))}

        {/* 비율 숫자: 선 위에 작은 받침을 깔아 선과 글자가 겹쳐 보이지 않게 한다 */}
        {IN_CX.map((x, i) => {
          const px = OUT_CX[FOCUS] + (x - OUT_CX[FOCUS]) * PILL_T;
          const py = bOutBottom + (B_IN_Y - bOutBottom) * PILL_T;
          const top = RATIOS[i] === Math.max(...RATIOS);
          return (
            <g key={`bp-${INPUTS[i]}`} {...tipProps(tipLink(INPUTS[i], fmt2(RATIOS[i])))}>
              <rect x={px - PILL_W / 2} y={py - PILL_H / 2} width={PILL_W} height={PILL_H} rx={PILL_H / 2} fill={SURF} stroke={top ? CB : LINE} strokeWidth={top ? 1.5 : 1} />
              <text x={px} y={py + 4.2} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: top ? 700 : 500, fontVariantNumeric: 'tabular-nums'}}>
                {fmt2(RATIOS[i])}
              </text>
              <TipMark x={px} y={py + 4.2} text={fmt2(RATIOS[i])} size={12} bold={top} dy={3} />
            </g>
          );
        })}

        {/* ---------- 비율 표: 출력 단어마다 새로 정하는 비율 ---------- */}
        <text x={CX} y={TB_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
          출력 단어마다 새로 정하는 비율 (줄마다 합 1)
        </text>

        {INPUTS.map((t, j) => (
          <g key={`th-${t}`} {...tipProps(tipCol(t))}>
            <rect x={TB_X + TB_LAB_W + j * TB_COL_W} y={TB_HEAD_Y} width={TB_COL_W - 2} height={TB_HEAD_H} rx={5} fill={tint(TOK_COLOR[j], 24)} stroke={TOK_COLOR[j]} strokeWidth={1.5} />
            <text x={TB_X + TB_LAB_W + j * TB_COL_W + (TB_COL_W - 2) / 2} y={TB_HEAD_Y + 16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              {t}
            </text>
            <TipMark x={TB_X + TB_LAB_W + j * TB_COL_W + (TB_COL_W - 2) / 2} y={TB_HEAD_Y + 16} text={t} bold />
          </g>
        ))}

        {OUTPUTS.map((o, r) => {
          const y = TB_ROW_Y + r * TB_ROW_H;
          const focus = r === FOCUS;
          const rowMax = Math.max(...RATIO_TABLE[r]);
          return (
            <g key={`tr-${o}`}>
              <g {...tipProps(tipRow(o))}>
                <rect x={TB_X} y={y} width={TB_LAB_W - 2} height={TB_ROW_H - 2} rx={5} fill={focus ? tint(CB, 26) : 'none'} stroke={focus ? CB : LINE} strokeWidth={1} pointerEvents="all" />
                <text x={TB_X + (TB_LAB_W - 2) / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: focus ? 700 : 500}}>
                  {o}
                </text>
                <TipMark x={TB_X + (TB_LAB_W - 2) / 2} y={y + 18} text={o} bold={focus} dy={3} />
              </g>
              {RATIO_TABLE[r].map((v, j) => {
                const cx0 = TB_X + TB_LAB_W + j * TB_COL_W;
                return (
                  <g key={`tc-${o}-${j}`} {...tipProps(tipCell(o, INPUTS[j], fmt2(v)))}>
                    <rect x={cx0} y={y} width={TB_COL_W - 2} height={TB_ROW_H - 2} rx={5} fill={tint(TOK_COLOR[j], Math.max(3, v * 50))} stroke={LINE} strokeWidth={1} />
                    <text
                      x={cx0 + (TB_COL_W - 2) / 2}
                      y={y + 18}
                      textAnchor="middle"
                      className={s.t}
                      style={{fontWeight: v === rowMax ? 700 : 400, fontVariantNumeric: 'tabular-nums'}}
                    >
                      {fmt2(v)}
                    </text>
                    <TipMark x={cx0 + (TB_COL_W - 2) / 2} y={y + 18} text={fmt2(v)} bold={v === rowMax} dy={3} />
                  </g>
                );
              })}
            </g>
          );
        })}
        {/* 책을 줄 테두리: 위 그림의 선과 같은 줄임을 잇는다 */}
        <rect x={TB_X - 1} y={TB_ROW_Y + FOCUS * TB_ROW_H - 1} width={TB_W} height={TB_ROW_H} rx={7} fill="none" stroke={CB} strokeWidth={2.5} pointerEvents="none" />

        <text x={CX} y={TB_NOTE_Y} textAnchor="middle" className={s.ts}>
          어순이 달라도 &apos;읽었다&apos;를 쓸 때는 read를 찾아 읽습니다
        </text>
      </svg>
      {tipLayer}
      </div>
    </Viz>
  );
}
