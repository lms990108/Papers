import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 추론 모델의 생각 token이 비용과 지연을 늘리는 과정을 자동 재생한다. 장면은 셋이다.
//  1) compare: 같은 질문에 일반 모델(바로 답)과 추론 모델(생각 후 답)을 나란히 놓는다.
//     본문 '계산' 절의 가정을 그대로 쓴다: 답 200 token, 생각 4,000 token,
//     출력 단가 100만 token당 10달러, TTFT 0.8초, TPOT 0.025초.
//     시간 = 0.8 + 출력 token x 0.025, 비용 = 출력 token x 10 / 1,000,000.
//  2) once / inter: 도구를 부르는 에이전트에서 생각을 처음에만 하는 경우와 도구 결과마다 하는 경우.
//     본문 '도구를 부르는 에이전트' 절의 예와 같은 token 수를 쓴다. 출력 token(생각, 호출, 답)만 세고,
//     사용자 요청과 도구 결과는 입력이라 세지 않는다.
// 모든 수치는 아래 상수에서 계산한다.

const TTFT = 0.8;
const TPOT = 0.025;
const PRICE = 10; // 달러 / 100만 출력 token
const ANS = 200;
const THINK = 4000;
const FULL = THINK + ANS; // 4,200 = 비교 막대 전체 길이

const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const secs = (tok) => (TTFT + tok * TPOT).toFixed(1);
const cost3 = (tok) => ((tok * PRICE) / 1e6).toFixed(3);
const cost4 = (tok) => ((tok * PRICE) / 1e6).toFixed(4);

// ---- 장면 1: 일반 모델 vs 추론 모델 ----
// 단계: 시각 t(초), 일반 모델의 답 token(aA), 추론 모델의 생각 token(bT)과 답 token(bA)
const CMP = [
  {t: '0.0', aA: 0, bT: 0, bA: 0, started: false, label: '같은 질문을 보냅니다',
    cap: `같은 질문을 두 모델에 보냅니다. 일반 모델은 곧바로 답을 쓰기 시작하고, 추론 모델은 답 앞에 생각 token을 먼저 씁니다. 가정은 본문 계산과 같습니다. 출력 단가는 100만 token에 10달러, 첫 token까지 걸리는 시간(TTFT)은 ${TTFT}초, token 사이 간격(TPOT)은 ${TPOT}초입니다.`},
  {t: TTFT.toFixed(1), aA: 0, bT: 0, bA: 0, started: true, label: '첫 token을 기다리는 중',
    cap: `${TTFT}초가 지났습니다. 두 모델 모두 요청을 받고 첫 token을 내놓기까지 걸리는 고정 시간(TTFT)입니다. 아직 출력한 token은 0개라 비용도 0달러입니다.`},
  {t: secs(ANS), aA: ANS, bT: ANS, bA: 0, started: true, label: '일반 모델이 답을 마침',
    cap: `${secs(ANS)}초 시점입니다. 일반 모델은 ${TTFT} + ${ANS} x ${TPOT} = ${secs(ANS)}초에 답 ${ANS} token을 다 썼고 비용은 ${cost3(ANS)}달러입니다. 같은 ${secs(ANS)}초에 추론 모델은 (${secs(ANS)} - ${TTFT}) / ${TPOT} = ${ANS} token만큼 생각했을 뿐이라, 비용은 같아도 사용자에게 보여 줄 답은 아직 없습니다.`},
  {t: secs(2000), aA: ANS, bT: 2000, bA: 0, started: true, label: '생각 2,000 token째',
    cap: `${secs(2000)}초 시점입니다. 추론 모델은 생각 token ${comma(2000)}개(${TTFT} + ${comma(2000)} x ${TPOT} = ${secs(2000)}초)를 썼고 비용은 ${cost3(2000)}달러입니다. 일반 모델은 45초 전에 이미 끝났습니다. 답은 아직 없습니다.`},
  {t: secs(THINK), aA: ANS, bT: THINK, bA: 0, started: true, label: '생각 4,000 token째',
    cap: `${secs(THINK)}초 시점입니다. 생각 token이 ${comma(THINK)}개가 되었습니다(${TTFT} + ${comma(THINK)} x ${TPOT} = ${secs(THINK)}초, ${cost3(THINK)}달러). 생각을 화면에 숨겨도 이 시간은 줄지 않고, 사용자는 그동안 기다립니다.`},
  {t: secs(FULL), aA: ANS, bT: THINK, bA: ANS, started: true, label: '추론 모델이 답을 마침',
    cap: `${secs(FULL)}초에 추론 모델이 답 ${ANS} token을 마칩니다. 출력은 ${comma(THINK)} + ${ANS} = ${comma(FULL)} token이고 비용은 ${cost3(FULL)}달러입니다.`},
  {t: secs(FULL), aA: ANS, bT: THINK, bA: ANS, started: true, ratio: true, label: '두 모델의 비교',
    cap: `비교입니다. 비용은 ${comma(FULL)} / ${ANS} = ${FULL / ANS}배이고, 시간은 ${secs(FULL)} / ${secs(ANS)} ≈ ${Math.round(Number(secs(FULL)) / Number(secs(ANS)))}배입니다. 시간의 배율이 비용보다 작은 것은 첫 token까지의 ${TTFT}초가 두 모델에 똑같이 들어가기 때문입니다.`},
];

function laneTexts(p) {
  const aDone = p.aA > 0;
  const aTxt = aDone
    ? `답 ${p.aA} token 출력 완료 · ${cost3(p.aA)}달러 · ${secs(p.aA)}초에 끝`
    : p.started ? '요청을 받았고 첫 token을 기다리는 중' : '아직 시작 전';
  let bTxt;
  if (p.bA > 0) bTxt = `생각 ${comma(p.bT)} + 답 ${p.bA} = ${comma(p.bT + p.bA)} token · ${cost3(p.bT + p.bA)}달러 · ${secs(p.bT + p.bA)}초에 끝`;
  else if (p.bT > 0) bTxt = `생각 ${comma(p.bT)} token 출력 중 · ${cost3(p.bT)}달러 · 답은 아직 없음`;
  else bTxt = p.started ? '요청을 받았고 첫 token을 기다리는 중' : '아직 시작 전';
  return {aTxt, bTxt};
}

// ---- 장면 2: 도구를 부르는 에이전트 ----
const USER = {role: 'user', text: '요청: 이번 달 보고서 작성', tok: 20,
  cap: '사용자가 일을 맡깁니다(20 token). 요청은 모델에게 입력으로 들어가므로 출력 token으로 세지 않고, 아직 비용도 없습니다.'};
const CALL_SALES = {role: 'call', text: 'get_sales 호출', tok: 20};

const AGENT = {
  once: {
    button: '에이전트: 생각은 처음에만',
    rows: [
      USER,
      {role: 'think', text: '처음에 계획을 세움', tok: 1000,
        cap: '모델이 계획을 세우며 1,000 token을 생각합니다. 생각 token은 출력 token이라 비용에 들어갑니다. 이 방식은 생각을 여기서 한 번만 하고, 이후에는 도구 결과를 받아도 다시 생각하지 않습니다.'},
      {...CALL_SALES,
        cap: '계획대로 첫 도구를 부릅니다(20 token). 모델이 호출을 글로 적으면 harness가 실행합니다.'},
      {role: 'result', text: '매출 데이터 (일부 비어 있음)', tok: 400,
        cap: '도구 결과(400 token)가 돌아왔는데 일부가 비어 있습니다. 결과도 입력이라 출력 token으로 세지 않습니다. 이 방식에서는 결과를 읽고 고민하는 생각이 끼어들 자리가 없습니다.'},
      {role: 'call', text: 'get_costs 호출 (계획대로)', tok: 20,
        cap: '결과가 예상과 달라도 생각할 기회가 없어서, 처음 정한 계획의 다음 도구를 그대로 부릅니다(20 token).'},
      {role: 'result', text: '비용 데이터', tok: 400,
        cap: '두 번째 결과(400 token)가 돌아옵니다. 이것도 입력이라 출력 token에는 들어가지 않습니다.'},
      {role: 'answer', text: '보고서 작성', tok: 50,
        cap: `모델이 답을 씁니다(50 token). 출력은 1,000 + 20 + 20 + 50 = 1,090 token이고 비용은 ${cost4(1090)}달러입니다. 도구 결과마다 생각하게 하면 얼마나 달라지는지는 '에이전트: 결과마다 생각' 버튼에서 봅니다.`},
    ],
  },
  inter: {
    button: '에이전트: 결과마다 생각',
    rows: [
      USER,
      {role: 'think', text: '처음에 계획을 세움', tok: 1000,
        cap: '모델이 계획을 세우며 1,000 token을 생각합니다. 여기까지는 앞 방식과 같습니다.'},
      {...CALL_SALES,
        cap: '계획대로 첫 도구를 부릅니다(20 token).'},
      {role: 'result', text: '매출 데이터 (일부 비어 있음)', tok: 400,
        cap: '결과(400 token)가 돌아왔고 일부가 비어 있습니다. 이 방식은 도구 결과를 받을 때마다 모델이 다시 생각합니다.'},
      {role: 'think', text: '결과를 읽고 계획을 고침', tok: 500,
        cap: '결과를 읽고 500 token을 생각합니다. 빈 곳을 알아채고 계획을 고칩니다. 이렇게 도구 결과 사이에 생각이 끼어드는 방식이 interleaved thinking입니다. 이 500 token도 출력 token이라 비용이 붙습니다. 출력 누적은 1,000 + 20 + 500 = 1,520 token입니다.'},
      {role: 'call', text: 'get_sales 다시 호출', tok: 20,
        cap: '고친 계획대로 첫 도구를 다시 부릅니다(20 token).'},
      {role: 'result', text: '매출 데이터 (전부 있음)', tok: 400,
        cap: '이번에는 빠짐없는 결과(400 token)가 돌아옵니다.'},
      {role: 'think', text: '결과가 충분한지 확인', tok: 500,
        cap: '결과를 읽고 500 token을 생각합니다. 충분하다고 판단하고 답하기로 정합니다. 출력 누적은 1,520 + 20 + 500 = 2,040 token입니다.'},
      {role: 'answer', text: '보고서 작성', tok: 50,
        cap: `모델이 답을 씁니다(50 token). 출력은 1,000 + 20 + 500 + 20 + 500 + 50 = 2,090 token이고 비용은 ${cost4(2090)}달러입니다. 생각을 처음에만 한 방식(1,090 token, ${cost4(1090)}달러)보다 1,000 token, 0.01달러 많습니다. 대신 결과가 예상과 달랐을 때 계획을 고쳤습니다.`},
    ],
  },
};

const IS_OUT = {think: true, call: true, answer: true};
const outSum = (rows) => rows.reduce((a, r) => a + (IS_OUT[r.role] ? r.tok : 0), 0);
const MAX_OUT = Math.max(outSum(AGENT.once.rows), outSum(AGENT.inter.rows)); // 2,090
const MAX_ROWS = Math.max(AGENT.once.rows.length, AGENT.inter.rows.length); // 9

const ROLE = {
  user: {name: '사용자', color: 'var(--ifm-color-emphasis-700)', mix: 12},
  think: {name: '생각', color: 'var(--vc)', mix: 26},
  call: {name: '호출', color: 'var(--va)', mix: 14},
  result: {name: '결과', color: 'var(--vb)', mix: 14},
  answer: {name: '답', color: 'var(--va)', mix: 14},
};

// hover 설명
const TIP_ROLE = {
  user: '사용자 요청입니다. 모델이 읽기만 하는 입력 token이라 출력 비용에 들어가지 않습니다.',
  think: '생각 token입니다. 모델이 답을 내기 전에 풀이를 적어 둔 것이고, 출력 token이라 비용에 들어갑니다.',
  call: '도구 호출입니다. 모델이 호출을 글로 적으면 harness가 실행합니다. 출력 token이라 비용에 들어갑니다.',
  result: '도구 결과입니다. 모델이 읽기만 하는 입력 token이라 출력 비용에 들어가지 않습니다.',
  answer: '최종 답입니다. 출력 token이라 비용에 들어갑니다.',
};
const TIP_Q = '일반 모델과 추론 모델에 똑같이 보내는 질문입니다. 여러 단계를 거쳐야 풀리는 문제입니다.';
const TIP_CLOCK = '두 모델이 함께 쓰는 시계입니다. 요청을 보낸 때부터 잰 시간이고, 아래 막대는 이 시각까지 쓴 출력 token입니다.';
const TIP_NORMAL = '바로 답 token을 쓰는 일반 모델입니다. 막대의 파랑이 지금까지 쓴 답 token입니다.';
const TIP_REASON = '답 앞에 생각 token을 먼저 쓰는 추론 모델입니다. 막대의 보라가 생각 token, 파랑이 답 token입니다.';
const TIP_TRACK = `막대 전체는 추론 모델이 끝났을 때의 ${comma(FULL)} token(생각 ${comma(THINK)} + 답 ${ANS})입니다. 일반 모델은 답 ${ANS} token이라 전체의 작은 부분만 채웁니다.`;
const TIP_LANE = `비용은 출력 token 수 x 100만 token당 ${PRICE}달러로, 시간은 ${TTFT}초 + token 수 x ${TPOT}초로 계산합니다.`;
const TIP_LEGEND = '보라는 생각 token으로, 추론 모델이 답을 내기 전에 쓴 풀이입니다. 사용자에게 보여 줄 답이 아니어도 비용과 시간이 듭니다. 파랑은 사용자에게 보여 줄 최종 답 token입니다.';
const TIP_ACC = `출력 token이 쌓인 막대입니다. 막대 전체는 두 방식 중 긴 쪽의 ${comma(MAX_OUT)} token입니다. 사용자 요청과 도구 결과는 입력이라 넣지 않습니다.`;

const SCENES = [
  {id: 'compare', button: '일반 응답 vs 추론 모델'},
  {id: 'once', button: AGENT.once.button},
  {id: 'inter', button: AGENT.inter.button},
];

// ---- SVG 좌표 설계 (viewBox 폭 W = 440) ----
// 장면 1: 질문 상자 y 6~46 / 시계 y 68 / 일반 모델 라벨 y 94, 막대 y 102~120, 설명 y 138 /
//         추론 모델 라벨 y 164, 막대 y 172~190, 설명 y 208 / 범례 y 232, 250 / 높이 262.
//         막대는 x 14부터 폭 BAR_W(412)이고 막대 전체 길이 = 4,200 token.
// 장면 2: 제목 y 20 / 상자 y 26부터 / 줄 중심 y = 40 + 26k (줄 높이 24, 간격 2) /
//         줄 안에서 라벨 x 16, 내용 x 64, 오른쪽 token은 x 424 오른쪽 정렬 /
//         출력 막대는 상자 아래 26px (전체 길이 = 2,090 token).
const W = 440;
const BAR_W = 412;
const STEP_MS = 3600;

// scene: 'compare'(일반 vs 추론 비교만), 'agent'(에이전트 두 방식만), 생략하면 셋 모두.
export default function ThinkingBudgetAnim({scene = 'all'}) {
  const scenes = SCENES.filter((x) => (scene === 'compare' ? x.id === 'compare' : scene === 'agent' ? x.id !== 'compare' : true));
  const [sceneId, setSceneId] = useState((scenes[0] || SCENES[0]).id);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

  const isCmp = sceneId === 'compare';
  const rows = isCmp ? [] : (AGENT[sceneId] || AGENT.once).rows;
  const count = isCmp ? CMP.length : rows.length;
  const last = count - 1;
  const k = Math.min(i, last);

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setStill(reduce);
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setI((x) => (x >= last ? 0 : x + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const pick = (id) => {
    setSceneId(id);
    setI(0);
  };

  const tr = still ? 'none' : 'opacity 500ms ease';
  const trBox = still ? 'none' : 'fill 400ms ease, stroke 400ms ease, stroke-width 400ms ease';

  let body;
  let stats;
  let cap;
  let title;
  let caption;
  let aria;

  if (isCmp) {
    const p = CMP[k];
    const {aTxt, bTxt} = laneTexts(p);
    const px = (tok) => (tok / FULL) * BAR_W;
    const track = {fill: 'var(--ifm-color-emphasis-100)', stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1};
    title = '같은 질문, 다른 응답: 생각 token이 늘리는 비용과 시간';
    caption = '본문 계산과 같은 가정으로 자동 재생합니다. 답 200 token, 생각 4,000 token, 출력 단가는 100만 token에 10달러(계산용 가정)입니다.';
    aria = '같은 질문에 일반 모델은 답 200 token을 바로 쓰고, 추론 모델은 생각 token 4,000개를 먼저 쓴 뒤 답 200 token을 쓰는 과정을 시간순으로 비교하는 막대 그림';
    cap = p.cap;
    body = (
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} 262`} className={s.svg} style={{maxWidth: 560, margin: '0 auto', display: 'block'}} role="img" aria-label={aria}>
        <g {...tipProps(TIP_Q)}>
          <rect x={4} y={6} width={W - 8} height={40} rx={8} style={{fill: 'var(--ifm-background-surface-color)', stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}} />
          <text x={14} y={24} className={s.t} style={{fontWeight: 700}}>같은 질문: 여러 단계를 거쳐야 푸는 문제</text>
          <text x={14} y={39} className={s.ts}>일반 모델과 추론 모델에 똑같이 보냅니다</text>
        </g>

        <g {...tipProps(TIP_CLOCK)}>
          <text x={W / 2} y={68} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>경과 시간 {p.t}초 · {p.label}</text>
        </g>

        <g {...tipProps(TIP_NORMAL)}>
          <text x={14} y={94} className={s.t} style={{fontWeight: 700}}>일반 모델</text>
          <TipMark x={14} y={94} text="일반 모델" bold anchor="start" />
        </g>
        <text x={90} y={94} className={s.ts}>바로 답을 씁니다</text>
        <g {...tipProps(TIP_TRACK)}>
          <rect x={14} y={102} width={BAR_W} height={18} rx={3} style={track} />
          <rect x={14} y={102} width={px(p.aA)} height={18} rx={3} style={{fill: 'var(--va)', stroke: 'none', strokeWidth: 0}} />
        </g>
        <g {...tipProps(TIP_LANE)}>
          <text x={14} y={138} className={s.ts}>{aTxt}</text>
        </g>

        <g {...tipProps(TIP_REASON)}>
          <text x={14} y={164} className={s.t} style={{fontWeight: 700}}>추론 모델</text>
          <TipMark x={14} y={164} text="추론 모델" bold anchor="start" />
        </g>
        <text x={90} y={164} className={s.ts}>생각 token을 쓴 뒤 답을 씁니다</text>
        <g {...tipProps(TIP_TRACK)}>
          <rect x={14} y={172} width={BAR_W} height={18} rx={3} style={track} />
          <rect x={14} y={172} width={px(p.bT)} height={18} rx={3} style={{fill: 'var(--vc)', stroke: 'none', strokeWidth: 0}} />
          <rect x={14 + px(p.bT)} y={172} width={px(p.bA)} height={18} style={{fill: 'var(--va)', stroke: 'none', strokeWidth: 0}} />
        </g>
        <g {...tipProps(TIP_LANE)}>
          <text x={14} y={208} className={s.ts}>{bTxt}</text>
        </g>

        <g {...tipProps(TIP_LEGEND)}>
          <text x={14} y={232} className={s.ts}>보라: 생각 token · 파랑: 답 token</text>
          <TipMark x={14} y={232} text="보라: 생각 token · 파랑: 답 token" size={11.5} anchor="start" />
        </g>
        <text x={14} y={250} className={s.ts}>막대 전체 길이 = {comma(FULL)} token (추론 모델이 끝났을 때)</text>
      </svg>
      {tipLayer}
      </div>
    );
    const bTok = p.bT + p.bA;
    stats = (
      <Stats>
        <Stat label="경과 시간" value={`${p.t}초`} />
        <Stat label="일반 모델 출력 비용" value={`${cost3(p.aA)}달러`} />
        <Stat label="추론 모델 출력 비용" value={`${cost3(bTok)}달러`} tone="bad" />
        <Stat label="배율 (비용 · 시간)" value={p.ratio ? `${FULL / ANS}배 · 약 ${Math.round(Number(secs(FULL)) / Number(secs(ANS)))}배` : '-'} />
      </Stats>
    );
  } else {
    const rowH = 26;
    const rowTop = 40;
    const boxBottom = 36 + MAX_ROWS * rowH;
    const barY = boxBottom + 26;
    const shown = rows.slice(0, k + 1);
    const outNow = outSum(shown);
    const thinkNow = shown.reduce((a, r) => a + (r.role === 'think' ? r.tok : 0), 0);
    title = '도구를 부르는 에이전트: 생각이 도구 결과 사이에 끼는 과정';
    caption = '같은 일을 두 방식으로 보여 줍니다. token 수는 설명용으로 정한 값이고, 출력 단가는 본문 계산과 같은 100만 token에 10달러입니다.';
    aria = '에이전트가 요청을 받고 생각, 도구 호출, 도구 결과, 답을 차례로 이어 가며 출력 token이 쌓이는 과정. 생각이 처음에만 있는 방식과 도구 결과마다 있는 방식을 비교';
    cap = rows[k].cap;
    let acc = 0;
    const segs = rows.map((r) => {
      const w = IS_OUT[r.role] ? (r.tok / MAX_OUT) * BAR_W : 0;
      const x = 14 + (acc / MAX_OUT) * BAR_W;
      if (IS_OUT[r.role]) acc += r.tok;
      return {x, w};
    });
    body = (
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${barY + 58}`} className={s.svg} style={{maxWidth: 560, margin: '0 auto', display: 'block'}} role="img" aria-label={aria}>
        <text x={14} y={18} className={s.t} style={{fontWeight: 700}}>한 번의 일이 위에서 아래로 진행됩니다</text>
        <rect x={4} y={26} width={W - 8} height={boxBottom - 26} rx={8} style={{fill: 'var(--ifm-background-surface-color)', stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}} />
        {rows.map((r, j) => {
          const y = rowTop + j * rowH;
          const vis = j <= k;
          const isNew = j === k;
          const role = ROLE[r.role];
          const out = IS_OUT[r.role];
          return (
            <g key={`row-${sceneId}-${j}`} {...(vis ? tipProps(`${TIP_ROLE[r.role]} 이 줄은 ${comma(r.tok)} token입니다.`) : {})} style={{opacity: vis ? 1 : 0, transition: tr, cursor: vis ? 'help' : undefined}}>
              <rect
                pointerEvents="all"
                x={10}
                y={y - 11}
                width={W - 20}
                height={24}
                rx={5}
                style={{
                  fill: `color-mix(in srgb, ${role.color} ${role.mix}%, var(--ifm-background-surface-color))`,
                  stroke: isNew ? role.color : 'var(--ifm-color-emphasis-300)',
                  strokeWidth: isNew ? 2 : 1,
                  transition: trBox,
                }}
              />
              <text x={16} y={y + 4} className={s.ts} style={{fontWeight: 700, fill: role.color}}>{role.name}</text>
              <text x={64} y={y + 4} className={s.t} style={{fontSize: 12}}>{r.text}</text>
              <text x={W - 16} y={y + 4} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>{out ? '출력' : '입력'} {comma(r.tok)}</text>
            </g>
          );
        })}

        <g {...tipProps(TIP_ACC)}>
          <text x={14} y={barY - 8} className={s.ts}>출력 token 누적 (막대 전체 = {comma(MAX_OUT)} token)</text>
          <TipMark x={14} y={barY - 8} text={`출력 token 누적 (막대 전체 = ${comma(MAX_OUT)} token)`} size={11.5} anchor="start" />
        </g>
        <rect x={14} y={barY} width={BAR_W} height={16} rx={3} style={{fill: 'var(--ifm-color-emphasis-100)', stroke: 'none', strokeWidth: 0}} />
        {rows.map((r, j) => (
          <rect
            key={`seg-${sceneId}-${j}`}
            x={segs[j].x}
            y={barY}
            width={segs[j].w}
            height={16}
            style={{fill: ROLE[r.role].color, stroke: 'var(--ifm-background-surface-color)', strokeWidth: 0.5, opacity: j <= k ? 1 : 0, transition: tr}}
          />
        ))}
        <text x={14} y={barY + 34} className={s.ts}>보라: 생각 · 파랑: 도구 호출과 답</text>
        <text x={14} y={barY + 50} className={s.ts}>사용자 요청과 도구 결과는 입력이라 이 막대에 넣지 않습니다</text>
      </svg>
      {tipLayer}
      </div>
    );
    stats = (
      <Stats>
        <Stat label="생각 token 누적" value={`${comma(thinkNow)} token`} />
        <Stat label="출력 token 누적" value={`${comma(outNow)} token`} />
        <Stat label="출력 비용 누적" value={`${cost4(outNow)}달러`} tone="bad" />
      </Stats>
    );
  }

  return (
    <Viz title={title} caption={caption}>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setI(0); }}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, k - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, k + 1)); }}>Next</Btn>
        <span className={s.ts}>{k + 1} / {count}</span>
      </Controls>
      {scenes.length > 1 ? (
        <Controls>
          {scenes.map((x) => (
            <Btn key={x.id} on={x.id === sceneId} onClick={() => pick(x.id)}>{x.button}</Btn>
          ))}
        </Controls>
      ) : null}
      {body}
      {stats}
      <Note>{cap}</Note>
    </Viz>
  );
}
