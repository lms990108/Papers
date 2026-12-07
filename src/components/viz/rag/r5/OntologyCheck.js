import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 추출기가 낸 트리플 7개를 온톨로지 검사에 한 개씩 통과시킨다.
// 검사 수준 3가지: 검사 없음 / 종류(domain·range) / 종류 + 카디널리티(Team당 LEADS 최대 1).
// 목록은 고정이고 무작위는 없다. 카디널리티는 "먼저 통과한 트리플"만 센다(뒤에 온 것이 거절됨).
//
// 레이아웃: 좁은 화면에서는 온톨로지 패널이 위, 트리플 목록이 아래로 쌓인다(grid auto-fit).
//   온톨로지 SVG viewBox 260 x 292
//     상자 x 20~130, 높이 36: Person y 10, Team y 120, Rule y 230
//     LEADS 화살표 x 45, MEMBER_OF x 105 (y 46 -> 120), MANAGES x 75 (y 156 -> 230)

const W = 260;
const H = 292;
const STEP_MS = 2000;

const SIG = {
  LEADS: ['Person', 'Team'],
  MEMBER_OF: ['Person', 'Team'],
  MANAGES: ['Team', 'Rule'],
};

const TRIPLES = [
  {s: '김민수', sc: 'Person', r: 'LEADS', o: '인사팀', oc: 'Team', ok: true},
  {s: '인사팀', sc: 'Team', r: 'MANAGES', o: '연차 규정', oc: 'Rule', ok: true},
  {s: '박지영', sc: 'Person', r: 'MEMBER_OF', o: '인사팀', oc: 'Team', ok: true},
  {s: '연차 규정', sc: 'Rule', r: 'LEADS', o: '김민수', oc: 'Person', ok: false, why: '규정이 사람을 이끈다는 말은 사실이 될 수 없습니다.'},
  {s: '연차 규정', sc: 'Rule', r: 'MANAGES', o: '인사팀', oc: 'Team', ok: false, why: '방향이 뒤집혔습니다. 실제로는 인사팀이 연차 규정을 관리합니다.'},
  {s: '이서연', sc: 'Person', r: 'LEADS', o: '인사팀', oc: 'Team', ok: false, why: '이서연은 지난해까지의 팀장입니다. 지금 팀장은 김민수입니다.'},
  {s: '인사팀', sc: 'Team', r: 'MANAGES', o: '출장비 정산', oc: 'Rule', ok: false, why: '출장비 정산은 재무팀 업무입니다. 종류는 맞지만 사실이 아닙니다.'},
];
const LAST = TRIPLES.length;

const LEVELS = [
  {id: 'none', t: '검사 없음'},
  {id: 'type', t: '종류 (domain·range)'},
  {id: 'full', t: '종류 + 카디널리티'},
];

// level 수준으로 앞의 upto개를 검사한 결과 배열을 만든다.
function evaluate(level, upto) {
  const leaders = {}; // 통과한 LEADS의 Team -> 팀장
  const out = [];
  for (let i = 0; i < upto; i += 1) {
    const t = TRIPLES[i];
    let verdict = 'pass';
    let reason = '';
    if (level !== 'none') {
      const [S, O] = SIG[t.r];
      const parts = [];
      if (t.sc !== S) parts.push(`주어가 ${t.sc}: ${t.r}의 주어는 ${S}`);
      if (t.oc !== O) parts.push(`목적어가 ${t.oc}: ${t.r}의 목적어는 ${O}`);
      if (parts.length) {
        verdict = 'reject';
        reason = parts.join(' / ');
      }
    }
    if (verdict === 'pass' && level === 'full' && t.r === 'LEADS') {
      if (leaders[t.o]) {
        verdict = 'reject';
        reason = `${t.o}의 LEADS가 이미 있음(${leaders[t.o]}). Team당 최대 1`;
      } else {
        leaders[t.o] = t.s;
      }
    }
    out.push({t, verdict, reason});
  }
  return out;
}

// hover 풀이
const LEVEL_TIPS = {
  none: '검사 없이 추출기가 낸 트리플을 모두 그래프에 넣습니다.',
  type: '관계마다 정해 둔 주어 종류와 목적어 종류에 맞는지 봅니다. 예를 들어 LEADS의 주어는 Person, 목적어는 Team이어야 합니다.',
  full: '종류 검사에 개수 검사를 더합니다. Team 하나에 LEADS는 최대 한 명이라, 먼저 통과한 팀장이 있으면 뒤에 온 팀장은 거절합니다.',
};
const KIND_TIPS = {
  wait: '아직 검사하지 않은 트리플입니다.',
  pass: '검사를 통과했고 사실도 맞는 트리플입니다.',
  reject: '검사가 거절한 트리플입니다. 그래프에 들어가지 못합니다.',
  leak: '검사는 통과했지만 사실이 틀린 트리플입니다. 종류와 개수만 보는 검사로는 걸러지지 않습니다.',
};

const COLOR = {
  pass: 'var(--vok)',
  reject: 'var(--va)',
  leak: 'var(--vbad)',
  wait: 'var(--ifm-color-emphasis-400)',
};

export default function OntologyCheck() {
  const [level, setLevel] = useState('none');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);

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
    const id = setInterval(() => {
      setStep((v) => {
        if (v >= LAST) return v;
        return v + 1;
      });
    }, STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  useEffect(() => {
    if (playing && step >= LAST) setPlaying(false);
  }, [playing, step]);

  const {tipProps, tipLayer} = useSvgTip();
  // HTML 요소에는 도우미가 주는 style을 빼고 쓴다.
  const tp = (text) => {
    const {style, ...rest} = tipProps(text);
    return rest;
  };
  const results = evaluate(level, step);
  const passed = results.filter((r) => r.verdict === 'pass');
  const rejected = results.filter((r) => r.verdict === 'reject');
  const leaked = passed.filter((r) => !r.t.ok);
  const cur = step > 0 ? results[step - 1] : null;

  const chooseLevel = (id) => {
    setLevel(id);
    setStep(0);
    setPlaying(!still);
  };
  const play = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (step >= LAST) setStep(0);
    setPlaying(true);
  };
  const next = () => { setPlaying(false); setStep(Math.min(LAST, step + 1)); };
  const prev = () => { setPlaying(false); setStep(Math.max(0, step - 1)); };
  const reset = () => { setPlaying(false); setStep(0); };

  const curColor = cur ? (cur.verdict === 'reject' ? COLOR.reject : cur.t.ok ? COLOR.pass : COLOR.leak) : null;
  const arrow = (x, y1, y2, rel, tip) => {
    const on = cur && cur.t.r === rel;
    const c = on ? curColor : 'var(--ifm-color-emphasis-500)';
    return (
      <g {...tipProps(tip)}>
        <line x1={x} y1={y1} x2={x} y2={y2} stroke="transparent" strokeWidth={16} pointerEvents="stroke" />
        <line x1={x} y1={y1} x2={x} y2={y2 - 7} stroke={c} strokeWidth={on ? 3 : 2} />
        <polygon points={`${x},${y2} ${x - 6},${y2 - 10} ${x + 6},${y2 - 10}`} fill={c} />
      </g>
    );
  };
  const box = (y, name, tip) => (
    <g {...tipProps(tip)}>
      <rect x={20} y={y} width={110} height={36} rx={8} fill="color-mix(in srgb, var(--vc) 12%, transparent)" stroke="var(--vc)" strokeWidth={1.5} />
      <text x={75} y={y + 23} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{name}</text>
      <TipMark x={75} y={y + 23} text={name} bold />
    </g>
  );

  let note;
  if (!cur) {
    note = '아직 검사 전입니다. 재생하거나 다음 걸음을 누르면 트리플이 한 개씩 검사됩니다.';
  } else if (cur.verdict === 'reject') {
    note = `${step}번째 트리플은 거절됩니다. ${cur.reason}.`;
  } else if (cur.t.ok) {
    note = `${step}번째 트리플은 종류도 맞고 사실도 맞아 통과합니다.`;
  } else if (level === 'none') {
    note = `${step}번째 트리플은 검사가 없어서 그대로 들어갑니다. ${cur.t.why}`;
  } else {
    note = `${step}번째 트리플은 이 검사 수준에서 통과합니다. ${cur.t.why}`;
  }
  if (step === LAST) {
    note += leaked.length > 0
      ? ` 끝났습니다. 통과한 ${passed.length}개 중 사실이 틀린 것이 ${leaked.length}개 남았고, 이 수준의 검사로는 걸러지지 않습니다.`
      : ' 끝났습니다.';
  }

  return (
    <Viz
      title="온톨로지 검사가 걸러 내는 것과 통과시키는 것"
      caption="왼쪽이 온톨로지(종류와 관계의 약속)이고 오른쪽이 추출기가 낸 트리플 7개입니다. 초록은 통과한 맞는 사실, 파랑은 검사가 거절한 것, 빨강은 통과했지만 사실이 틀린 것입니다. 검사 수준을 바꿔 가며 빨강이 몇 개 남는지 보세요. 종류와 카디널리티를 모두 켜도 마지막 트리플이 빨강으로 남습니다."
    >
      <div className={s.tipWrap}>
      <Controls>
        <span className={s.ts}>검사 수준</span>
        {LEVELS.map((l) => (
          <span key={l.id} {...tp(LEVEL_TIPS[l.id])}>
            <Btn on={level === l.id} onClick={() => chooseLevel(l.id)}>{l.t}</Btn>
          </span>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={play}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={prev}>이전 걸음</Btn>
        <Btn onClick={next}>다음 걸음</Btn>
        <Btn onClick={reset}>처음으로</Btn>
      </Controls>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 12, alignItems: 'start'}}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="온톨로지: Person, Team, Rule 세 종류와 LEADS, MEMBER_OF, MANAGES 관계의 방향">
          {arrow(45, 46, 120, 'LEADS', 'LEADS: 사람이 팀을 이끈다는 관계입니다. 주어는 Person, 목적어는 Team이고 Team 하나에 최대 한 명입니다.')}
          {arrow(105, 46, 120, 'MEMBER_OF', 'MEMBER_OF: 사람이 팀에 속한다는 관계입니다. 팀원은 여러 명일 수 있습니다.')}
          {arrow(75, 156, 230, 'MANAGES', 'MANAGES: 팀이 규정을 관리한다는 관계입니다. 주어는 Team, 목적어는 Rule입니다.')}
          {box(10, 'Person', 'Person: 사람 종류입니다. 김민수, 박지영, 이서연이 여기에 속합니다.')}
          {box(120, 'Team', 'Team: 팀 종류입니다. 인사팀이 여기에 속합니다.')}
          {box(230, 'Rule', 'Rule: 규정 종류입니다. 연차 규정과 출장비 정산이 여기에 속합니다.')}
          <text x={140} y={62} className={s.t} style={{fontWeight: 700}}>LEADS</text>
          <text x={140} y={77} className={s.ts}>Person → Team</text>
          <text x={140} y={92} className={s.ts}>Team당 최대 1명</text>
          <text x={140} y={112} className={s.t} style={{fontWeight: 700}}>MEMBER_OF</text>
          <text x={140} y={190} className={s.t} style={{fontWeight: 700}}>MANAGES</text>
          <text x={140} y={205} className={s.ts}>Team → Rule</text>
          <text x={130} y={284} textAnchor="middle" className={s.ts}>세 종류는 서로 겹치지 않음</text>
        </svg>
        <div>
          {TRIPLES.map((t, i) => {
            const res = i < step ? results[i] : null;
            let kind = 'wait';
            if (res) kind = res.verdict === 'reject' ? 'reject' : t.ok ? 'pass' : 'leak';
            const label = {wait: '대기', pass: '통과', reject: '거절', leak: '통과, 사실 아님'}[kind];
            const isCur = i === step - 1;
            return (
              <div
                key={i}
                {...tp(`주어 ${t.s}(${t.sc}), 목적어 ${t.o}(${t.oc}). ${KIND_TIPS[kind]}`)}
                style={{
                  cursor: 'help',
                  marginBottom: 6,
                  padding: '5px 8px',
                  borderRadius: 8,
                  border: `${kind === 'leak' ? 2.5 : isCur ? 2 : 1}px solid ${COLOR[kind]}`,
                  background: kind === 'wait' ? 'transparent' : `color-mix(in srgb, ${COLOR[kind]} ${kind === 'leak' ? 16 : 9}%, transparent)`,
                  opacity: kind === 'wait' ? 0.6 : 1,
                  fontSize: '0.8rem',
                  lineHeight: 1.4,
                }}
              >
                <div style={{display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap'}}>
                  <span>
                    {i + 1}. ({t.s}:{t.sc}) <b>{t.r}</b> ({t.o}:{t.oc})
                  </span>
                  <b style={{color: kind === 'wait' ? 'var(--ifm-color-emphasis-600)' : COLOR[kind], whiteSpace: 'nowrap'}}>{label}</b>
                </div>
                {kind === 'reject' ? <div style={{color: 'var(--ifm-color-emphasis-800)'}}>{res.reason}</div> : null}
                {kind === 'leak' ? <div style={{color: 'var(--vbad)', fontWeight: 600}}>{t.why}</div> : null}
              </div>
            );
          })}
        </div>
      </div>
      <Stats>
        <Stat label="검사한 트리플" value={`${step} / ${LAST}`} />
        <Stat label="통과" value={passed.length} tone="good" />
        <Stat label="거절" value={rejected.length} />
        <Stat label="통과한 틀린 사실" value={leaked.length} tone={leaked.length > 0 ? 'bad' : undefined} />
      </Stats>
      {tipLayer}
      </div>
      <Note>{note}</Note>
    </Viz>
  );
}
