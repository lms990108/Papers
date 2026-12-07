import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 세 단어(좋다, 훌륭하다, 책상)를 번호, 원-핫, 임베딩으로 바꿔 놓고, 쌍마다 "가까운 정도"가 어떻게 나오는지 비교하는 정적 그림.
// 사전은 5개짜리 장난감: 0 오늘, 1 날씨, 2 좋다, 3 책상, 4 훌륭하다. 임베딩 값은 본문과 같다(좋다 [1, 0.2], 훌륭하다 [0.9, 0.3], 책상 [0.1, 1]).
// 좌표: viewBox 460 x 380. 위 표 y 8~152, 아래 쌍 비교 표 y 160~300, 요약 글 y 324~364.

const W = 460;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const DICT = ['오늘', '날씨', '좋다', '책상', '훌륭하다'];
const WORDS = [
  {w: '좋다', id: 2, v: ['1', '0.2'], c: 'var(--va)'},
  {w: '훌륭하다', id: 4, v: ['0.9', '0.3'], c: 'var(--vok)'},
  {w: '책상', id: 3, v: ['0.1', '1'], c: 'var(--vb)'},
];
// 쌍: [i, j, 번호 차이, 원-핫 거리, 코사인]
const PAIRS = [
  [0, 1, 2, '1.41', '0.99'],
  [0, 2, 1, '1.41', '0.29'],
  [1, 2, 1, '1.41', '0.41'],
];

// 위 표 가로 배치
const WORD_X = 14;
const WORD_W = 84;
const ID_CX = 134;
const ID_W = 40;
const OH_X = 176;
const OH_W = 22;
const OH_STEP = 24;
const EM_X = 318;
const EM_W = 44;
const EM_STEP = 48;
const EM_CX = EM_X + EM_STEP - 2; // 임베딩 열 가운데
const OH_CX = OH_X + (OH_STEP * DICT.length - 2) / 2;

// 위 표 세로 배치
const HEAD_Y = 20;
const IDX_Y = 41;
const ROW_Y = 50;
const ROW_STEP = 34;
const CELL_H = 28;
const TOP_END = ROW_Y + ROW_STEP * WORDS.length;

// 아래 쌍 표
const PT_TITLE_Y = TOP_END + 22;
const PH_Y = PT_TITLE_Y + 10;
const PH_H = 28;
const PR_Y = PH_Y + PH_H + 4;
const PR_STEP = 28;
const PR_H = 24;
const P_LAB_X = 14;
const P_LAB_W = 150;
const P_COL_X = [168, 244, 320];
const P_COL_W = 72;
const PAIR_END = PR_Y + PR_STEP * PAIRS.length;
const SUM_Y = PAIR_END + 24;
const SUM_STEP = 20;
const H = SUM_Y + SUM_STEP * 2 + 14;

const TIP_H_ID = '① 번호: token마다 붙인 번호입니다. 사전에서 줄 세운 순서일 뿐이라 번호가 가깝다고 뜻이 가깝지는 않습니다.';
const TIP_H_OH = '② 원-핫: 자기 번호 칸만 1이고 나머지는 모두 0인 벡터입니다. 사전이 5개라 5칸이고, 사전이 10만 개이면 10만 칸입니다.';
const TIP_H_EM = '③ 임베딩: 뜻이 비슷한 말이 가까운 벡터가 되도록 학습한 짧은 벡터입니다. 여기서는 2칸이고, 실제로는 수백에서 수천 칸입니다.';
const TIP_H_WORD = '같은 세 단어를 세 가지 방식으로 바꿔 놓았습니다. 좋다와 훌륭하다는 뜻이 비슷하고, 책상은 관련이 없습니다.';
const TIP_IDX = '사전의 번호입니다. 0 오늘, 1 날씨, 2 좋다, 3 책상, 4 훌륭하다 순으로 사전이 정해져 있다고 둡니다.';
const tipWord = (w, id) => `${w}: 사전의 ${id}번 항목입니다.`;
const tipId = (w, id) => `${w}의 번호는 ${id}입니다. 이름표라서 번호끼리 더하거나 비교해도 뜻은 나오지 않습니다.`;
const tipOH = (w, id) => `${w}의 원-핫 벡터입니다. 사전의 ${id}번 칸만 1이고 나머지 4칸은 0입니다.`;
const tipEM = (w, v) => `${w}의 임베딩 벡터 [${v[0]}, ${v[1]}]입니다. 칸 하나가 숫자 하나이고, 이 값은 학습으로 정해집니다(장난감 값).`;
const TIP_P_TITLE = '위 표의 세 단어를 두 개씩 짝지어, 방식마다 "가까운 정도"가 어떻게 나오는지 비교합니다.';
const TIP_P_PAIR = '비교하는 두 단어입니다.';
const TIP_P_ID = '번호 차이: 두 번호를 뺀 값의 크기입니다. 값이 작을수록 가까워 보이지만, 번호는 이름표라서 뜻과 상관없습니다.';
const TIP_P_OH = '원-핫 거리: 두 원-핫 벡터 사이의 직선 거리입니다. 1이 서로 다른 칸에 있어서 어떤 쌍이든 같은 값 √2 ≈ 1.41이 됩니다.';
const TIP_P_EM = '코사인: 두 벡터가 가리키는 방향이 같은 정도입니다. 1에 가까울수록 비슷하고 0이면 관련이 없습니다. 자세한 계산은 코사인 유사도 문서에 있습니다.';
const tipPairLab = (a, b) => `${a}와 ${b}를 비교한 줄입니다.`;
const tipPairId = (a, b, d) => `${a}와 ${b}의 번호 차이는 ${d}입니다.${d === 1 ? ' 작은 값이라 가깝다고 읽기 쉽지만 우연한 번호일 뿐입니다.' : ' 번호는 순서를 붙인 것일 뿐입니다.'}`;
const tipPairOH = (a, b) => `${a}와 ${b}의 원-핫 거리는 √2 ≈ 1.41입니다. 사전 속 다른 어떤 단어와도 같은 거리라서 뜻의 차이를 담지 못합니다.`;
const tipPairEM = (a, b, c) => `${a}와 ${b}의 코사인은 ${c}입니다. ${Number(c) > 0.9 ? '거의 같은 방향이라 뜻이 비슷하다는 신호입니다.' : '방향이 많이 달라 뜻이 멀다는 신호입니다.'}`;

// 글자 가운데 정렬 상자: tip이 있으면 상자 전체가 hover 대상이고 글자 밑에 점선이 붙는다.
function Cell({x, y, w, h, label, fill = 'none', stroke = LINE, sw = 1, bold = false, textFill = BASE, tip, size = 13}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      <text x={x + w / 2} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fill: textFill, fontWeight: bold ? 700 : 500, fontSize: size, fontVariantNumeric: 'tabular-nums'}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + h / 2 + 4.5} text={label} size={size} bold={bold} dy={3} />
    </g>
  );
}

function Head({cx, y, label, tip, w}) {
  return (
    <g {...tip}>
      <rect x={cx - w / 2} y={y - 14} width={w} height={20} fill="none" pointerEvents="all" />
      <text x={cx} y={y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={cx} y={y} text={label} bold />
    </g>
  );
}

export default function EmbeddingSituation() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="같은 세 단어를 번호, 원-핫, 임베딩으로 바꿔 비교하기"
      caption="사전은 단어 5개짜리 장난감이고, 임베딩은 2칸짜리 장난감 값입니다. 원-핫은 어떤 쌍이든 똑같이 멀고, 번호는 뜻과 상관없이 가깝거나 멀어 보입니다. 임베딩은 뜻이 비슷한 좋다와 훌륭하다가 가깝습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="좋다, 훌륭하다, 책상 세 단어를 세 가지 방식으로 나타낸 표다. 번호는 좋다 2, 훌륭하다 4, 책상 3이다. 원-핫은 사전 5칸 중 자기 번호 칸만 1이다. 임베딩은 좋다 1과 0.2, 훌륭하다 0.9와 0.3, 책상 0.1과 1이다. 아래 표는 쌍마다 번호 차이, 원-핫 거리, 코사인을 보여 준다. 좋다와 훌륭하다는 번호 차이 2, 원-핫 거리 1.41, 코사인 0.99이다. 좋다와 책상은 번호 차이 1, 원-핫 거리 1.41, 코사인 0.29이다. 훌륭하다와 책상은 번호 차이 1, 원-핫 거리 1.41, 코사인 0.41이다. 원-핫 거리는 모든 쌍이 같다."
        >
          {/* ---------- 위: 단어마다 세 가지 모습 ---------- */}
          <Head cx={WORD_X + WORD_W / 2} y={HEAD_Y} label="단어" w={60} tip={tipProps(TIP_H_WORD)} />
          <Head cx={ID_CX} y={HEAD_Y} label="① 번호" w={70} tip={tipProps(TIP_H_ID)} />
          <Head cx={OH_CX} y={HEAD_Y} label="② 원-핫 (5칸)" w={110} tip={tipProps(TIP_H_OH)} />
          <Head cx={EM_CX} y={HEAD_Y} label="③ 임베딩 (2칸)" w={110} tip={tipProps(TIP_H_EM)} />

          {/* 원-핫 칸의 사전 번호 */}
          <g {...tipProps(TIP_IDX)}>
            <rect x={OH_X} y={IDX_Y - 11} width={OH_STEP * DICT.length - 2} height={14} fill="none" pointerEvents="all" />
            {DICT.map((_, k) => (
              <text key={`ix-${k}`} x={OH_X + k * OH_STEP + OH_W / 2} y={IDX_Y} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {k}
              </text>
            ))}
          </g>

          {WORDS.map((it, r) => {
            const y = ROW_Y + r * ROW_STEP;
            return (
              <g key={`row-${it.w}`}>
                <Cell x={WORD_X} y={y} w={WORD_W} h={CELL_H} label={it.w} fill={tint(it.c, 22)} stroke={it.c} sw={1.5} bold tip={tipProps(tipWord(it.w, it.id))} />
                <Cell x={ID_CX - ID_W / 2} y={y} w={ID_W} h={CELL_H} label={String(it.id)} stroke={MUTED} tip={tipProps(tipId(it.w, it.id))} />
                <g {...tipProps(tipOH(it.w, it.id))}>
                  {DICT.map((_, k) => {
                    const on = k === it.id;
                    return (
                      <g key={`oh-${it.w}-${k}`}>
                        <rect x={OH_X + k * OH_STEP} y={y} width={OH_W} height={CELL_H} rx={4} fill={on ? tint(it.c, 30) : 'none'} stroke={on ? it.c : LINE} strokeWidth={on ? 1.5 : 1} pointerEvents="all" />
                        <text x={OH_X + k * OH_STEP + OH_W / 2} y={y + CELL_H / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: on ? 700 : 400, fill: on ? BASE : MUTED}}>
                          {on ? 1 : 0}
                        </text>
                      </g>
                    );
                  })}
                </g>
                <g {...tipProps(tipEM(it.w, it.v))}>
                  {it.v.map((val, k) => (
                    <g key={`em-${it.w}-${k}`}>
                      <rect x={EM_X + k * EM_STEP} y={y} width={EM_W} height={CELL_H} rx={5} fill={tint(it.c, 14)} stroke={it.c} strokeWidth={1.5} pointerEvents="all" />
                      <text x={EM_X + k * EM_STEP + EM_W / 2} y={y + CELL_H / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontVariantNumeric: 'tabular-nums'}}>
                        {val}
                      </text>
                    </g>
                  ))}
                </g>
              </g>
            );
          })}

          <line x1={14} y1={TOP_END + 2} x2={W - 14} y2={TOP_END + 2} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 쌍마다 가까운 정도 ---------- */}
          <g {...tipProps(TIP_P_TITLE)}>
            <rect x={14} y={PT_TITLE_Y - 14} width={140} height={20} fill="none" pointerEvents="all" />
            <text x={14} y={PT_TITLE_Y} className={s.t} style={{fontWeight: 700}}>
              두 단어를 비교하면
            </text>
            <TipMark x={14} y={PT_TITLE_Y} text="두 단어를 비교하면" bold anchor="start" />
          </g>

          <Cell x={P_LAB_X} y={PH_Y} w={P_LAB_W} h={PH_H} label="쌍" fill="var(--ifm-color-emphasis-100)" bold tip={tipProps(TIP_P_PAIR)} />
          {[
            ['번호 차이', TIP_P_ID],
            ['원-핫 거리', TIP_P_OH],
            ['코사인', TIP_P_EM],
          ].map(([label, tip], k) => (
            <Cell key={`ph-${label}`} x={P_COL_X[k]} y={PH_Y} w={P_COL_W} h={PH_H} label={label} fill="var(--ifm-color-emphasis-100)" bold size={12.5} tip={tipProps(tip)} />
          ))}

          {PAIRS.map(([i, j, d, oh, cs], r) => {
            const y = PR_Y + r * PR_STEP;
            const a = WORDS[i];
            const b = WORDS[j];
            const labW = a.w.length * 12.7 + b.w.length * 12.7 + 22;
            const lx = P_LAB_X + (P_LAB_W - labW) / 2;
            const idBad = d === 1;
            const cosHi = Number(cs) > 0.9;
            return (
              <g key={`pair-${a.w}-${b.w}`}>
                <g {...tipProps(tipPairLab(a.w, b.w))}>
                  <rect x={P_LAB_X} y={y} width={P_LAB_W} height={PR_H} rx={6} fill="none" stroke={LINE} pointerEvents="all" />
                  <text x={P_LAB_X + P_LAB_W / 2} y={y + 16.5} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                    <tspan style={{fill: a.c}}>{a.w}</tspan>
                    <tspan style={{fill: MUTED}}>{' – '}</tspan>
                    <tspan style={{fill: b.c}}>{b.w}</tspan>
                  </text>
                  <TipMark x={lx} y={y + 16.5} w={labW} anchor="start" dy={3} />
                </g>
                <Cell x={P_COL_X[0]} y={y} w={P_COL_W} h={PR_H} label={String(d)} stroke={idBad ? 'var(--vbad)' : LINE} fill={idBad ? tint('var(--vbad)', 12) : 'none'} bold={idBad} tip={tipProps(tipPairId(a.w, b.w, d))} />
                <Cell x={P_COL_X[1]} y={y} w={P_COL_W} h={PR_H} label={oh} fill="var(--ifm-color-emphasis-100)" tip={tipProps(tipPairOH(a.w, b.w))} />
                <Cell x={P_COL_X[2]} y={y} w={P_COL_W} h={PR_H} label={cs} stroke={cosHi ? 'var(--vok)' : LINE} fill={cosHi ? tint('var(--vok)', 16) : 'none'} bold={cosHi} tip={tipProps(tipPairEM(a.w, b.w, cs))} />
              </g>
            );
          })}

          {/* 한 줄 요약 */}
          {[
            '번호: 책상이 더 가까워 보이지만 우연한 번호입니다',
            '원-핫: 어떤 쌍이든 똑같이 멉니다',
            '임베딩: 뜻이 비슷한 쌍이 가깝습니다',
          ].map((t, k) => (
            <text key={`sum-${k}`} x={P_LAB_X} y={SUM_Y + k * SUM_STEP} className={s.ts}>
              {t}
            </text>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
