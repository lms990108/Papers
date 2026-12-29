import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// agent-workflows 문서의 두 예제를 한 단계씩 재생한다.
//  - 환불 문의 / 배송 문의: START → classify → (refund | faq) → END, refund는 ok=False면 자기 자신으로 되돌아감
//  - approve에서 멈췄다 재개: prepare → approve(interrupt) → pay
// 왼쪽은 그래프(SVG), 오른쪽은 state 상자와 checkpoint 목록. 값은 문서의 실행 결과와 같다.

const W = 540;
const H = 336;
const PX = 312;
const PW = 224;

// ---- 그래프 모양 -------------------------------------------------------
const GA = {
  nodes: {
    start: {x: 150, y: 22, w: 70, h: 24, t: 'START', pill: true},
    classify: {x: 150, y: 84, w: 100, h: 32, t: 'classify'},
    refund: {x: 92, y: 178, w: 96, h: 32, t: 'refund'},
    faq: {x: 232, y: 178, w: 96, h: 32, t: 'faq'},
    end: {x: 150, y: 292, w: 70, h: 24, t: 'END', pill: true},
  },
  edges: {
    startclass: {d: 'M150,34 L150,68'},
    classrefund: {d: 'M128,100 L100,162', cond: true, label: 'kind=refund', lx: 96, ly: 130, anchor: 'end'},
    classfaq: {d: 'M172,100 L224,162', cond: true, label: 'kind=faq', lx: 206, ly: 130, anchor: 'start'},
    loop: {d: 'M44,186 C6,208 6,148 44,170', cond: true, label: 'ok=False', lx: 4, ly: 226, anchor: 'start'},
    refundend: {d: 'M104,194 L128,280', cond: true, label: 'ok=True', lx: 108, ly: 250, anchor: 'end'},
    faqend: {d: 'M232,194 L174,280'},
  },
};
const GB = {
  nodes: {
    start: {x: 100, y: 22, w: 70, h: 24, t: 'START', pill: true},
    prepare: {x: 100, y: 88, w: 100, h: 32, t: 'prepare'},
    approve: {x: 100, y: 160, w: 100, h: 32, t: 'approve'},
    pay: {x: 100, y: 232, w: 100, h: 32, t: 'pay'},
    end: {x: 100, y: 296, w: 70, h: 24, t: 'END', pill: true},
  },
  edges: {
    startprep: {d: 'M100,34 L100,72'},
    prepapp: {d: 'M100,104 L100,144'},
    apppay: {d: 'M100,176 L100,216'},
    payend: {d: 'M100,248 L100,284'},
  },
};

// ---- 재생할 step -------------------------------------------------------
// state: 이 step이 끝난 뒤의 값, changed: 이번 노드가 바꾼 키, cp: 이 노드가 끝나며 저장된 checkpoint 이름
const TX_R = '"환불해 주세요"';
const TX_F = '"배송 언제 와요?"';
const SCENARIOS = [
  {
    id: 'refund',
    label: 'text = 환불해 주세요',
    graph: GA,
    keys: ['text', 'kind', 'ok', 'log'],
    frames: [
      {node: 'start', edge: 'startclass', state: {text: TX_R, kind: null, ok: null, log: []}, changed: [],
        note: '입력으로 text만 들어 있습니다. kind와 ok는 아직 비어 있고 log는 빈 리스트입니다. START에서 classify로 이어집니다.'},
      {node: 'classify', edge: 'classrefund', state: {text: TX_R, kind: '"refund"', ok: null, log: ['classify']}, changed: ['kind', 'log'], cp: 'classify 끝',
        note: 'classify는 바뀐 kind와 log만 돌려줍니다. log는 reducer(operator.add)가 앞 기록 뒤에 이어 붙입니다. 노드가 끝나 checkpoint가 저장되고, conditional edge가 kind=refund를 보고 refund를 고릅니다.'},
      {node: 'refund', edge: 'loop', state: {text: TX_R, kind: '"refund"', ok: 'False', log: ['classify', 'refund']}, changed: ['ok', 'log'], cp: 'refund 끝',
        note: '첫 refund는 읽은 log에 refund가 없어 ok가 False입니다(예제의 가짜 함수가 첫 호출을 실패시킵니다). conditional edge가 ok=False를 보고 같은 refund로 되돌려 보냅니다. 이것이 루프입니다.'},
      {node: 'refund', edge: 'refundend', state: {text: TX_R, kind: '"refund"', ok: 'True', log: ['classify', 'refund', 'refund']}, changed: ['ok', 'log'], cp: 'refund 끝',
        note: '두 번째 refund는 읽은 log에 refund가 있어 ok가 True입니다. 이번에는 conditional edge가 END를 고릅니다. 재시도 루프에 횟수 상한이 없으면 끝나지 않으므로 상한을 둡니다.'},
      {node: 'end', edge: null, state: {text: TX_R, kind: '"refund"', ok: 'True', log: ['classify', 'refund', 'refund']}, changed: [],
        note: '끝났습니다. 최종 log는 [\'classify\', \'refund\', \'refund\']로 문서의 실행 결과와 같습니다. refund가 두 번 돌았고 checkpoint는 노드가 끝난 횟수만큼 세 개입니다.'},
    ],
  },
  {
    id: 'faq',
    label: 'text = 배송 언제 와요?',
    graph: GA,
    keys: ['text', 'kind', 'ok', 'log'],
    frames: [
      {node: 'start', edge: 'startclass', state: {text: TX_F, kind: null, ok: null, log: []}, changed: [],
        note: '같은 그래프에 다른 입력을 넣었습니다. 이번 text에는 "환불"이 없습니다.'},
      {node: 'classify', edge: 'classfaq', state: {text: TX_F, kind: '"faq"', ok: null, log: ['classify']}, changed: ['kind', 'log'], cp: 'classify 끝',
        note: 'classify가 kind를 "faq"로 씁니다. conditional edge는 state의 kind 값을 보고 다음 노드를 고르므로 이번에는 faq 쪽 edge가 켜지고 refund 쪽은 쓰이지 않습니다.'},
      {node: 'faq', edge: 'faqend', state: {text: TX_F, kind: '"faq"', ok: 'True', log: ['classify', 'faq']}, changed: ['ok', 'log'], cp: 'faq 끝',
        note: 'faq는 ok를 True로 쓰고 끝납니다. faq에서 END로 가는 edge는 조건 없이 정해진 edge입니다.'},
      {node: 'end', edge: null, state: {text: TX_F, kind: '"faq"', ok: 'True', log: ['classify', 'faq']}, changed: [],
        note: '최종 log는 [\'classify\', \'faq\']로 문서의 실행 결과와 같습니다.'},
    ],
  },
  {
    id: 'interrupt',
    label: 'approve에서 멈췄다 재개',
    graph: GB,
    keys: ['amount', 'approved', 'log'],
    frames: [
      {node: 'start', edge: 'startprep', state: {amount: '30000', approved: null, log: []}, changed: [],
        note: 'checkpointer를 붙여 compile한 그래프를 thread_id "t-1"로 부릅니다. thread_id가 이 작업의 checkpoint를 묶는 열쇠입니다.'},
      {node: 'prepare', edge: 'prepapp', state: {amount: '30000', approved: null, log: ['prepare']}, changed: ['log'], cp: 'prepare 끝',
        note: 'prepare가 끝나 checkpoint가 저장됩니다.'},
      {node: 'approve', edge: null, paused: true, state: {amount: '30000', approved: null, log: ['prepare']}, changed: [],
        tags: {approve: {t: 'interrupt()에서 멈춤', tone: 'bad'}},
        extra: [['__interrupt__:', 'bad'], ['"30000원 환불 승인?"', 'bad'], ["next = ('approve',)", 'bad']],
        note: 'approve 안의 interrupt()에서 그래프가 멈추고 질문이 결과의 __interrupt__에 담겨 나옵니다. 다음에 실행할 노드는 approve입니다. state는 prepare까지 저장된 checkpoint 그대로입니다.'},
      {node: 'approve', edge: 'apppay', state: {amount: '30000', approved: 'True', log: ['prepare', 'approve']}, changed: ['approved', 'log'], cp: 'approve 끝',
        tags: {approve: {t: '처음부터 다시 실행', tone: 'warn'}, prepare: {t: '다시 돌지 않음', tone: 'muted'}},
        extra: [['Command(resume=True)', 'warn']],
        note: '같은 thread_id로 재개하면 approve가 interrupt() 줄이 아니라 노드의 처음부터 다시 실행되고, interrupt()가 True를 돌려줍니다. prepare는 저장된 결과를 쓰므로 다시 돌지 않습니다. 그래서 interrupt() 앞에 결제 호출 같은 부작용을 두면 두 번 일어납니다.'},
      {node: 'pay', edge: 'payend', state: {amount: '30000', approved: 'True', log: ['prepare', 'approve', 'pay']}, changed: ['log'], cp: 'pay 끝',
        note: 'pay가 실행되어 log가 이어집니다.'},
      {node: 'end', edge: null, state: {amount: '30000', approved: 'True', log: ['prepare', 'approve', 'pay']}, changed: [],
        note: '최종 log는 [\'prepare\', \'approve\', \'pay\']입니다. prepare는 한 번, approve는 멈추기 전에 한 번 시작해 재개하면서 처음부터 다시 돌았습니다.'},
    ],
  },
];

// ---- hover 설명 --------------------------------------------------------
const NODE_TIP = {
  start: 'START: 그래프가 시작되는 자리입니다. 입력이 여기서 첫 노드로 들어갑니다.',
  end: 'END: 그래프가 끝나는 자리입니다. 여기에 오면 실행이 끝납니다.',
  classify: 'classify: 문의 글이 환불인지 아닌지 나누는 노드입니다. 결과를 state의 kind에 씁니다.',
  refund: 'refund: 환불을 처리하는 노드입니다. 성공 여부를 state의 ok에 씁니다.',
  faq: 'faq: 일반 문의에 답하는 노드입니다. 끝나면 ok를 True로 씁니다.',
  prepare: 'prepare: 환불에 필요한 값을 준비하는 노드입니다.',
  approve: 'approve: 안에서 interrupt()를 불러 사람의 승인을 기다리는 노드입니다.',
  pay: 'pay: 승인된 금액을 결제하는 노드입니다.',
};
const EDGE_TIP = {
  startclass: '정해진 edge: 조건 없이 항상 START에서 classify로 갑니다.',
  classrefund: 'conditional edge: classify가 끝난 뒤 함수가 state의 kind를 보고 다음 노드를 고릅니다. kind가 refund이면 이 선을 따라 refund로 갑니다.',
  classfaq: 'conditional edge: kind가 faq이면 이 선을 따라 faq로 갑니다.',
  loop: 'conditional edge: refund가 끝난 뒤 ok가 False이면 같은 refund 노드로 되돌아갑니다. 이 선이 재시도 루프입니다.',
  refundend: 'conditional edge: refund가 끝난 뒤 ok가 True이면 END로 갑니다.',
  faqend: '정해진 edge: faq가 끝나면 조건 없이 END로 갑니다.',
  startprep: '정해진 edge: 조건 없이 START에서 prepare로 갑니다.',
  prepapp: '정해진 edge: prepare가 끝나면 조건 없이 approve로 갑니다.',
  apppay: '정해진 edge: approve가 끝나면 조건 없이 pay로 갑니다.',
  payend: '정해진 edge: pay가 끝나면 조건 없이 END로 갑니다.',
};
const KEY_TIP = {
  text: 'text: 사용자가 보낸 문의 글입니다.',
  kind: 'kind: classify가 정한 분류 결과입니다. conditional edge가 이 값을 보고 다음 노드를 고릅니다.',
  ok: 'ok: 처리가 성공했는지 나타냅니다. False이면 refund가 한 번 더 돕니다.',
  log: 'log: 노드가 실행될 때마다 자기 이름을 붙이는 기록입니다. reducer(operator.add)가 앞 기록을 지우지 않고 뒤에 이어 붙입니다.',
  amount: 'amount: 환불 금액(원)입니다.',
  approved: 'approved: 사람의 승인 결과입니다. interrupt()가 True를 돌려주면 True가 됩니다.',
};
const CHIP_TIP = {
  save: '이 노드가 끝나면서 그 시점의 state가 checkpoint로 저장되었습니다.',
  runs: (n) => `이 노드가 지금까지 ${n}번 실행되었습니다.`,
};
const TAG_TIP = {
  'interrupt()에서 멈춤': '노드 안의 interrupt()에서 그래프가 멈췄습니다. state는 저장된 checkpoint 그대로입니다.',
  '처음부터 다시 실행': '재개하면 노드는 interrupt() 줄이 아니라 노드의 처음부터 다시 실행됩니다. 앞부분에 결제 같은 부작용이 있으면 두 번 일어납니다.',
  '다시 돌지 않음': 'prepare는 이미 끝나 결과가 checkpoint에 저장되어 있으므로 다시 돌지 않습니다.',
};
const EXTRA_TIP = [
  ['__interrupt__', '멈춘 이유와 질문이 실행 결과의 __interrupt__에 담겨 나옵니다.'],
  ['"', '사람에게 물을 질문입니다. interrupt()에 넘긴 값이 그대로 나옵니다.'],
  ['next', '다음에 실행할 노드입니다. 재개하면 여기서 이어집니다.'],
  ['Command', '같은 thread_id로 재개를 요청하는 명령입니다. interrupt()가 True를 돌려줍니다.'],
];
const TIP_STATE = 'state: 노드들이 같이 읽고 쓰는 공유 데이터입니다. 노드는 바꿀 값만 돌려주고 나머지는 그대로 남습니다.';
const TIP_CP = 'checkpoint: 노드가 끝날 때마다 그 시점의 state 전체를 저장한 기록입니다. 같은 thread_id로 다시 부르면 마지막 기록에서 이어집니다.';
const MONO_W = (str, size) => str.length * size * 0.6; // 고정폭 글자 폭 어림

const STEP_MS = 2600;
const est = (t) => Array.from(t).reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 11.6 : 6.6), 0);
const TONE = {bad: 'var(--vbad)', warn: 'var(--vb)', muted: 'var(--ifm-color-emphasis-600)'};
const MONO = {fontFamily: 'var(--ifm-font-family-monospace)'};

function Marker({id, color}) {
  return (
    <marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0,0 L10,5 L0,10 z" fill={color} />
    </marker>
  );
}

export default function StateGraphAnim() {
  const [si, setSi] = useState(0);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();
  const sc = SCENARIOS[si];
  const frames = sc.frames;
  const last = frames.length - 1;
  const cur = Math.min(step, last);
  const fr = frames[cur];
  const g = sc.graph;

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setStep((v) => (v >= last ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const pick = (i) => {
    setSi(i);
    setStep(0);
  };

  // 지난 step에서 지나온 node와 edge, node별 실행 횟수, 저장된 checkpoint
  const past = frames.slice(0, cur);
  const doneNodes = new Set(past.map((f) => f.node));
  const doneEdges = new Set(past.map((f) => f.edge).filter(Boolean));
  const runs = {};
  frames.slice(0, cur + 1).forEach((f) => {
    if (f.node !== 'start' && f.node !== 'end') runs[f.node] = (runs[f.node] || 0) + 1;
  });
  const cps = frames.slice(0, cur + 1).filter((f) => f.cp).map((f) => f.cp);
  const tags = fr.tags || {};

  const edgeStyle = (id, cond) => {
    if (fr.edge === id) return {stroke: 'var(--vb)', w: 3.2, m: 'url(#sg-o)', dash: undefined};
    if (doneEdges.has(id)) return {stroke: 'var(--va)', w: 2.2, m: 'url(#sg-b)', dash: undefined};
    return {stroke: 'var(--ifm-color-emphasis-400)', w: 1.6, m: 'url(#sg-g)', dash: cond ? '5 4' : undefined};
  };

  const nodeStyle = (id) => {
    if (id === fr.node) {
      const c = fr.paused ? 'var(--vbad)' : 'var(--vb)';
      return {stroke: c, w: 3, fill: `color-mix(in srgb, ${c} 16%, transparent)`};
    }
    if (doneNodes.has(id)) return {stroke: 'var(--va)', w: 1.8, fill: 'color-mix(in srgb, var(--va) 10%, transparent)'};
    return {stroke: 'var(--ifm-color-emphasis-400)', w: 1.4, fill: 'transparent'};
  };

  // state 상자의 줄 만들기: log는 항목마다 한 줄
  const rows = [];
  sc.keys.forEach((k) => {
    const v = fr.state[k];
    if (k === 'log') {
      if (v.length === 0) rows.push({k, v: '[ ]', hl: false, first: true});
      v.forEach((it, idx) => rows.push({k, v: `'${it}'`, hl: fr.changed.includes('log') && idx === v.length - 1, first: idx === 0}));
    } else {
      rows.push({k, v: v == null ? '—' : v, hl: fr.changed.includes(k), first: true, empty: v == null});
    }
  });

  return (
    <Viz
      title="상태 그래프를 한 단계씩 실행해 보기"
      caption="왼쪽이 그래프이고 오른쪽이 state와 checkpoint입니다. 주황 테두리가 방금 실행한 노드, 파랑이 이미 지난 노드와 edge, 점선이 아직 쓰이지 않은 conditional edge입니다. state 상자에서 주황 줄이 이번 노드가 바꾼 값입니다. checkpointer를 붙여 compile했다고 가정합니다."
    >
      <Controls>
        <span className={s.ts}>실행 예</span>
        {SCENARIOS.map((o, i) => (
          <Btn key={o.id} on={i === si} onClick={() => pick(i)}>{o.label}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(last, cur + 1)); }}>Next</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, cur - 1)); }}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="노드와 edge로 된 상태 그래프, 오른쪽에 state와 checkpoint 목록">
        <defs>
          <Marker id="sg-g" color="var(--ifm-color-emphasis-500)" />
          <Marker id="sg-b" color="var(--va)" />
          <Marker id="sg-o" color="var(--vb)" />
        </defs>

        {Object.entries(g.edges).map(([id, e]) => {
          const st = edgeStyle(id, e.cond);
          return (
            <g key={id} {...tipProps(EDGE_TIP[id])}>
              <path d={e.d} fill="none" stroke={st.stroke} strokeWidth={st.w} strokeDasharray={st.dash} markerEnd={st.m} />
              <path d={e.d} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
              {e.label ? (
                <>
                  <text x={e.lx} y={e.ly} textAnchor={e.anchor} className={s.ts} style={{...MONO, fontSize: 11, fill: fr.edge === id ? 'var(--vb)' : undefined, fontWeight: fr.edge === id ? 700 : 400}}>{e.label}</text>
                  <TipMark x={e.lx} y={e.ly} w={MONO_W(e.label, 11)} anchor={e.anchor} dy={2.5} />
                </>
              ) : null}
            </g>
          );
        })}

        {Object.entries(g.nodes).map(([id, n]) => {
          const st = nodeStyle(id);
          const x = n.x - n.w / 2;
          const y = n.y - n.h / 2;
          const tag = tags[id];
          const savedHere = id === fr.node && fr.cp;
          return (
            <g key={id} {...tipProps(NODE_TIP[id])}>
              <rect x={x} y={y} width={n.w} height={n.h} rx={n.pill ? n.h / 2 : 8} fill={st.fill} stroke={st.stroke} strokeWidth={st.w} pointerEvents="all" />
              <text x={n.x} y={n.y + 4.5} textAnchor="middle" className={s.t} style={{...MONO, fontWeight: id === fr.node ? 700 : 400}}>{n.t}</text>
              <TipMark x={n.x} y={n.y + 4.5} w={MONO_W(n.t, 13)} bold={id === fr.node} dy={3} />
              {savedHere ? (
                <g {...tipProps(CHIP_TIP.save)}>
                  <rect x={x + n.w - 30} y={y - 11} width={34} height={15} rx={7} fill="color-mix(in srgb, var(--vok) 18%, var(--ifm-background-surface-color))" stroke="var(--vok)" />
                  <text x={x + n.w - 13} y={y} textAnchor="middle" style={{fontSize: 10.5, fill: 'var(--vok)', fontWeight: 700}}>저장</text>
                </g>
              ) : null}
              {runs[id] >= 2 ? (
                <g {...tipProps(CHIP_TIP.runs(runs[id]))}>
                  <rect x={x + n.w - 28} y={y + n.h - 4} width={30} height={15} rx={7} fill="color-mix(in srgb, var(--vc) 18%, var(--ifm-background-surface-color))" stroke="var(--vc)" />
                  <text x={x + n.w - 13} y={y + n.h + 7} textAnchor="middle" style={{fontSize: 10.5, fill: 'var(--vc)', fontWeight: 700}}>×{runs[id]}</text>
                </g>
              ) : null}
              {tag ? (
                <g {...tipProps(TAG_TIP[tag.t])}>
                  <rect x={n.x + n.w / 2 + 10} y={n.y - 10} width={est(tag.t) + 12} height={20} rx={10} fill={`color-mix(in srgb, ${TONE[tag.tone]} 14%, transparent)`} stroke={TONE[tag.tone]} />
                  <text x={n.x + n.w / 2 + 16} y={n.y + 4} style={{fontSize: 11.5, fill: TONE[tag.tone], fontWeight: 700}}>{tag.t}</text>
                </g>
              ) : null}
            </g>
          );
        })}

        <g>
          <rect x={PX} y={0} width={PW} height={152} rx={8} fill="var(--ifm-background-surface-color)" stroke="var(--ifm-color-emphasis-300)" />
          <g {...tipProps(TIP_STATE)}>
            <rect x={PX + 6} y={4} width={PW - 12} height={20} fill="none" pointerEvents="all" />
            <text x={PX + 10} y={19} className={s.t} style={{fontWeight: 700}}>state</text>
            <TipMark x={PX + 10} y={19} text="state" bold anchor="start" />
            <text x={PX + 56} y={19} className={s.ts}>노드가 같이 읽고 쓰는 데이터</text>
          </g>
          {rows.map((r, i) => {
            const y = 42 + i * 19;
            return (
              <g key={i}>
                {r.hl ? <rect x={PX + 4} y={y - 14} width={PW - 8} height={19} rx={4} fill="color-mix(in srgb, var(--vb) 22%, transparent)" /> : null}
                {r.first ? (
                  <g {...tipProps(KEY_TIP[r.k])}>
                    <rect x={PX + 6} y={y - 12} width={56} height={17} fill="none" pointerEvents="all" />
                    <text x={PX + 10} y={y} className={s.ts} style={MONO}>{r.k}</text>
                    <TipMark x={PX + 10} y={y} w={MONO_W(r.k, 11.5)} anchor="start" dy={2.5} />
                  </g>
                ) : null}
                <text x={PX + 66} y={y} className={s.t} style={{...MONO, fontSize: 12, fill: r.empty ? 'var(--ifm-color-emphasis-500)' : undefined, fontWeight: r.hl ? 700 : 400}}>{r.v}</text>
              </g>
            );
          })}
        </g>

        <g>
          <rect x={PX} y={162} width={PW} height={96} rx={8} fill="var(--ifm-background-surface-color)" stroke="var(--ifm-color-emphasis-300)" />
          <g {...tipProps(TIP_CP)}>
            <rect x={PX + 6} y={165} width={PW - 12} height={20} fill="none" pointerEvents="all" />
            <text x={PX + 10} y={181} className={s.t} style={{fontWeight: 700}}>checkpoint</text>
            <TipMark x={PX + 10} y={181} text="checkpoint" bold anchor="start" />
            <text x={PX + 96} y={181} className={s.ts}>노드가 끝날 때 저장</text>
          </g>
          {cps.length === 0 ? <text x={PX + 10} y={204} className={s.ts}>아직 없음</text> : null}
          {cps.map((c, i) => {
            const newest = i === cps.length - 1 && fr.cp;
            return (
              <g key={i} {...tipProps(`${c.replace(' 끝', '')} 노드가 끝난 시점의 state 전체가 저장된 기록입니다.${i === cps.length - 1 ? ' 가장 최근 기록입니다.' : ''}`)}>
                <rect x={PX + 6} y={204 + i * 18 - 13} width={PW - 12} height={17} fill="none" pointerEvents="all" />
                <text x={PX + 10} y={204 + i * 18} className={s.ts} style={{fontSize: 12, fill: newest ? 'var(--vok)' : undefined, fontWeight: newest ? 700 : 400}}>
                  {`#${i + 1}  state 저장: ${c}`}
                </text>
              </g>
            );
          })}
        </g>

        {(fr.extra || []).map(([t, tone], i) => {
          const tip = (EXTRA_TIP.find(([k]) => t.startsWith(k)) || [])[1];
          return (
            <g key={i} {...(tip ? tipProps(tip) : {})}>
              <rect x={PX + 6} y={282 + i * 17 - 13} width={PW - 12} height={17} fill="none" pointerEvents="all" />
              <text x={PX + 10} y={282 + i * 17} className={s.ts} style={{...MONO, fontSize: 12, fill: TONE[tone], fontWeight: 700}}>{t}</text>
            </g>
          );
        })}
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="step" value={`${cur + 1} / ${frames.length}`} />
        <Stat label="방금 실행한 노드" value={fr.node === 'start' ? 'START' : fr.node === 'end' ? 'END' : fr.node} />
        <Stat label="저장된 checkpoint" value={`${cps.length}개`} tone={cps.length ? 'good' : undefined} />
      </Stats>
      <Note>{fr.note}</Note>
    </Viz>
  );
}
