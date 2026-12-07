import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 본문의 계산 예 그대로: W_x = 단위행렬, W_h = 0.5 × 단위행렬, 처음 상태 [0, 0]
const W = 0.5;
const WORDS = [
  {name: '오늘', x: [1, 0]},
  {name: '날씨', x: [0, 1]},
  {name: '좋다', x: [1, 1]},
];
// 폭 440으로 설계해 휴대폰에서도 가로로 밀지 않고 h3까지 한 화면에 들어옵니다.
const COLX = [44, 160, 276, 392];
const HALF = 36;

function run() {
  let h = [0, 0];
  const out = [{a: null, h}];
  WORDS.forEach(({x}) => {
    const a = [W * h[0] + x[0], W * h[1] + x[1]];
    h = [Math.tanh(a[0]), Math.tanh(a[1])];
    out.push({a, h});
  });
  return out;
}
const ST = run();
const L = (v, d = 3) => `[${fmt(v[0], d)}, ${fmt(v[1], d)}]`;
// 표 안에서 벡터가 중간에 줄바꿈되지 않게 공백을 붙입니다.
const Lnb = (v, d = 3) => L(v, d).replace(/ /g, ' ');

// hover 설명
const TIP_COL1 = '상태 h의 첫째 칸입니다. 칸 하나가 숫자 하나이고, 막대 높이가 그 값입니다.';
const TIP_COL2 = '상태 h의 둘째 칸입니다. 첫째 칸과 따로 계산되어 따로 갱신됩니다.';
const TIP_ARROW = '직전 상태에 0.5를 곱해 다음 자리로 넘기는 길입니다. 0.5는 본문 예에서 정한 가중치 W_h입니다.';
const tipState = (i) => {
  if (i === 0) return 'h0: 시작 상태입니다. 아직 아무 token도 읽지 않아 [0, 0]입니다.';
  const h = ST[i].h;
  return `h${i}: "${WORDS[i - 1].name}"까지 읽은 상태입니다. 첫째 칸 ${fmt(h[0], 3)}, 둘째 칸 ${fmt(h[1], 3)}이고, 이 값이 다음 자리로 넘어갑니다.`;
};
const tipWord = (i) => `읽는 순서 ${i + 1}번째 token "${WORDS[i].name}"의 벡터 ${L(WORDS[i].x, 0)}입니다. 직전 상태에 0.5를 곱한 값에 더해집니다.`;

// tip: tipProps(...)가 돌려준 props. 있으면 칸 이름 밑에 점선이 붙는다.
function StateBox({cx, h, label, on, faded, tip, tipCol1, tipCol2}) {
  const base = 118;
  return (
    <g opacity={faded ? 0.25 : 1} {...tip}>
      <rect x={cx - HALF} y={30} width={HALF * 2} height={112} rx={8} fill="none" stroke={on ? 'var(--vb)' : 'var(--ifm-color-emphasis-400)'} strokeWidth={on ? 3 : 1.5} pointerEvents="all" />
      <text x={cx} y={24} textAnchor="middle" className={s.ts}>{label}</text>
      {tip ? <TipMark x={cx} y={24} text={label} size={11.5} /> : null}
      <line x1={cx - 32} y1={base} x2={cx + 32} y2={base} stroke="var(--vgrid)" />
      {h.map((v, i) => {
        const x = cx - 30 + i * 38;
        const hh = Math.abs(v) * 56;
        return (
          <g key={i}>
            <rect x={x} y={v >= 0 ? base - hh : base} width={22} height={hh} fill={i === 0 ? 'var(--va)' : 'var(--vc)'} opacity={0.85} />
            <text x={x + 11} y={v >= 0 ? base - hh - 4 : base + hh + 12} textAnchor="middle" className={s.ts}>{fmt(v, 3)}</text>
          </g>
        );
      })}
      <g {...(tipCol1 || {})}>
        <text x={cx - 19} y={136} textAnchor="middle" className={s.ts}>첫째</text>
        {tipCol1 ? <TipMark x={cx - 19} y={136} text="첫째" size={11.5} dy={3} /> : null}
      </g>
      <g {...(tipCol2 || {})}>
        <text x={cx + 19} y={136} textAnchor="middle" className={s.ts}>둘째</text>
        {tipCol2 ? <TipMark x={cx + 19} y={136} text="둘째" size={11.5} dy={3} /> : null}
      </g>
    </g>
  );
}

export default function RnnUnroll() {
  // 첫 화면은 세 token을 모두 읽은 상태(본문 계산 예의 결과)입니다. 처음으로를 누르면 한 칸씩 따라갈 수 있습니다.
  const [t, setT] = useState(3);
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="시간 순서로 펼친 순환 신경망"
      caption="‘처음으로’를 누른 뒤 ‘다음 token’으로 한 칸씩 읽어 보세요. 상태 h는 직전 상태에 w = 0.5를 곱하고 지금 token을 더한 뒤 tanh로 누른 값입니다. tanh는 값을 -1과 1 사이로 누르는 함수이고, h0은 시작 상태([0, 0])입니다. 파랑이 상태의 첫째 칸, 보라가 둘째 칸입니다. 본문의 계산 예(오늘, 날씨, 좋다)입니다."
    >
      <Controls>
        <Btn onClick={() => setT(Math.min(3, t + 1))}>다음 token</Btn>
        <Btn onClick={() => setT(Math.max(0, t - 1))}>이전</Btn>
        <Btn onClick={() => setT(0)}>처음으로</Btn>
      </Controls>

      <div className={s.tipWrap}>
      <svg viewBox="0 0 440 250" className={s.svg} role="img" aria-label="시작 상태 h0에서 세 token을 차례로 읽으며 상태가 바뀌는 펼친 그림">
        <defs>
          <marker id="rnnArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--ifm-color-emphasis-700)" />
          </marker>
        </defs>
        {ST.map((x, i) => (
          <StateBox key={i} cx={COLX[i]} h={x.h} label={i === 0 ? 'h0 (시작)' : `h${i}`} on={i === t} faded={i > t} tip={tipProps(tipState(i))} tipCol1={tipProps(TIP_COL1)} tipCol2={tipProps(TIP_COL2)} />
        ))}
        {[1, 2, 3].map((i) => (
          <g key={i} opacity={i > t ? 0.25 : 1}>
            <g {...tipProps(TIP_ARROW)}>
              <line x1={COLX[i - 1] + HALF + 2} y1={86} x2={COLX[i] - HALF - 4} y2={86} stroke="var(--ifm-color-emphasis-700)" markerEnd="url(#rnnArrow)" />
              <line x1={COLX[i - 1] + HALF + 2} y1={86} x2={COLX[i] - HALF - 4} y2={86} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
              <text x={(COLX[i - 1] + COLX[i]) / 2} y={78} textAnchor="middle" className={s.ts}>×0.5</text>
              <TipMark x={(COLX[i - 1] + COLX[i]) / 2} y={78} text="×0.5" size={11.5} dy={3} />
            </g>
            <line x1={COLX[i]} y1={200} x2={COLX[i]} y2={150} stroke="var(--ifm-color-emphasis-700)" markerEnd="url(#rnnArrow)" />
            <g {...tipProps(tipWord(i - 1))}>
              <rect x={COLX[i] - HALF} y={202} width={HALF * 2} height={36} rx={6} fill="none" stroke="var(--vb)" strokeWidth={i === t ? 3 : 1.5} pointerEvents="all" />
              <text x={COLX[i]} y={218} textAnchor="middle" className={s.t}>{WORDS[i - 1].name}</text>
              <text x={COLX[i]} y={232} textAnchor="middle" className={s.ts}>{L(WORDS[i - 1].x, 0)}</text>
              <TipMark x={COLX[i]} y={218} text={WORDS[i - 1].name} />
            </g>
          </g>
        ))}
      </svg>
      {tipLayer}
      </div>

      <table className={s.grid}>
        <thead>
          <tr>
            <th style={{padding: '3px 4px'}}>token</th>
            <th style={{padding: '3px 4px'}}>직전 상태 × 0.5 + token = a</th>
            <th style={{padding: '3px 4px'}}>tanh(a) = 상태</th>
          </tr>
        </thead>
        <tbody>
          {ST.slice(1).map((x, i) => {
            const on = i + 1 === t ? s.cellOn : undefined;
            return (
              <tr key={i}>
                <td className={on} style={{padding: '3px 4px', whiteSpace: 'nowrap'}}>{i + 1} {WORDS[i].name}</td>
                <td className={on} style={{padding: '3px 4px'}}>
                  {i + 1 <= t ? `0.5 × ${Lnb(ST[i].h)} + ${Lnb(WORDS[i].x, 0)} = ${Lnb(x.a)}` : '아직 읽지 않음'}
                </td>
                <td className={on} style={{padding: '3px 4px', whiteSpace: 'nowrap'}}>{i + 1 <= t ? Lnb(x.h) : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Note>
        첫째 칸만 따라가면 {ST.slice(1).map((x, i) => (i + 1 <= t ? fmt(x.h[0], 3) : '?')).join(' → ')}입니다. 첫 token의 값은 다음 자리에서 w배로 줄어 남아 있다가 새 token과 섞이므로, 첫째 칸만 보고 어떤 token이었는지 가리킬 수는 없습니다.
      </Note>
    </Viz>
  );
}
