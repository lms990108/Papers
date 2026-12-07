import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 문장을 두 방식으로 읽는 정적 그림.
// 위: 최근 3개 token의 벡터를 이어 붙여 신경망에 넣으면 범위 밖 단어는 보이지 않고, 범위를 늘리면 입력이 커진다.
// 아래: 순환 신경망은 상태 h를 다음 자리로 넘기며 읽는다. 상태의 띠는 단어별 몫(설명용 예: 새 단어 0.4, 이전 몫은 0.6배).
// 좌표: viewBox 460 x 360.

const W = 460;
const H = 360;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TOKS = ['철수가', '영희를', '어제', '도서관에서', '불렀다'];
const TOK_COLOR = ['var(--va)', 'var(--vc)', 'var(--vok)', 'color-mix(in srgb, var(--vb) 45%, var(--vc))', 'var(--vb)'];
const WINDOW = 3;

// 상태가 들고 있는 단어별 몫: 새 단어 0.4, 이전 몫은 0.6배
const NEW_SHARE = 0.4;
const KEEP = 0.6;
const SHARES = [];
TOKS.forEach((_, i) => {
  SHARES.push(i === 0 ? [1] : [...SHARES[i - 1].map((p) => p * KEEP), NEW_SHARE]);
});
const pct = (x) => `${Math.round(x * 100)}%`;
const FIRST_END = SHARES[TOKS.length - 1][0]; // 마지막 상태에 남은 첫 단어의 몫

const BOX_H = 28;
const CHIP_W = 76;
const STEP = 88;
const CHIP_CX = TOKS.map((_, i) => CX + (i - 2) * STEP); // 54, 142, 230, 318, 406
const N = TOKS.length;
const WIN_FROM = N - WINDOW; // 범위 안 첫 단어 번호

// 위 패널
const T_HEAD_Y = 20;
const T_CHIP_Y = 34;
const BR_PAD = 6;
const BR_X = CHIP_CX[WIN_FROM] - CHIP_W / 2 - BR_PAD;
const BR_W = CHIP_CX[N - 1] + CHIP_W / 2 + BR_PAD - BR_X;
const BR_CX = BR_X + BR_W / 2;
const BR_Y = T_CHIP_Y - 5;
const BR_H = BOX_H + 10;
const OUT_LABEL_Y = 86;
const NN_Y = 98;
const NN_W = 200;
const T_NOTE_Y = 148;
const DIV_Y = 162;

// 아래 패널
const B_HEAD_Y = 184;
const B_CHIP_Y = 198;
const ST_Y = 250;
const ST_W = 68;
const ST_H = 46;
const ST_PAD = 6;
const STRIP_H = 14;
const STRIP_DY = 24;
const SHARE_LABEL_Y = 312;
const B_NOTE1_Y = 332;
const B_NOTE2_Y = 350;

const TIP_TOP_HEAD = '순서를 살리는 쉬운 방법입니다. 최근 단어 3개의 벡터를 한 줄로 이어 붙여 신경망에 한 번에 넣습니다.';
const TIP_OUT_CHIP = '범위 밖 단어입니다. 마지막 단어 "불렀다"를 읽는 시점에는 이 단어가 입력에 들어가지 않습니다.';
const TIP_IN_CHIP = '범위 안 단어입니다. 단어 벡터가 100칸이면 이런 단어 3개를 이어 붙인 입력은 300칸입니다.';
const TIP_BRACKET = '신경망이 한 번에 보는 범위입니다. 여기서는 최근 3개로 정했습니다.';
const TIP_OUT_LABEL = '"철수가"와 "영희를"이 범위 밖이라 누가 누구를 불렀는지 신경망이 알 수 없습니다. 주어와 목적어를 바꾼 문장과도 구별하지 못합니다.';
const TIP_NN = '이어 붙인 300칸(100칸 × 3)을 받는 신경망입니다. 범위를 10개로 늘리면 입력이 1,000칸이 되어 파라미터도 그만큼 늘어납니다.';
const TIP_T_NOTE = '범위를 늘리면 더 먼 단어를 볼 수 있지만 입력 칸 수와 파라미터가 늘어납니다. 그래도 범위 밖은 여전히 보이지 않습니다.';
const TIP_BOT_HEAD = '단어를 한 번에 하나씩 읽고, 지금까지 읽은 내용의 요약(상태 h)을 다음 자리로 넘기는 방식입니다.';
const TIP_B_CHIP = '다음에 읽을 단어입니다. 왼쪽부터 한 번에 하나씩 읽습니다.';
const tipState = (i) => {
  const tail = ' 띠는 상태에 남은 단어별 몫입니다(설명용 예).';
  if (i === 0) return `h1: "${TOKS[0]}"만 읽은 상태입니다. 지금까지 읽은 내용을 숫자 묶음 하나(벡터)에 담습니다.${tail}`;
  if (i === N - 1) return `h${N}: 다섯 단어를 모두 읽은 상태입니다. "${TOKS[0]}"의 몫이 ${pct(FIRST_END)}로 줄었지만 남아 있어서, 정해진 범위 없이 앞 단어의 흔적이 이어집니다.${tail}`;
  return `h${i + 1}: 앞 상태 h${i}에 "${TOKS[i]}"를 더해 갱신한 상태입니다. 칸 수는 그대로이고 앞 단어의 몫은 줄어듭니다.${tail}`;
};
const TIP_SHARE = `마지막 상태 h${N}에 남은 "${TOKS[0]}"의 몫입니다(설명용 예). 상태 하나에 계속 덮어쓰므로 앞 단어일수록 몫이 줄어듭니다.`;
const TIP_B_NOTE1 = '매 자리에서 같은 가중치를 되풀이해 쓰므로 문장이 길어도 파라미터 수가 같습니다. 이를 가중치 공유라고 합니다.';
const TIP_B_NOTE2 = '띠의 색은 입력 단어의 색과 같고 폭이 몫입니다. 새 단어가 0.4, 이전 몫은 0.6배로 줄어든다고 둔 예입니다.';

// tip: tipProps(...)가 돌려준 props
function Chip({cx, y, label, color, dim, tip}) {
  return (
    <g opacity={dim ? 0.55 : 1} {...tip}>
      <rect
        x={cx - CHIP_W / 2}
        y={y}
        width={CHIP_W}
        height={BOX_H}
        rx={7}
        fill={dim ? 'none' : tint(color, 24)}
        stroke={dim ? MUTED : color}
        strokeWidth={1.5}
        strokeDasharray={dim ? '4 3' : undefined}
        pointerEvents="all"
      />
      <text x={cx} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 500}}>
        {label}
      </text>
      <TipMark x={cx} y={y + 19} text={label} />
    </g>
  );
}

export default function ConcatVsState() {
  const {tipProps, tipLayer} = useSvgTip();
  const stripW = ST_W - ST_PAD * 2;
  const lastX = CHIP_CX[N - 1];

  return (
    <Viz
      title="최근 token만 이어 붙일 때와 상태를 넘길 때"
      caption="위: 최근 3개 단어의 벡터만 이어 붙이면 범위 밖의 철수가와 영희를은 불렀다를 읽을 때 보이지 않고, 범위를 늘리면 입력이 그만큼 커집니다. 아래: 순환 신경망은 한 단어씩 읽으며 상태 h를 다음 자리로 넘기므로 입력 크기가 고정이고 범위 제한이 없지만, 앞 단어의 몫은 점점 줄어듭니다. 띠의 몫은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 문장 철수가 영희를 어제 도서관에서 불렀다에서 최근 3개 단어 어제, 도서관에서, 불렀다만 이어 붙여 300칸 입력으로 신경망에 넣는 모습이다. 앞의 철수가와 영희를은 범위 밖이라 보이지 않는다. 아래 그림은 순환 신경망이 같은 문장을 한 단어씩 읽으며 상태 h1부터 h5까지 넘기는 모습이다. 상태마다 색 띠로 단어별 몫을 나타내며 마지막 상태 h5에서 철수가의 몫은 13퍼센트로 줄지만 남아 있다."
        >
          <defs>
            <marker id="cvsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 최근 3개 이어 붙이기 ---------- */}
          <g {...tipProps(TIP_TOP_HEAD)}>
            <text x={CX} y={T_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              최근 3개만 이어 붙이기
            </text>
            <TipMark x={CX} y={T_HEAD_Y} text="최근 3개만 이어 붙이기" bold />
          </g>

          {TOKS.map((t, i) => (
            <Chip key={`tc-${t}`} cx={CHIP_CX[i]} y={T_CHIP_Y} label={t} color={TOK_COLOR[i]} dim={i < WIN_FROM} tip={tipProps(i < WIN_FROM ? TIP_OUT_CHIP : TIP_IN_CHIP)} />
          ))}
          <g {...tipProps(TIP_BRACKET)}>
            <rect x={BR_X} y={BR_Y} width={BR_W} height={BR_H} rx={9} fill="none" stroke={CA} strokeWidth={1.5} strokeDasharray="5 3" pointerEvents="stroke" />
          </g>

          <g {...tipProps(TIP_OUT_LABEL)}>
            <text x={(CHIP_CX[0] + CHIP_CX[WIN_FROM - 1]) / 2} y={OUT_LABEL_Y} textAnchor="middle" className={s.ts}>
              범위 밖이라 안 보임
            </text>
            <TipMark x={(CHIP_CX[0] + CHIP_CX[WIN_FROM - 1]) / 2} y={OUT_LABEL_Y} text="범위 밖이라 안 보임" size={11.5} />
          </g>

          <line x1={BR_CX} y1={BR_Y + BR_H + 2} x2={BR_CX} y2={NN_Y - 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#cvsArrow)" />
          <g {...tipProps(TIP_NN)}>
            <rect x={BR_CX - NN_W / 2} y={NN_Y} width={NN_W} height={BOX_H} rx={7} fill={SURF} stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={BR_CX} y={NN_Y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 500}}>
              신경망 (입력 300칸)
            </text>
            <TipMark x={BR_CX} y={NN_Y + 19} text="신경망 (입력 300칸)" />
          </g>

          <g {...tipProps(TIP_T_NOTE)}>
            <text x={CX} y={T_NOTE_Y} textAnchor="middle" className={s.ts}>
              범위를 10개로 늘리면 입력은 1,000칸이 됩니다
            </text>
            <TipMark x={CX} y={T_NOTE_Y} text="범위를 10개로 늘리면 입력은 1,000칸이 됩니다" size={11.5} />
          </g>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 상태를 넘기며 읽기 ---------- */}
          <g {...tipProps(TIP_BOT_HEAD)}>
            <text x={CX} y={B_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              상태를 넘기며 읽기 (순환 신경망)
            </text>
            <TipMark x={CX} y={B_HEAD_Y} text="상태를 넘기며 읽기 (순환 신경망)" bold />
          </g>

          {CHIP_CX.map((x, i) => (
            <line key={`bi-${i}`} x1={x} y1={B_CHIP_Y + BOX_H + 1} x2={x} y2={ST_Y - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#cvsArrow)" />
          ))}
          {CHIP_CX.slice(0, N - 1).map((x, i) => (
            <line
              key={`hh-${i}`}
              x1={x + ST_W / 2 + 1}
              y1={ST_Y + ST_H / 2}
              x2={CHIP_CX[i + 1] - ST_W / 2 - 1}
              y2={ST_Y + ST_H / 2}
              stroke={MUTED}
              strokeWidth={1.5}
              markerEnd="url(#cvsArrow)"
            />
          ))}
          {TOKS.map((t, i) => (
            <Chip key={`bc-${t}`} cx={CHIP_CX[i]} y={B_CHIP_Y} label={t} color={TOK_COLOR[i]} tip={tipProps(TIP_B_CHIP)} />
          ))}

          {CHIP_CX.map((x, i) => {
            const x0 = x - ST_W / 2;
            const isLast = i === N - 1;
            let acc = 0;
            return (
              <g key={`st-${i}`} {...tipProps(tipState(i))}>
                <rect
                  x={x0}
                  y={ST_Y}
                  width={ST_W}
                  height={ST_H}
                  rx={8}
                  fill={isLast ? 'var(--ifm-color-emphasis-200)' : SURF}
                  stroke={isLast ? MUTED : LINE}
                  strokeWidth={isLast ? 3 : 1.5}
                />
                <text x={x0 + 8} y={ST_Y + 16} className={s.t} style={{fontWeight: 700}}>
                  {`h${i + 1}`}
                </text>
                <TipMark x={x0 + 8} y={ST_Y + 16} text={`h${i + 1}`} bold anchor="start" />
                {SHARES[i].map((p, j) => {
                  const sx = x0 + ST_PAD + acc * stripW;
                  acc += p;
                  return <rect key={`sg-${i}-${j}`} x={sx} y={ST_Y + STRIP_DY} width={p * stripW} height={STRIP_H} fill={TOK_COLOR[j]} />;
                })}
                <rect x={x0 + ST_PAD} y={ST_Y + STRIP_DY} width={stripW} height={STRIP_H} fill="none" stroke={SURF} strokeWidth={1} />
              </g>
            );
          })}

          <g {...tipProps(TIP_SHARE)}>
            <text x={lastX} y={SHARE_LABEL_Y - 4} textAnchor="middle" className={s.ts} style={{fill: TOK_COLOR[0], fontWeight: 600}}>
              {`${TOKS[0]} ${pct(FIRST_END)}`}
            </text>
            <TipMark x={lastX} y={SHARE_LABEL_Y - 4} text={`${TOKS[0]} ${pct(FIRST_END)}`} size={11.5} bold />
          </g>

          <g {...tipProps(TIP_B_NOTE1)}>
            <text x={CX} y={B_NOTE1_Y} textAnchor="middle" className={s.ts}>
              매 자리에서 같은 가중치를 쓰고, 상태 크기는 그대로
            </text>
            <TipMark x={CX} y={B_NOTE1_Y} text="매 자리에서 같은 가중치를 쓰고, 상태 크기는 그대로" size={11.5} />
          </g>
          <g {...tipProps(TIP_B_NOTE2)}>
            <text x={CX} y={B_NOTE2_Y} textAnchor="middle" className={s.ts}>
              띠의 색은 상태에 남은 단어별 몫입니다(예)
            </text>
            <TipMark x={CX} y={B_NOTE2_Y} text="띠의 색은 상태에 남은 단어별 몫입니다(예)" size={11.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
