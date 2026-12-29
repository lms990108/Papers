import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 같은 질문("세 경쟁사의 가격 정책을 조사해 비교해 줘")을 세 방식으로 한 단계씩 처리한다.
//  - 에이전트 하나: 검색 결과 3건이 한 context에 모두 쌓인다.
//  - orchestrator-worker: 하위 에이전트 3개가 각자 context에서 검색하고 요약 500 token만 lead에 올린다.
//  - handoff: 접수 에이전트가 제어권을 조사 에이전트에 넘기고 멈춘다. 받은 쪽은 앞 대화 200을 받고 혼자 일한다.
// token 값은 설명용이고 문서 "비용과 효과 계산"의 값과 같다.
//   system prompt + 도구 정의 3,000 / 질문 100 / 위임 메시지 300(회사당) / 검색 결과 10,000(회사당) / 요약 500(회사당) / 최종 비교표 500

const W = 540;
const H = 322;
const BASE = 250; // 막대 바닥선
const MAXH = 150; // 35,000 token 높이
const MAXTOK = 35000;
const BW = 76;
const STEP_MS = 2200;

const hpx = (t) => (t / MAXTOK) * MAXH;
const num = (n) => n.toLocaleString('en-US');

// 막대를 이루는 조각. step은 그 조각이 context에 붙는 step.
const FIX = {kind: 'fix', tokens: 3000, step: 0, label: '시스템 prompt와 도구 정의'};
const mk = (kind, tokens, step, label) => ({kind, tokens, step, label});

const MODES = {
  single: {
    label: '에이전트 하나',
    last: 4,
    answer: 0,
    agents: [
      {
        name: '에이전트',
        x: 270,
        items: [
          {...FIX},
          mk('msg', 100, 0, '질문'),
          mk('search', 10000, 1, '경쟁사 1 검색 결과'),
          mk('search', 10000, 2, '경쟁사 2 검색 결과'),
          mk('search', 10000, 3, '경쟁사 3 검색 결과'),
          mk('out', 500, 4, '비교표'),
        ],
        status: () => 'run',
      },
    ],
    arrow: () => null,
    notes: [
      '질문이 도착했습니다. system prompt와 도구 정의 3,000, 질문 100 token으로 context가 3,100입니다.',
      '경쟁사 1의 검색 결과 10,000 token이 context에 붙습니다. 이 결과는 뒤의 모델 호출에서도 계속 같이 들어갑니다.',
      '경쟁사 2의 결과가 더해져 23,100 token입니다. 경쟁사 1의 원문도 그대로 남아 있습니다.',
      '경쟁사 3의 결과까지 쌓여 33,100 token입니다. 에이전트 하나가 원문 30,000 token을 모두 안고 있습니다.',
      '비교표 500 token을 써서 끝납니다. 총 token도, 답을 쓰는 에이전트의 context도 33,600입니다. 이 값이 아래 두 방식의 기준입니다.',
    ],
  },
  orch: {
    label: 'orchestrator-worker',
    last: 4,
    answer: 0,
    agents: [
      {
        name: 'lead',
        x: 80,
        items: [
          {...FIX},
          mk('msg', 100, 0, '질문'),
          mk('msg', 900, 1, '위임 메시지 3개'),
          mk('out', 1500, 3, '요약 3개'),
          mk('out', 500, 4, '비교표'),
        ],
        status: (st) => (st === 4 ? 'done' : st >= 2 ? 'wait' : 'run'),
      },
      ...[1, 2, 3].map((n, i) => ({
        name: `하위 ${n}`,
        x: 215 + i * 112,
        items: [
          {...FIX, step: 1},
          mk('msg', 300, 1, '위임 메시지'),
          mk('search', 10000, 2, `경쟁사 ${n} 검색 결과`),
          mk('out', 500, 3, '요약'),
        ],
        status: (st) => (st < 1 ? 'none' : st >= 3 ? 'done' : 'run'),
      })),
    ],
    arrow: (st) => (st === 1 ? {from: 0, to: [1, 2, 3], text: '위임 300 × 3', color: 'var(--va)'} : st === 3 ? {from: [1, 2, 3], to: 0, text: '요약 500 × 3', color: 'var(--vok)'} : null),
    notes: [
      '질문이 lead에 도착했습니다. lead의 context는 3,100 token입니다.',
      'lead가 회사마다 위임 메시지 300 token을 씁니다(합 900). 하위 에이전트 셋은 system prompt와 도구 정의 3,000을 각자 안고 새로 시작합니다.',
      '하위 에이전트가 각자 자기 context에서 검색합니다. 검색 결과 10,000 token은 하위 에이전트 안에만 쌓이고 lead는 4,000에서 기다립니다.',
      '하위 에이전트가 요약 500 token씩을 돌려주고 끝납니다. lead에는 요약 3개 1,500이 붙어 5,500이 됩니다. 원문 30,000 token은 lead에 오지 않습니다.',
      'lead가 비교표 500 token을 씁니다. lead의 context는 6,000이고 가장 큰 context는 하위 에이전트의 13,800입니다. 대신 총 token은 47,400으로 하나일 때보다 41% 많습니다.',
    ],
  },
  handoff: {
    label: 'handoff',
    last: 5,
    answer: 1,
    agents: [
      {
        name: '접수',
        x: 170,
        items: [{...FIX}, mk('msg', 100, 0, '질문'), mk('msg', 100, 1, 'transfer 호출')],
        status: (st) => (st >= 1 ? 'stop' : 'run'),
      },
      {
        name: '조사',
        x: 370,
        items: [
          {...FIX, step: 1},
          mk('msg', 200, 1, '앞 대화(질문과 transfer)'),
          mk('search', 10000, 2, '경쟁사 1 검색 결과'),
          mk('search', 10000, 3, '경쟁사 2 검색 결과'),
          mk('search', 10000, 4, '경쟁사 3 검색 결과'),
          mk('out', 500, 5, '비교표'),
        ],
        status: (st) => (st < 1 ? 'none' : st >= 5 ? 'done' : 'run'),
      },
    ],
    arrow: (st) => (st === 1 ? {from: 0, to: [1], text: '제어권 이전', color: 'var(--vc)'} : null),
    notes: [
      '질문이 접수 에이전트에 도착했습니다. context는 3,100 token입니다.',
      '접수 에이전트가 transfer 도구를 불러(100 token) 제어권을 넘기고 멈춥니다. 조사 에이전트는 자기 system prompt와 도구 정의 3,000에 앞 대화 200을 받아 시작합니다.',
      '조사 에이전트가 경쟁사 1의 결과 10,000 token을 받습니다. 접수 에이전트는 멈춘 채 3,200에서 변하지 않습니다.',
      '경쟁사 2의 결과가 더해져 23,200 token입니다. 일은 한 에이전트가 이어서 하므로 검색 결과가 그 context에 쌓입니다.',
      '경쟁사 3의 결과까지 쌓여 33,200 token입니다. 에이전트 하나로 처리할 때와 같은 모양입니다.',
      '조사 에이전트가 비교표 500 token을 씁니다. 답을 쓰는 context는 33,700으로 하나일 때와 거의 같습니다. 제어권만 넘어갔고 context는 줄지 않았습니다. 총 token은 36,900입니다.',
    ],
  },
};
const MODE_ORDER = ['single', 'orch', 'handoff'];

// hover 설명
const KIND_TIP = {
  fix: '에이전트마다 따로 실립니다. 에이전트가 늘면 이 3,000 token도 그만큼 더 듭니다.',
  msg: '질문, 위임 메시지, 앞 대화처럼 사람이나 다른 에이전트가 건넨 글입니다.',
  search: '검색해서 읽은 원문입니다. 가장 큰 몫이고 뒤의 모델 호출에서도 계속 다시 들어갑니다.',
  out: '에이전트가 쓴 요약이나 최종 답입니다.',
};
const LEGEND_TIP = {
  fix: 'system prompt(역할과 규칙을 적은 글)와 도구 정의입니다. 에이전트마다 3,000 token으로 가정했습니다.',
  msg: '질문, 위임 메시지, 앞 대화입니다. 사람이나 다른 에이전트가 건넨 글입니다.',
  search: '검색해서 읽은 원문입니다. 회사 한 곳당 10,000 token으로 가정했습니다.',
  out: '하위 에이전트의 요약(500 token)과 최종 비교표(500 token)입니다.',
};
const AGENT_TIP = {
  에이전트: '질문부터 검색, 비교표 작성까지 혼자 처리하는 에이전트 하나입니다. 읽은 결과가 모두 이 context에 쌓입니다.',
  lead: '일을 회사별로 쪼개 하위 에이전트에 맡기고, 돌아온 요약으로 비교표를 쓰는 에이전트입니다.',
  접수: '문의를 받아 조사 에이전트에 제어권을 넘기고 멈추는 에이전트입니다.',
  조사: '제어권을 받아 앞 대화를 이어서 조사하고 사용자에게 직접 답하는 에이전트입니다.',
};
const subTip = (n) => `회사 ${n}만 조사하는 하위 에이전트입니다. 자기 context에서 검색하고, 끝나면 요약 500 token만 lead에 돌려줍니다.`;
const STATUS_TIP = {
  run: '지금 이 step에서 일하고 있습니다.',
  wait: '하위 에이전트의 결과를 기다리는 중입니다. 다음 호출 때 이 context가 그대로 다시 들어갑니다.',
  done: '일을 끝냈습니다.',
  stop: '제어권을 넘기고 멈췄습니다. context는 더 늘지 않습니다.',
  none: '이 step까지는 아직 만들어지지 않았습니다.',
};
const CTX_TIP = '이 에이전트의 context에 지금까지 쌓인 token 수입니다.';
const ARROW_TIP = {
  '위임 300 × 3': 'lead가 회사마다 위임 메시지 300 token을 써서 하위 에이전트에 보냅니다.',
  '요약 500 × 3': '하위 에이전트가 요약 500 token씩을 lead에 돌려줍니다. 원문 10,000 token은 오지 않습니다.',
  '제어권 이전': '접수 에이전트가 transfer 도구를 불러 제어권을 넘깁니다. 받은 에이전트는 앞 대화를 함께 받아 시작합니다.',
};

const FILL = {
  fix: 'color-mix(in srgb, var(--ifm-color-emphasis-500) 55%, transparent)',
  msg: 'color-mix(in srgb, var(--va) 70%, transparent)',
  search: 'color-mix(in srgb, var(--vb) 75%, transparent)',
  out: 'color-mix(in srgb, var(--vok) 75%, transparent)',
};
const STATUS_TEXT = {run: '실행 중', wait: '대기', done: '종료', stop: '멈춤', none: '아직 없음'};

function ctxOf(agent, step) {
  return agent.items.filter((it) => it.step <= step).reduce((a, it) => a + it.tokens, 0);
}

function Arrow({spec, mode, tip}) {
  const agents = MODES[mode].agents;
  const fromL = Array.isArray(spec.from) ? spec.from : [spec.from];
  const toL = Array.isArray(spec.to) ? spec.to : [spec.to];
  const Y = 44;
  const many = fromL.length > 1 ? fromL : toL;
  const one = fromL.length > 1 ? toL[0] : fromL[0];
  const toOne = fromL.length > 1; // 여러 개가 하나로 모이는 화살표(요약 반환)
  const ox = agents[one].x;
  const xs = many.map((i) => agents[i].x);
  const lo = Math.min(ox, ...xs);
  const hi = Math.max(ox, ...xs);
  return (
    <g stroke={spec.color} fill="none" strokeWidth={2} {...tip}>
      {xs.map((x, i) => (
        <path key={i} d={toOne ? `M${x},70 V${Y} H${ox} V68` : `M${ox},70 V${Y} H${x} V68`} />
      ))}
      {xs.map((x, i) => (
        <path key={`hit-${i}`} d={toOne ? `M${x},70 V${Y} H${ox} V68` : `M${ox},70 V${Y} H${x} V68`} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
      ))}
      {toOne ? (
        <polygon points={`${ox},72 ${ox - 6},62 ${ox + 6},62`} fill={spec.color} stroke="none" />
      ) : (
        xs.map((x, i) => <polygon key={i} points={`${x},72 ${x - 6},62 ${x + 6},62`} fill={spec.color} stroke="none" />)
      )}
      <text x={(lo + hi) / 2} y={Y - 8} textAnchor="middle" className={s.ts} fill={spec.color} stroke="none" style={{fill: spec.color, fontWeight: 700}}>
        {spec.text}
      </text>
      <TipMark x={(lo + hi) / 2} y={Y - 8} text={spec.text} size={11.5} bold dy={2.5} />
    </g>
  );
}

export default function MultiAgentFlow() {
  const [mode, setMode] = useState('single');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();
  const M = MODES[mode];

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
    const id = setInterval(() => setStep((v) => Math.min(v + 1, M.last)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, M.last]);

  useEffect(() => {
    if (playing && step >= M.last) setPlaying(false);
  }, [playing, step, M.last]);

  const restart = () => {
    setStep(0);
    try {
      setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      setPlaying(true);
    }
  };
  const choose = (m) => {
    setMode(m);
    restart();
  };
  const manual = (v) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(M.last, v)));
  };

  const ctxs = M.agents.map((a) => ctxOf(a, step));
  const total = ctxs.reduce((a, b) => a + b, 0);
  const answerCtx = ctxs[M.answer];
  const maxCtx = Math.max(...ctxs);
  const atEnd = step === M.last;
  const arrow = M.arrow(step);

  return (
    <Viz
      title="context를 나누면 무엇이 줄고 무엇이 늘어나는가"
      caption="막대 하나가 에이전트 하나의 context입니다. 회색은 system prompt와 도구 정의, 파랑은 질문·위임·앞 대화, 주황은 검색 결과, 초록은 요약과 최종 답입니다. 굵은 테두리는 이번 step에 새로 붙은 조각입니다. token 값은 설명용입니다."
    >
      <Controls>
        <span className={s.ts}>처리 방식</span>
        {MODE_ORDER.map((m) => (
          <Btn key={m} on={mode === m} onClick={() => choose(m)}>{MODES[m].label}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => (playing ? setPlaying(false) : step >= M.last ? restart() : setPlaying(true))}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => manual(step + 1)}>Next</Btn>
        <Btn onClick={() => manual(step - 1)}>Prev</Btn>
        <Btn onClick={restart}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={`${M.label}로 세 경쟁사 가격 정책을 조사할 때 에이전트별 context 크기`}>
        <line x1={20} y1={BASE} x2={W - 20} y2={BASE} stroke="var(--ifm-color-emphasis-500)" />
        {arrow ? <Arrow spec={arrow} mode={mode} tip={tipProps(ARROW_TIP[arrow.text])} /> : null}
        {M.agents.map((a, ai) => {
          const st = a.status(step);
          const visible = st !== 'none';
          const dim = st === 'wait' || st === 'stop';
          let y = BASE;
          const segs = visible ? a.items.filter((it) => it.step <= step) : [];
          return (
            <g key={a.name} opacity={dim ? 0.55 : 1}>
              {segs.map((it, i) => {
                const h = hpx(it.tokens);
                y -= h;
                const isNew = it.step === step;
                return (
                  <rect
                    key={i}
                    x={a.x - BW / 2}
                    y={y}
                    width={BW}
                    height={h}
                    fill={FILL[it.kind]}
                    stroke={isNew ? 'var(--ifm-font-color-base)' : 'var(--ifm-background-color)'}
                    strokeWidth={isNew ? 2 : 0.75}
                    {...tipProps(`${it.label} ${num(it.tokens)} token. ${KIND_TIP[it.kind]}`)}
                  />
                );
              })}
              {visible ? (
                <g {...tipProps(CTX_TIP)}>
                  <rect x={a.x - BW / 2} y={y - 20} width={BW} height={18} fill="none" pointerEvents="all" />
                  <text x={a.x} y={y - 6} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{num(ctxs[ai])}</text>
                  <TipMark x={a.x} y={y - 6} text={num(ctxs[ai])} bold dy={3} />
                </g>
              ) : (
                <rect x={a.x - BW / 2} y={BASE - 28} width={BW} height={28} fill="none" stroke="var(--ifm-color-emphasis-400)" strokeDasharray="4 3" />
              )}
              <g {...tipProps(AGENT_TIP[a.name] || subTip(a.name.replace('하위 ', '')))}>
                <rect x={a.x - BW / 2} y={BASE + 5} width={BW} height={18} fill="none" pointerEvents="all" />
                <text x={a.x} y={BASE + 18} textAnchor="middle" className={s.t}>{a.name}</text>
                <TipMark x={a.x} y={BASE + 18} text={a.name} />
              </g>
              <g {...tipProps(STATUS_TIP[st])}>
                <rect x={a.x - BW / 2} y={BASE + 23} width={BW} height={16} fill="none" pointerEvents="all" />
                <text
                  x={a.x}
                  y={BASE + 34}
                  textAnchor="middle"
                  className={s.ts}
                  style={st === 'run' ? {fill: 'var(--vok)', fontWeight: 700} : undefined}
                >
                  {STATUS_TEXT[st]}
                </text>
              </g>
            </g>
          );
        })}
        {[['fix', '시스템·도구 정의'], ['msg', '질문·위임'], ['search', '검색 결과'], ['out', '요약·답']].map(([k, t], i) => (
          <g key={k} transform={`translate(${28 + i * 128}, ${H - 22})`} {...tipProps(LEGEND_TIP[k])}>
            <rect width={12} height={12} fill={FILL[k]} />
            <rect x={14} y={-2} width={108} height={16} fill="none" pointerEvents="all" />
            <text x={18} y={11} className={s.ts}>{t}</text>
            <TipMark x={18} y={11} text={t} size={11.5} anchor="start" dy={2.5} />
          </g>
        ))}
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="총 token (모든 에이전트 합)" value={num(total)} tone={atEnd && total > 33600 ? 'bad' : undefined} />
        <Stat label={mode === 'orch' ? 'lead의 context' : '답을 쓰는 에이전트의 context'} value={num(answerCtx)} tone={atEnd && answerCtx < 33600 ? 'good' : undefined} />
        <Stat label="가장 큰 한 context" value={num(maxCtx)} />
        <Stat label="step" value={`${step} / ${M.last}`} />
      </Stats>
      <Note>{M.notes[step]}</Note>
    </Viz>
  );
}
