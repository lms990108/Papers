import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';

// messages(system, user, assistant)가 chat template을 거쳐 하나의 token 열이 되는 과정을 단계별로 자동 재생한다.
// 마지막 두 단계는 같은 열이 SFT 데이터 한 건으로 쓰일 때 오차가 걸리는 자리와, 서빙 때 모델이 직접 내는 자리를 보여 준다.
// token을 쪼갠 모양과 특수 token 이름은 설명용으로 지어낸 값이다. 실제 모델의 template이 아니다.
//
// 좌표 설계 (viewBox 480 x 262)
// - 맨 위 y=18: 단계 제목.
// - 줄(lane) 3개, 줄 상단 T = 30 + 줄번호 x 70 (30, 100, 170), 줄 박스는 x=6, 폭 468, 높이 64.
//   줄 안: 역할 이름 baseline T+15, token 칸 y = T+22 ~ T+46 (높이 24), 칸 아래 숫자 baseline T+58.
//   칸 아래 숫자(11.5px)는 T+49.5 ~ T+60이라 칸(T+46)과 줄 아래 변(T+64) 모두와 겹치지 않는다.
// - 칸은 왼쪽 x=16부터 가로로 놓고, 칸 사이 간격은 5. 가장 긴 줄도 x 360 안쪽에서 끝난다.
// - 맨 아래 y=252: 범례 한 줄.
// 숫자 검증: token 열 14개 = 특수 6 + 내용 8, 질문 구간 12 + 답 구간 2, 오차 0.693 x 2 = 1.386, 0.693 x 14 = 9.702.

const ROLES = [
  {role: 'system', color: 'var(--vc)', text: '한 줄로 답하세요.', toks: ['한', '줄로', '답하세요', '.']},
  {role: 'user', color: 'var(--va)', text: '별점은?', toks: ['별점', '은', '?']},
  {role: 'assistant', color: 'var(--vb)', text: '4', toks: ['4']},
];

const TEMPLATES = [
  {
    id: 'a',
    button: '모델 A의 template',
    head: {system: '<|system|>', user: '<|user|>', assistant: '<|assistant|>'},
    end: {system: '<|end|>', user: '<|end|>', assistant: '<|end|>'},
  },
  {
    id: 'b',
    button: '모델 B의 template',
    head: {system: '[SYS]', user: '[USER]', assistant: '[BOT]'},
    end: {system: '[/SYS]', user: '[/USER]', assistant: '[/BOT]'},
  },
];

const ERR = 0.693; // 정답 token에 준 확률이 0.5인 token 하나의 오차 (본문과 같은 값)
const PAD = 16;
const GAP = 5;
const TOP = 30;
const PITCH = 70;
const W = 480;
const H = 262;
const STEP_MS = 3800;

const est = (str) => Array.from(str).reduce((a, ch) => a + (ch.charCodeAt(0) > 127 ? 12.5 : 7.4), 0);
const chipW = (str) => Math.max(34, est(str) + 14);

function build(tpl) {
  let n = 0;
  const lanes = ROLES.map((r) => {
    const head = tpl.head[r.role];
    const end = tpl.end[r.role];
    const isAns = r.role === 'assistant';
    const wH = chipW(head);
    const blockW = est(r.text) + 14;
    const blockX1 = PAD + wH + GAP;
    const endX1 = blockX1 + blockW + GAP;
    n += 1;
    const headIdx = n;
    let x = PAD + wH + GAP;
    const toks = r.toks.map((label) => {
      n += 1;
      const t = {label, w: chipW(label), x, idx: n, loss: isAns};
      x += t.w + GAP;
      return t;
    });
    n += 1;
    const endIdx = n;
    return {
      role: r.role, color: r.color, text: r.text,
      head, headW: wH, headIdx,
      end, endW: chipW(end), endIdx, endLoss: isAns,
      blockW, blockX1, endX1, endX2: x, toks,
    };
  });
  const total = n;
  const answer = lanes[2].toks.length + 1;
  return {lanes, total, answer, prompt: total - answer, specials: lanes.length * 2, content: total - lanes.length * 2};
}

function captions(tpl, b) {
  const [ls, lu, la] = b.lanes;
  const heads = `${ls.head}, ${lu.head}, ${la.head}`;
  const ends = Array.from(new Set(b.lanes.map((l) => l.end))).join(', ');
  const toks = b.lanes.map((l) => l.toks.length);
  const pLast = b.prompt;
  const answerErr = (ERR * b.answer).toFixed(3);
  const allErr = (ERR * b.total).toFixed(3);
  return [
    `API에 넘기는 messages입니다. system, user, assistant 세 개이고, 각각 역할(role)과 내용(content)으로 되어 있습니다. 이 예는 SFT 데이터 한 건처럼 assistant의 답 "4"까지 들어 있습니다. 아직 모델이 읽을 수 없는 글자 덩어리입니다.`,
    `chat template이 메시지마다 앞에는 역할을 알리는 특수 token(${heads})을, 뒤에는 끝을 알리는 특수 token(${ends})을 붙입니다. 메시지가 3개라서 특수 token은 ${b.specials}개입니다.`,
    `이제 각 메시지의 내용을 token으로 쪼갭니다(쪼갠 모양은 설명용입니다). system은 ${toks[0]}개, user는 ${toks[1]}개, assistant는 ${toks[2]}개이고, 합치면 내용 token이 ${b.content}개입니다. 특수 token ${b.specials}개와 더해 ${b.total}개가 되었습니다.`,
    `세 메시지를 위에서 아래로 이어 붙이면 ${b.total} token짜리 열 하나가 됩니다. 모델은 messages 목록을 보지 않고 이 열만 봅니다. 줄이 나뉜 것은 화면 때문이고, 실제로는 한 줄입니다. 칸 아래 숫자는 열에서의 자리 번호입니다.`,
    `같은 열이 SFT 데이터 한 건으로도 쓰입니다. 모든 자리에서 다음 token을 맞히게 하되, 오차는 답 구간(${pLast + 1}~${b.total}번, 초록)에만 둡니다. 1~${pLast}번(회색)은 질문 구간이라 오차에서 뺍니다. ${b.total}번 ${la.end}는 모델이 답을 끝내는 법을 배우는 자리입니다.`,
    `정답 token에 준 확률이 0.5이면 token 하나의 오차는 ${ERR}입니다. 오차를 둔 ${b.answer} token의 합은 ${ERR} × ${b.answer} = ${answerErr}이고, 질문 구간 ${pLast} token은 오차를 두지 않아 '-'입니다. 열 전체에 오차를 두었다면 ${ERR} × ${b.total} = ${allErr}였을 것입니다.`,
    `서빙할 때도 template은 같은 틀로 질문 구간(1~${pLast}번, ${la.head}까지)만 만들어 모델에 넘깁니다. 모델은 ${pLast + 1}번 자리부터 token을 직접 냅니다. ${la.end}를 내면 답이 끝납니다. 점선 칸이 모델이 내는 자리이고, 학습 때 오차를 둔 자리와 같습니다. template이 학습 때와 다르면 모델은 처음 보는 형식을 받게 됩니다.`,
  ];
}

const LABELS = [
  '1. API에 넘기는 messages',
  '2. 역할 token을 붙임',
  '3. 내용을 token으로 쪼갬',
  '4. 하나의 token 열로 이어 붙임',
  '5. SFT: 오차를 둘 곳 고르기',
  '6. SFT: 오차 계산',
  '7. 서빙: 질문 구간만 만들어 넘김',
];

const LEGENDS = [
  '점선 칸: 아직 쪼개지 않은 내용',
  '굵은 칸: 특수 token · 점선 칸: 아직 쪼개지 않은 내용',
  '굵은 칸: 특수 token · 얇은 칸: 내용 token',
  '굵은 칸: 특수 token · 얇은 칸: 내용 token · 아래 숫자: 열의 자리',
  '회색: 오차를 두지 않음 · 초록: 오차를 둠',
  '회색: 오차를 두지 않음 · 초록: 오차를 둠',
  '실선: template이 만들어 주는 부분 · 초록 점선: 모델이 직접 내는 token',
];

function chipLook(kind, color, state) {
  const surface = 'var(--ifm-background-surface-color)';
  if (state === 'mask') {
    return {fill: 'var(--ifm-color-emphasis-100)', stroke: 'var(--ifm-color-emphasis-300)', sw: 1, dash: 'none', tfill: 'var(--ifm-color-emphasis-600)', tw: 400};
  }
  if (state === 'loss') {
    return {fill: `color-mix(in srgb, var(--vok) 26%, ${surface})`, stroke: 'var(--vok)', sw: 2.5, dash: 'none', tfill: 'var(--ifm-font-color-base)', tw: kind === 'end' ? 700 : 400};
  }
  if (state === 'gen') {
    return {fill: surface, stroke: 'var(--vok)', sw: 2, dash: '4 3', tfill: 'var(--ifm-font-color-base)', tw: kind === 'end' ? 700 : 400};
  }
  if (kind === 'block') {
    return {fill: surface, stroke: 'var(--ifm-color-emphasis-500)', sw: 1.2, dash: '4 3', tfill: 'var(--ifm-font-color-base)', tw: 400};
  }
  if (kind === 'head' || kind === 'end') {
    return {fill: `color-mix(in srgb, ${color} 30%, ${surface})`, stroke: color, sw: 2.2, dash: 'none', tfill: 'var(--ifm-font-color-base)', tw: 700};
  }
  return {fill: `color-mix(in srgb, ${color} 10%, ${surface})`, stroke: color, sw: 1.2, dash: 'none', tfill: 'var(--ifm-font-color-base)', tw: 400};
}

function Chip({x, y, w, label, look, show, under, underOk, still, tip}) {
  const tr = still ? 'none' : 'transform 900ms ease, opacity 600ms ease';
  const extra = show && tip ? tip : {};
  return (
    <g {...extra} style={{...extra.style, transform: `translate(${x}px, ${y}px)`, opacity: show ? 1 : 0, transition: tr, pointerEvents: show ? undefined : 'none'}}>
      <rect
        width={w}
        height={24}
        pointerEvents="all"
        rx={6}
        style={{fill: look.fill, stroke: look.stroke, strokeWidth: look.sw, strokeDasharray: look.dash, transition: still ? 'none' : 'fill 500ms ease, stroke 500ms ease'}}
      />
      <text x={w / 2} y={16} textAnchor="middle" style={{fill: look.tfill, fontSize: 12, fontWeight: look.tw}}>{label}</text>
      <text x={w / 2} y={36} textAnchor="middle" className={s.ts} style={{fill: underOk ? 'var(--vok)' : 'var(--ifm-color-emphasis-700)', fontWeight: underOk ? 700 : 400, opacity: under ? 1 : 0, transition: still ? 'none' : 'opacity 500ms ease'}}>{under || ' '}</text>
    </g>
  );
}

export default function ChatTemplateAnim() {
  const [tplId, setTplId] = useState('a');
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

  const tpl = TEMPLATES.find((t) => t.id === tplId) || TEMPLATES[0];
  const b = build(tpl);
  const caps = captions(tpl, b);
  const last = caps.length - 1;
  const ph = Math.min(i, last);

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
    const id = setInterval(() => setI((k) => (k >= last ? 0 : k + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const pick = (id) => {
    setTplId(id);
    setI(0);
  };

  // 열 자리 번호(칸 아래 글자)와 색 상태를 단계별로 정한다.
  const stateOf = (loss) => {
    if (ph === 4 || ph === 5) return loss ? 'loss' : 'mask';
    if (ph === 6 && loss) return 'gen';
    return 'base';
  };
  const underOf = (idx, loss) => {
    if (ph < 3) return '';
    if (ph === 5) return loss ? String(ERR) : '-';
    if (ph === 6 && loss) return '생성';
    return String(idx);
  };

  // hover 풀이: 칸의 종류와 단계에 따라 달라진다.
  const lossNote = (loss) => {
    if (ph === 4 || ph === 5) return loss ? ' 이 자리는 답 구간이라 오차를 둡니다.' : ' 이 자리는 질문 구간이라 오차를 두지 않습니다.';
    if (ph === 6) return loss ? ' 서빙할 때는 모델이 이 자리를 직접 냅니다.' : ' 서빙할 때는 template이 이 자리까지 만들어 넘깁니다.';
    return '';
  };
  const headTip = (l) => tipProps(`${l.role} 메시지가 시작된다는 역할 표시이고, token 하나입니다. 뒤에 오는 내용이 ${l.role}의 말이라고 알립니다.${lossNote(false)}`);
  const endTip = (l) =>
    tipProps(
      l.endLoss
        ? `assistant 메시지가 끝났다는 표시이고, token 하나입니다. 모델이 답을 끝내는 법을 배우는 자리입니다.${lossNote(true)}`
        : `${l.role} 메시지가 끝났다는 표시이고, token 하나입니다.${lossNote(false)}`
    );
  const tokTip = (t) => tipProps(`${t.label}: 내용 token입니다. 쪼갠 모양은 설명용이고 실제 모델은 다르게 쪼갤 수 있습니다.${lossNote(t.loss)}`);
  const blockTip = (l) => tipProps(`${l.role} 메시지의 내용입니다. 아직 token으로 쪼개지 않은 글자 덩어리입니다.`);

  const errShown = ph === 5;
  const lossShown = ph === 4 || ph === 5;

  return (
    <Viz
      title="messages가 chat template을 거쳐 token 열이 되는 과정"
      caption="같은 과정을 자동으로 되풀이해 보여 줍니다. 특수 token 이름과 token을 쪼갠 모양은 설명용이고, 오차 0.693은 본문 계산과 같은 가정(정답 token에 준 확률 0.5)입니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setI(0); }}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, ph - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, ph + 1)); }}>Next</Btn>
        <span className={s.ts}>{ph + 1} / {caps.length}</span>
      </Controls>
      <Controls>
        {TEMPLATES.map((t) => (
          <Btn key={t.id} on={t.id === tplId} onClick={() => pick(t.id)}>{t.button}</Btn>
        ))}
      </Controls>
      <div className={s.tipWrap}>
      <div style={{overflowX: 'auto'}}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        style={{maxWidth: 520, margin: '0 auto', display: 'block'}}
        role="img"
        aria-label="system, user, assistant 메시지에 역할 token과 끝 token이 붙고 내용이 token으로 쪼개져 하나의 token 열이 되며, SFT에서는 답 구간에만 오차가 걸리는 과정"
      >
        <text x={PAD} y={18} className={s.t} style={{fontWeight: 700}}>{LABELS[ph]}</text>
        {b.lanes.map((l, li) => {
          const T = TOP + li * PITCH;
          const cy = T + 22;
          const key = (k) => `${tplId}-${li}-${k}`;
          return (
            <g key={key('lane')}>
              <rect
                x={6}
                y={T}
                width={W - 12}
                height={64}
                rx={8}
                style={{fill: 'var(--ifm-background-surface-color)', stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}}
              />
              <g {...tipProps({system: 'system 메시지는 모델에게 역할과 규칙을 알리는 지시입니다.', user: 'user 메시지는 사용자가 한 말입니다.', assistant: 'assistant 메시지는 모델의 답입니다. SFT 데이터에서는 이 부분이 정답입니다.'}[l.role])}>
                <text x={PAD} y={T + 15} className={s.ts} style={{fontWeight: 700, fill: l.color}}>{l.role} 메시지</text>
                <rect x={PAD - 2} y={T + 4} width={90} height={15} fill="none" pointerEvents="all" />
              </g>
              <Chip
                x={PAD} y={cy} w={l.headW} label={l.head}
                look={chipLook('head', l.color, stateOf(false))}
                show={ph >= 1} under={underOf(l.headIdx, false)} underOk={false} still={still} tip={headTip(l)}
              />
              <Chip
                x={ph === 0 ? PAD : l.blockX1} y={cy} w={l.blockW} label={l.text}
                look={chipLook('block', l.color, 'base')}
                show={ph <= 1} under="" underOk={false} still={still} tip={blockTip(l)}
              />
              {l.toks.map((t, k) => (
                <Chip
                  key={key(`t${k}`)}
                  x={t.x} y={cy} w={t.w} label={t.label}
                  look={chipLook('tok', l.color, stateOf(t.loss))}
                  show={ph >= 2} under={underOf(t.idx, t.loss)} underOk={errShown && t.loss} still={still} tip={tokTip(t)}
                />
              ))}
              <Chip
                x={ph >= 2 ? l.endX2 : l.endX1} y={cy} w={l.endW} label={l.end}
                look={chipLook('end', l.color, stateOf(l.endLoss))}
                show={ph >= 1} under={underOf(l.endIdx, l.endLoss)} underOk={errShown && l.endLoss} still={still} tip={endTip(l)}
              />
              {ph === 3 && li < 2 ? (
                <text x={W - 14} y={T + 58} textAnchor="end" className={s.ts}>아래 줄로 이어짐</text>
              ) : null}
            </g>
          );
        })}
        <text x={PAD} y={252} className={s.ts}>{LEGENDS[ph]}</text>
      </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="messages" value={`${b.lanes.length}개`} />
        <Stat label="특수 token" value={ph >= 1 ? `${b.specials}개` : '-'} />
        <Stat label="token 열의 길이" value={ph >= 2 ? `${b.total} token` : '-'} />
        <Stat label="오차를 두는 token" value={lossShown ? `${b.answer} / ${b.total}` : '-'} />
        <Stat label="오차 합" value={errShown ? (ERR * b.answer).toFixed(3) : '-'} tone={errShown ? 'good' : undefined} />
      </Stats>
      <Note>{caps[ph]}</Note>
    </Viz>
  );
}
