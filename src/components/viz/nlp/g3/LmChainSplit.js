import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 문장 확률을 통째로 세면 횟수가 0이 되지만(위), 앞 단어가 주어졌을 때 다음 단어의 비율로 쪼개면 조각마다 세어 볼 수 있다(아래)는 점을 보이는 정적 그림.
// 위 패널: 5단어 문장 -> 통째로 나온 횟수 0번. 아래 패널: 단어 사슬, 단어마다 "앞 단어 뒤에 이 단어" 비율 카드, 곱.
// 횟수는 설명용 예. 좌표: viewBox 460 x 372.

const W = 460;
const H = 372;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const WORDS = ['오늘', '서울', '날씨', '정말', '좋다'];
// 단어 i(1부터)의 조각: [앞 단어가 나온 횟수, 그 뒤에 이 단어가 나온 횟수]
const PIECES = [null, [1000, 120], [500, 300], [500, 75], [500, 200]];
const RATIOS = PIECES.map((p) => (p ? p[1] / p[0] : 1));
const PROD = RATIOS.reduce((a, b) => a * b, 1);
const fmt2 = (x) => x.toFixed(2);
const comma = (n) => n.toLocaleString('en-US');

const BOX_H = 28;
const CHIP_W = 62;
const STEP = 86;
const CHIP_CX = WORDS.map((_, i) => CX + (i - 2) * STEP); // 58, 144, 230, 316, 402

// 위 패널
const T_HEAD_Y = 22;
const SENT_W = 270;
const SENT_Y = 34;
const RES_W = 280;
const RES_Y = 84;
const RES_H = 40;
const T_NOTE_Y = 146;
const DIV_Y = 160;

// 아래 패널
const B_HEAD_Y = 182;
const CHIP_Y = 196;
const CARD_W = 80;
const CARD_H = 54;
const CARD_Y = 240;
const PROD_W = 400;
const PROD_Y = 308;
const PROD_H = 30;
const B_NOTE_Y = 360;

const TIP_TOP_HEAD = '문장 전체를 하나의 덩어리로 보고, 학습 글에 똑같은 문장이 몇 번 있었는지 세는 방법입니다.';
const TIP_BOT_HEAD = '문장을 단어 단위 조각으로 나눠 조각마다 세고, 그 비율을 곱하는 방법입니다.';
const TIP_SENT = '확률을 알고 싶은 다섯 단어 문장입니다. 사전이 1만 단어이면 이런 5단어 문장은 10²⁰가지입니다.';
const TIP_RES = '학습 글 어디에도 이 문장이 그대로 나온 적이 없습니다. 횟수가 0이면 비율도 0이라 확률을 줄 수 없습니다. 문장은 대부분 처음 보는 조합입니다.';
const TIP_NOTE = '1조 개를 모아도 가능한 문장 10²⁰개의 1억분의 1(10¹² / 10²⁰ = 10⁻⁸)입니다. 거의 모든 문장은 한 번도 나오지 않습니다.';
const tipChip = (i) => `문장의 ${i + 1}번째 단어입니다. 왼쪽부터 한 단어씩 확률을 구합니다.`;
const TIP_FIRST = '첫 단어의 확률은 계산을 단순하게 1로 둡니다.';
const tipCard = (i) => {
  const [n, m] = PIECES[i];
  return `학습 글에서 '${WORDS[i - 1]}' 다음 단어를 ${comma(n)}번 셌더니, '${WORDS[i]}'인 경우가 ${m}번이었습니다. 비율은 ${m} / ${comma(n)} = ${fmt2(RATIOS[i])}입니다.`;
};
const TIP_PROD = `조각의 비율을 모두 곱한 값이 문장 전체의 확률입니다. 0.12 × 0.60 = 0.072, 여기에 0.15를 곱하면 0.0108, 0.40을 곱하면 0.00432이므로 약 ${PROD.toFixed(4)}입니다.`;
const TIP_NOTE2 = '그림의 횟수는 설명을 위해 정한 값입니다. 조각 하나는 "앞 단어 다음에 이 단어가 오는가"라는 질문이라 학습 글에 자주 나오고, 그래서 세어 볼 수 있습니다.';

// tip: tipProps(...)가 돌려준 props. 있으면 상자 전체가 hover 대상이 되고 라벨 밑에 점선이 붙는다.
function Box({cx, y, w, h = BOX_H, label, fill, stroke, sw = 1.5, bold = false, tip, ly}) {
  const ty = ly != null ? ly : y + 19;
  return (
    <g {...tip}>
      <rect x={cx - w / 2} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      <text x={cx} y={ty} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 500}}>
        {label}
      </text>
      {tip ? <TipMark x={cx} y={ty} text={label} bold={bold} /> : null}
    </g>
  );
}

export default function LmChainSplit() {
  const {tipProps, tipLayer} = useSvgTip();
  const chipBottom = CHIP_Y + BOX_H;
  const last = WORDS.length - 1;

  return (
    <Viz
      title="문장 확률을 통째로 셀 때와 단어별로 쪼갤 때"
      caption="위: 다섯 단어 문장을 학습 글에서 통째로 찾으면 한 번도 나오지 않아 확률을 줄 수 없습니다. 아래: 앞 단어 다음에 이 단어가 나온 비율로 쪼개면 조각마다 세어 볼 수 있고, 비율을 곱하면 문장의 확률이 됩니다. 횟수와 비율은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 문장 오늘 서울 날씨 정말 좋다를 학습 글에서 통째로 찾아보니 나온 횟수가 0번이라 확률을 줄 수 없음을 보여 준다. 가능한 5단어 문장은 10의 20제곱 개인데 1조 개를 모아도 1억분의 1이다. 아래 그림은 같은 문장을 단어별로 쪼갠 모습이다. 첫 단어 오늘은 1로 두고, 오늘 다음 서울은 1,000번 중 120번으로 0.12, 서울 다음 날씨는 500번 중 300번으로 0.60, 날씨 다음 정말은 500번 중 75번으로 0.15, 정말 다음 좋다는 500번 중 200번으로 0.40이다. 곱하면 약 0.0043이 되어 문장의 확률을 줄 수 있다."
        >
          <defs>
            <marker id="lmArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 통째로 세기 ---------- */}
          <g {...tipProps(TIP_TOP_HEAD)}>
            <text x={CX} y={T_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              문장을 통째로 세기
            </text>
            <TipMark x={CX} y={T_HEAD_Y} text="문장을 통째로 세기" bold />
          </g>

          <Box cx={CX} y={SENT_Y} w={SENT_W} label={WORDS.join(' ')} fill={tint(CA, 14)} stroke={CA} tip={tipProps(TIP_SENT)} />
          <line x1={CX} y1={SENT_Y + BOX_H + 2} x2={CX} y2={RES_Y - 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#lmArrow)" />

          <g {...tipProps(TIP_RES)}>
            <rect x={CX - RES_W / 2} y={RES_Y} width={RES_W} height={RES_H} rx={7} fill={tint(BAD, 12)} stroke={BAD} strokeWidth={1.5} pointerEvents="all" />
            <text x={CX} y={RES_Y + 17} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              학습 글에서 통째로 나온 횟수: 0번
            </text>
            <TipMark x={CX} y={RES_Y + 17} text="학습 글에서 통째로 나온 횟수: 0번" bold />
            <text x={CX} y={RES_Y + 33} textAnchor="middle" className={s.ts}>
              확률을 줄 수 없습니다
            </text>
          </g>

          <g {...tipProps(TIP_NOTE)}>
            <text x={CX} y={T_NOTE_Y} textAnchor="middle" className={s.ts}>
              가능한 5단어 문장 10²⁰개 중 1조(10¹²)개를 모아도 1억분의 1
            </text>
            <TipMark x={CX} y={T_NOTE_Y} text="가능한 5단어 문장 10²⁰개 중 1조(10¹²)개를 모아도 1억분의 1" size={11.5} />
          </g>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 단어별로 쪼개 곱하기 ---------- */}
          <g {...tipProps(TIP_BOT_HEAD)}>
            <text x={CX} y={B_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              한 단어씩 쪼개 세고 곱하기
            </text>
            <TipMark x={CX} y={B_HEAD_Y} text="한 단어씩 쪼개 세고 곱하기" bold />
          </g>

          {/* 단어 사슬 */}
          {CHIP_CX.slice(0, last).map((x, i) => (
            <line
              key={`ar-${i}`}
              x1={x + CHIP_W / 2 + 2}
              y1={CHIP_Y + BOX_H / 2}
              x2={CHIP_CX[i + 1] - CHIP_W / 2 - 2}
              y2={CHIP_Y + BOX_H / 2}
              stroke={MUTED}
              strokeWidth={1.5}
              markerEnd="url(#lmArrow)"
            />
          ))}
          {CHIP_CX.map((x, i) => (
            <line key={`dn-${i}`} x1={x} y1={chipBottom} x2={x} y2={CARD_Y} stroke={LINE} strokeWidth={1.5} />
          ))}
          {WORDS.map((w, i) => (
            <Box key={`ch-${w}`} cx={CHIP_CX[i]} y={CHIP_Y} w={CHIP_W} label={w} fill={tint(CA, 14)} stroke={CA} tip={tipProps(tipChip(i))} />
          ))}

          {/* 조각 카드: 앞 단어 다음에 이 단어가 나온 비율 */}
          {WORDS.map((w, i) => {
            const x = CHIP_CX[i];
            if (i === 0) {
              return (
                <g key="cd-0" {...tipProps(TIP_FIRST)}>
                  <rect x={x - CARD_W / 2} y={CARD_Y} width={CARD_W} height={CARD_H} rx={7} fill={SURF} stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
                  <text x={x} y={CARD_Y + 22} textAnchor="middle" className={s.t} style={{fontSize: 12}}>
                    첫 단어
                  </text>
                  <TipMark x={x} y={CARD_Y + 22} text="첫 단어" size={12} />
                  <text x={x} y={CARD_Y + 41} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                    = 1
                  </text>
                </g>
              );
            }
            const [n, m] = PIECES[i];
            return (
              <g key={`cd-${w}`} {...tipProps(tipCard(i))}>
                <rect x={x - CARD_W / 2} y={CARD_Y} width={CARD_W} height={CARD_H} rx={7} fill={SURF} stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
                <text x={x} y={CARD_Y + 16} textAnchor="middle" className={s.t} style={{fontSize: 12}}>
                  {`${WORDS[i - 1]} 뒤 ${w}`}
                </text>
                <TipMark x={x} y={CARD_Y + 16} text={`${WORDS[i - 1]} 뒤 ${w}`} size={12} />
                <text x={x} y={CARD_Y + 31} textAnchor="middle" className={s.ts} style={{fontVariantNumeric: 'tabular-nums'}}>
                  {`${m}/${comma(n)}번`}
                </text>
                <text x={x} y={CARD_Y + 47} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
                  {`= ${fmt2(RATIOS[i])}`}
                </text>
              </g>
            );
          })}

          <g {...tipProps(TIP_PROD)}>
            <rect x={CX - PROD_W / 2} y={PROD_Y} width={PROD_W} height={PROD_H} rx={7} fill={tint(OK, 14)} stroke={OK} strokeWidth={1.5} pointerEvents="all" />
            <text x={CX} y={PROD_Y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
              {`곱하면 ${RATIOS.map(fmt2).map((v, i) => (i === 0 ? '1' : v)).join(' × ')} ≈ ${PROD.toFixed(4)}`}
            </text>
            <TipMark
              x={CX}
              y={PROD_Y + 19}
              text={`곱하면 ${RATIOS.map(fmt2).map((v, i) => (i === 0 ? '1' : v)).join(' × ')} ≈ ${PROD.toFixed(4)}`}
              bold
            />
          </g>

          <g {...tipProps(TIP_NOTE2)}>
            <text x={CX} y={B_NOTE_Y} textAnchor="middle" className={s.ts}>
              조각은 학습 글에 흔히 나와서 세어 볼 수 있습니다
            </text>
            <TipMark x={CX} y={B_NOTE_Y} text="조각은 학습 글에 흔히 나와서 세어 볼 수 있습니다" size={11.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
