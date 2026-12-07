import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark, textWidth} from '../../SvgTip';

// 전처리가 풀려는 두 문제를 보여 주는 정적 그림.
// 위·가운데: 띄어쓰기로만 자르면 '환불을'과 '환불'이 다른 단어라 안 맞고, 조사·어미를 떼면 같은 모양이 되어 맞는다.
// 아래: 세 문장 모두에 있는 '는'은 문장을 가르지 못한다.
// 색: 짝이 되는 단어는 같은 색(환불 파랑, 받 보라), 안 맞음은 빨강, 맞음은 초록, 어디에나 나오는 말은 주황(--vb).
// 좌표: viewBox 460 x 424. 머리글 y 20, 위 단계 y 32~130, 가운데 단계 y 162~272, 구분선 y 290, 아래 단계 y 312~414.

const W = 460;
const H = 424;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CC = 'var(--vc)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CHIP_H = 26;
const CHIP_PAD = 20;
const CHIP_GAP = 8;
const CHIP_X0 = 58;
const LABEL_X = 14;

// 세로 위치
const HEAD1_Y = 20;
const A_DOC_Y = 32;
const A_Q_Y = 104;
const HEAD2_Y = 162;
const B_DOC_Y = 174;
const B_Q_Y = 246;
const DIV_Y = 290;
const HEAD3_Y = 312;
const S_Y = [324, 356, 388];
const NOTE_X = 250;

// 문서와 질문의 단어. stem은 조사·어미를 뗀 뒤 남는 부분
const DOC = [
  {w: '환불을', stem: '환불', color: CA},
  {w: '받으려면', stem: '받', color: CC},
];
const QRY = [
  {w: '환불', stem: '환불', color: CA},
  {w: '받는', stem: '받', color: CC},
  {w: '방법', stem: '방법', color: null},
];
const PAIRS = [
  [0, 0],
  [1, 1],
];

// 아래 단계의 세 문장
const SENTS = [
  ['날씨', '는', '나쁘다'],
  ['연기', '는', '훌륭하다'],
  ['배터리', '는', '오래간다'],
];
const STOP = '는';

const layoutRow = (words) => {
  let x = CHIP_X0;
  return words.map((o) => {
    const w = textWidth(o.w, 13) + CHIP_PAD;
    const r = {x, w, cx: x + w / 2};
    x += w + CHIP_GAP;
    return r;
  });
};

// hover 설명
const TIP_DOC_LABEL = '검색할 문서에 적힌 문장입니다(예).';
const TIP_Q_LABEL = '검색하는 사람이 입력한 질문입니다(예).';
const tipDocA = (w) => `문서에 있는 '${w}'입니다. 띄어쓰기로만 자르면 조사나 어미가 붙은 채로 한 단어가 됩니다.`;
const tipQA = (w) =>
  w === '방법'
    ? "질문에만 있는 단어입니다. 문서에는 같은 말이 없어서 짝이 없는 것이 맞습니다."
    : `질문에 있는 '${w}'입니다. 띄어쓰기로만 자르면 어미가 붙은 채로 한 단어가 됩니다.`;
const tipCut = (w, stem) => `'${w}'의 끝부분(${w.slice(stem.length)})을 떼고 '${stem}'만 남겼습니다. 줄이 그어진 흐린 글자가 떼어 낸 부분입니다.`;
const tipKeep = (w) => `'${w}'는 그대로 둡니다. 문서에는 같은 말이 없어서 짝이 없는 것이 맞습니다.`;
const TIP_NO = (a, b) => `'${a}'와 '${b}'는 글자가 달라서 서로 다른 단어로 셉니다. 사람에게는 같은 말인데 키워드가 맞지 않습니다.`;
const TIP_YES = (a) => `둘 다 '${a}'가 되어 같은 단어로 셉니다. 키워드가 맞습니다.`;
const TIP_NOTE_A = '질문의 단어 환불, 받는, 방법 가운데 문서의 단어와 글자가 같은 것이 하나도 없습니다.';
const TIP_NOTE_B = '환불과 받이 문서의 단어와 같아졌습니다. 방법은 문서에 없는 말이라 맞지 않는 것이 맞습니다.';
const tipSentLabel = (i) => `${i + 1}번째 문장을 단어로 나눈 것입니다(예).`;
const TIP_STOP = "'는'은 이 세 문장 어디에나 있습니다. 단어 주머니에서 모든 문장에 같은 횟수로 더해지므로 문장을 가르는 정보가 없습니다.";
const TIP_CONTENT = '이 문장에만 나오는 단어라 어떤 문장인지 가르는 정보가 있습니다.';
const TIP_NOTE_C = "세 문장 모두에 나오는 말은 어느 문장인지 가르지 못해서 지웁니다. 이런 말을 불용어라고 합니다.";

function Chip({x, y, w, label, stem, fill, stroke, dash, sw = 1.5, tip}) {
  const cx = x + w / 2;
  const cut = stem && stem.length < label.length;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={CHIP_H} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      <text x={cx} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 500}}>
        {cut ? (
          <>
            <tspan>{stem}</tspan>
            <tspan style={{fill: MUTED, textDecoration: 'line-through'}} opacity={0.7}>
              {label.slice(stem.length)}
            </tspan>
          </>
        ) : (
          label
        )}
      </text>
      <TipMark x={cx} y={y + 18} text={label} />
    </g>
  );
}

function Marker({cx, cy, ok, tip}) {
  const c = ok ? OK : BAD;
  return (
    <g {...tip}>
      <circle cx={cx} cy={cy} r={9} fill={SURF} stroke={c} strokeWidth={1.5} />
      {ok ? (
        <path d={`M${cx - 3.8} ${cy + 0.3} L${cx - 1} ${cy + 3.4} L${cx + 4} ${cy - 3.4}`} fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d={`M${cx - 3.3} ${cy - 3.3} L${cx + 3.3} ${cy + 3.3} M${cx + 3.3} ${cy - 3.3} L${cx - 3.3} ${cy + 3.3}`} fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
      )}
    </g>
  );
}

export default function PreprocessProblem() {
  const {tipProps, tipLayer} = useSvgTip();
  const docPos = layoutRow(DOC);
  const qPos = layoutRow(QRY);

  // 한 단계(문서 줄, 질문 줄, 연결선)를 그린다. after가 참이면 조사·어미를 뗀 뒤의 모습이다.
  const stage = (dy, qy, after) => (
    <g>
      <text x={LABEL_X} y={dy + 18} className={s.ts}>
        <tspan>문서</tspan>
      </text>
      <rect x={LABEL_X - 4} y={dy} width={38} height={CHIP_H} fill="none" pointerEvents="all" {...tipProps(TIP_DOC_LABEL)} />
      <text x={LABEL_X} y={qy + 18} className={s.ts}>
        질문
      </text>
      <rect x={LABEL_X - 4} y={qy} width={38} height={CHIP_H} fill="none" pointerEvents="all" {...tipProps(TIP_Q_LABEL)} />

      {PAIRS.map(([di, qi]) => {
        const d = docPos[di];
        const q = qPos[qi];
        const color = DOC[di].color;
        const x1 = d.cx;
        const y1 = dy + CHIP_H;
        const x2 = q.cx;
        const y2 = qy;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const tip = after ? tipProps(TIP_YES(DOC[di].stem)) : tipProps(TIP_NO(DOC[di].w, QRY[qi].w));
        return (
          <g key={`pair-${di}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={after ? color : BAD} strokeWidth={after ? 2 : 1.5} strokeDasharray={after ? undefined : '5 4'} />
            <Marker cx={mx} cy={my} ok={after} tip={tip} />
          </g>
        );
      })}

      {DOC.map((o, i) => {
        const p = docPos[i];
        return after ? (
          <Chip key={`d-${o.w}`} x={p.x} y={dy} w={p.w} label={o.w} stem={o.stem} fill={tint(o.color, 24)} stroke={o.color} tip={tipProps(tipCut(o.w, o.stem))} />
        ) : (
          <Chip key={`d-${o.w}`} x={p.x} y={dy} w={p.w} label={o.w} fill={SURF} stroke={MUTED} tip={tipProps(tipDocA(o.w))} />
        );
      })}
      {QRY.map((o, i) => {
        const p = qPos[i];
        if (after) {
          return o.color ? (
            <Chip key={`q-${o.w}`} x={p.x} y={qy} w={p.w} label={o.w} stem={o.stem} fill={tint(o.color, 24)} stroke={o.color} tip={tipProps(tipCut(o.w, o.stem))} />
          ) : (
            <Chip key={`q-${o.w}`} x={p.x} y={qy} w={p.w} label={o.w} fill="none" stroke={MUTED} dash="4 3" sw={1} tip={tipProps(tipKeep(o.w))} />
          );
        }
        return (
          <Chip
            key={`q-${o.w}`}
            x={p.x}
            y={qy}
            w={p.w}
            label={o.w}
            fill={o.color ? SURF : 'none'}
            stroke={o.color ? MUTED : MUTED}
            dash={o.color ? undefined : '4 3'}
            sw={o.color ? 1.5 : 1}
            tip={tipProps(tipQA(o.w))}
          />
        );
      })}

      {/* 오른쪽 결과 */}
      <g {...tipProps(after ? TIP_NOTE_B : TIP_NOTE_A)}>
        <rect x={NOTE_X - 6} y={(dy + CHIP_H + qy) / 2 - 22} width={W - NOTE_X - 4} height={44} fill="none" pointerEvents="all" />
        <text x={NOTE_X} y={(dy + CHIP_H + qy) / 2 - 4} className={s.ts}>
          질문의 단어 3개 중
        </text>
        <text x={NOTE_X} y={(dy + CHIP_H + qy) / 2 + 14} className={s.t} style={{fill: after ? OK : BAD, fontWeight: 700}}>
          {after ? '문서와 맞는 것 2개' : '문서와 맞는 것 0개'}
        </text>
        <TipMark x={NOTE_X} y={(dy + CHIP_H + qy) / 2 + 14} text={after ? '문서와 맞는 것 2개' : '문서와 맞는 것 0개'} bold anchor="start" />
      </g>
    </g>
  );

  return (
    <Viz
      title="전처리가 풀려는 두 문제"
      caption="위: 띄어쓰기로만 자르면 같은 말도 모양이 달라 다른 단어로 세어집니다. 가운데: 조사와 어미를 떼면(흐린 글자) 같은 모양이 되어 맞습니다. 아래: 세 문장 모두에 나오는 말은 문장을 가르지 못합니다. 문장은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 문서의 환불을, 받으려면과 질문의 환불, 받는, 방법을 띄어쓰기로만 자르면 어느 단어도 서로 맞지 않는다는 것을 보여 준다. 가운데 그림은 조사와 어미를 떼면 환불과 받이 서로 맞아 질문의 단어 3개 중 2개가 문서와 맞는다는 것을 보여 준다. 아래 그림은 날씨는 나쁘다, 연기는 훌륭하다, 배터리는 오래간다 세 문장 모두에 는이 나와서 문장을 가르는 정보가 없다는 것을 보여 준다."
        >
          <text x={14} y={HEAD1_Y} className={s.t} style={{fontWeight: 700}}>
            ① 띄어쓰기로만 자르면
          </text>
          {stage(A_DOC_Y, A_Q_Y, false)}

          <text x={14} y={HEAD2_Y} className={s.t} style={{fontWeight: 700}}>
            ② 조사와 어미를 떼고 나면
          </text>
          {stage(B_DOC_Y, B_Q_Y, true)}

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <text x={14} y={HEAD3_Y} className={s.t} style={{fontWeight: 700}}>
            ③ 어디에나 나오는 말
          </text>
          {SENTS.map((words, r) => {
            const y = S_Y[r];
            let x = CHIP_X0;
            return (
              <g key={`sent-${r}`}>
                <text x={LABEL_X} y={y + 18} className={s.ts}>
                  {`문장 ${r + 1}`}
                </text>
                <rect x={LABEL_X - 4} y={y} width={42} height={CHIP_H} fill="none" pointerEvents="all" {...tipProps(tipSentLabel(r))} />
                {words.map((w, i) => {
                  const cw = textWidth(w, 13) + CHIP_PAD;
                  const cx0 = x;
                  x += cw + CHIP_GAP;
                  const stop = w === STOP;
                  return (
                    <Chip
                      key={`sw-${r}-${i}`}
                      x={cx0}
                      y={y}
                      w={cw}
                      label={w}
                      fill={stop ? tint(CB, 26) : SURF}
                      stroke={stop ? CB : MUTED}
                      sw={stop ? 2 : 1.5}
                      tip={tipProps(stop ? TIP_STOP : TIP_CONTENT)}
                    />
                  );
                })}
              </g>
            );
          })}
          <g {...tipProps(TIP_NOTE_C)}>
            <rect x={NOTE_X + 14} y={S_Y[0]} width={W - NOTE_X - 18} height={S_Y[2] + CHIP_H - S_Y[0]} fill="none" pointerEvents="all" />
            <text x={NOTE_X + 20} y={S_Y[1] - 10} className={s.ts}>
              {'\'는\'은 세 문장 모두에'}
            </text>
            <text x={NOTE_X + 20} y={S_Y[1] + 6} className={s.ts}>
              나옵니다. 어느 문장인지
            </text>
            <text x={NOTE_X + 20} y={S_Y[1] + 22} className={s.ts}>
              가르지 못해서 지웁니다.
            </text>
            <TipMark x={NOTE_X + 20} y={S_Y[1] + 22} text="가르지 못해서 지웁니다." size={11.5} anchor="start" />
          </g>
          <path d={`M${NOTE_X + 10} ${S_Y[0] + 2} L${NOTE_X + 4} ${S_Y[0] + 2} L${NOTE_X + 4} ${S_Y[2] + CHIP_H - 2} L${NOTE_X + 10} ${S_Y[2] + CHIP_H - 2}`} fill="none" stroke={MUTED} strokeWidth={1.2} pointerEvents="none" />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
