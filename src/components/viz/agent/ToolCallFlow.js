import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// tool calling 한 바퀴를 step 단위로 따라간다.
// 왼쪽: 지금 일하는 쪽(모델 / harness / 도구). 오른쪽: 모델을 부를 때마다 통째로 보내는 메시지 목록.
// 모델이 하는 일은 "글(도구 호출)을 출력"뿐이고, 실행·검증·결과 붙이기는 harness가 한다.
// 시나리오 둘: 정상(병렬 호출 2개), 오류(인자가 틀려 오류 문구를 결과로 돌려주고 모델이 고쳐 재호출).
// 도구는 문서의 예와 같다: get_leave_balance, get_holidays.

const W = 520;
const MX = 132;
const MW = W - MX - 4;
const LINE = 15;
const GAP = 6;
const TOP = 26;
const STEP_MS = 3200;

const ROLE = {
  user: {name: '사용자', color: 'var(--vc)'},
  model: {name: '모델 출력', color: 'var(--va)'},
  result: {name: '도구 결과', color: 'var(--vb)'},
};

const ACTORS = [
  {id: 'model', name: '모델', sub: '글을 출력', color: 'var(--va)'},
  {id: 'harness', name: 'harness', sub: '실행하고 전달', color: 'var(--vok)'},
  {id: 'tool', name: '도구', sub: '함수·API', color: 'var(--vb)'},
];

const Q = '이번 달 연차 며칠 남았고, 공휴일은 언제야?';
const LEAVE_CALL = 'get_leave_balance(user="me")';
const LEAVE_RES = 'get_leave_balance → {"remaining": 7}';
const HOL_RES = 'get_holidays → {"holidays": ["12-25"]}';
const FINAL = '"연차 7일 남았고, 공휴일은 12월 25일입니다"';

const SCENARIOS = [
  {
    id: 'ok',
    button: '정상',
    msgs: [
      {role: 'user', label: '사용자', lines: [Q]},
      {role: 'model', label: '모델 출력: 도구 호출 2개', lines: [LEAVE_CALL, 'get_holidays(month="2026-12")']},
      {role: 'result', label: '도구 결과 2개 (한 메시지로 돌려줌)', lines: [LEAVE_RES, HOL_RES]},
      {role: 'model', label: '모델 출력: 최종 답', lines: [FINAL]},
    ],
    steps: [
      {
        vis: 1, fresh: 0, active: ['harness'], calls: 0, runs: 0,
        st: {model: '대기', harness: '요청 만듦', tool: '대기'},
        label: '요청을 만든다',
        model: '아직 부르지 않았습니다.',
        harness: '사용자 질문과 도구 정의 2개를 담아 모델을 부를 요청을 만듭니다.',
      },
      {
        vis: 2, fresh: 1, active: ['model'], calls: 1, runs: 0,
        st: {model: '호출 2개 출력', harness: '기다림', tool: '대기'},
        label: '모델 호출 1: 도구 호출을 출력',
        model: '도구 이름과 인자를 적은 호출 2개를 글로 출력합니다. 도구를 실행한 것이 아닙니다. 두 호출은 서로의 결과가 필요 없어서 한 번에 나옵니다.',
        harness: '출력을 받아 메시지 목록에 그대로 붙입니다.',
      },
      {
        vis: 2, fresh: -1, active: ['harness', 'tool'], calls: 1, runs: 2,
        st: {model: '기다림', harness: '실행·검증', tool: '2개 실행'},
        label: 'harness가 두 도구를 실행',
        model: '아무것도 하지 않고 기다립니다.',
        harness: '호출 2개를 읽고 인자를 검사한 뒤 도구를 실행합니다. 서로 독립이라 동시에 돌려도 됩니다. 두 도구 모두 값을 돌려줍니다.',
      },
      {
        vis: 3, fresh: 2, active: ['harness'], calls: 1, runs: 2,
        st: {model: '대기', harness: '결과 붙임', tool: '대기'},
        label: '결과 2개를 한 메시지로 붙인다',
        model: '아직 아무것도 하지 않습니다.',
        harness: '결과 2개를 호출 id로 짝지어 한 메시지에 담아 목록 맨 아래에 붙입니다. 결과를 따로따로 보내지 않습니다.',
      },
      {
        vis: 4, fresh: 3, active: ['model'], calls: 2, runs: 2,
        st: {model: '최종 답 출력', harness: '기다림', tool: '대기'},
        label: '모델 호출 2: 최종 답',
        model: '목록 전체(질문, 호출, 결과)를 읽고 도구 호출 없이 답을 출력합니다.',
        harness: '도구 호출이 없으니 루프를 끝내고 답을 사용자에게 전달합니다.',
      },
    ],
  },
  {
    id: 'err',
    button: '도구 오류를 돌려줘 재시도',
    msgs: [
      {role: 'user', label: '사용자', lines: [Q]},
      {role: 'model', label: '모델 출력: 도구 호출 2개', lines: [LEAVE_CALL, 'get_holidays(month="12월")']},
      {
        role: 'result', err: true, label: '도구 결과 2개 (하나는 오류 표시)',
        lines: [LEAVE_RES, 'get_holidays → 오류: month 형식은 YYYY-MM'],
      },
      {role: 'model', label: '모델 출력: 고친 호출 1개', lines: ['get_holidays(month="2026-12")']},
      {role: 'result', label: '도구 결과 1개', lines: [HOL_RES]},
      {role: 'model', label: '모델 출력: 최종 답', lines: [FINAL]},
    ],
    steps: [
      {
        vis: 1, fresh: 0, active: ['harness'], calls: 0, runs: 0,
        st: {model: '대기', harness: '요청 만듦', tool: '대기'},
        label: '요청을 만든다',
        model: '아직 부르지 않았습니다.',
        harness: '사용자 질문과 도구 정의 2개를 담아 모델을 부를 요청을 만듭니다.',
      },
      {
        vis: 2, fresh: 1, active: ['model'], calls: 1, runs: 0,
        st: {model: '호출 2개 출력', harness: '기다림', tool: '대기'},
        label: '모델 호출 1: 도구 호출을 출력',
        model: '호출 2개를 글로 출력합니다. 그런데 두 번째 호출의 month에 "12월"이라고 적었습니다. 도구가 받는 형식은 YYYY-MM입니다.',
        harness: '출력을 받아 메시지 목록에 그대로 붙입니다.',
      },
      {
        vis: 2, fresh: -1, active: ['harness', 'tool'], calls: 1, runs: 2,
        st: {model: '기다림', harness: '오류를 결과로', tool: '1개 오류'},
        label: '도구 하나가 오류를 낸다',
        model: '아무것도 하지 않고 기다립니다.',
        harness: 'get_leave_balance는 성공합니다. get_holidays는 형식이 맞지 않아 오류 문구를 돌려줍니다. harness는 예외를 던져 멈추지 않고 이 문구를 결과로 취급합니다.',
      },
      {
        vis: 3, fresh: 2, active: ['harness'], calls: 1, runs: 2,
        st: {model: '대기', harness: '결과 붙임', tool: '대기'},
        label: '오류도 결과로 돌려준다',
        model: '아직 아무것도 하지 않습니다.',
        harness: '성공 결과와 오류 문구를 한 메시지에 담고, 오류인 쪽에는 오류라는 표시를 달아 붙입니다. 모델이 읽고 고칠 수 있게 하는 단계입니다.',
      },
      {
        vis: 4, fresh: 3, active: ['model'], calls: 2, runs: 2,
        st: {model: '고친 호출 출력', harness: '기다림', tool: '대기'},
        label: '모델 호출 2: 인자를 고쳐 다시 호출',
        model: '오류 문구를 읽고 month를 "2026-12"로 고쳐 get_holidays 호출 하나만 출력합니다. 연차 결과는 이미 있어서 다시 부르지 않습니다.',
        harness: '출력을 받아 메시지 목록에 붙입니다. 같은 호출이 반복되는지, 최대 단계를 넘었는지도 이때 셉니다.',
      },
      {
        vis: 4, fresh: -1, active: ['harness', 'tool'], calls: 2, runs: 3,
        st: {model: '기다림', harness: '실행', tool: '성공'},
        label: 'harness가 고친 호출을 실행',
        model: '기다립니다.',
        harness: '고친 호출을 실행하고 이번에는 값을 받습니다.',
      },
      {
        vis: 5, fresh: 4, active: ['harness'], calls: 2, runs: 3,
        st: {model: '대기', harness: '결과 붙임', tool: '대기'},
        label: '결과를 붙인다',
        model: '아직 아무것도 하지 않습니다.',
        harness: '결과를 목록 맨 아래에 붙입니다.',
      },
      {
        vis: 6, fresh: 5, active: ['model'], calls: 3, runs: 3,
        st: {model: '최종 답 출력', harness: '기다림', tool: '대기'},
        label: '모델 호출 3: 최종 답',
        model: '목록 전체를 읽고 도구 호출 없이 답을 출력합니다. 오류와 재시도는 목록에 남아 있지만 사용자에게는 답만 갑니다.',
        harness: '루프를 끝내고 답을 전달합니다. 모델 호출은 3번으로 정상 경우보다 한 번 더 들었습니다.',
      },
    ],
  },
];

// hover 설명
const ACTOR_TIP = {
  model: '모델(LLM)은 도구 이름과 인자를 적은 글을 출력합니다. 도구를 실행하지는 않습니다.',
  harness: '모델을 부르고, 출력에서 호출을 읽어 인자를 검사하고, 도구를 실행하고, 결과를 메시지 목록에 붙이는 코드입니다.',
  tool: '실제로 실행되는 함수나 API입니다. 부르는 쪽은 모델이 아니라 harness입니다.',
};
const TIP_ACTORS = '지금 이 step에서 일하는 쪽에 불이 켜집니다. 모델이 하는 일은 글을 출력하는 것뿐이고 나머지는 harness가 합니다.';
const TIP_LIST = '모델은 앞선 호출을 기억하지 못합니다. 그래서 harness는 모델을 부를 때마다 이 목록 전체를 다시 보냅니다.';
const msgTip = (m) => {
  if (m.role === 'user') return '사용자가 한 질문입니다. 목록의 첫 메시지입니다.';
  if (m.role === 'model') {
    return m.label.includes('최종 답')
      ? '도구 호출 없이 쓴 최종 답입니다. 호출이 없으니 루프가 끝나고 답이 사용자에게 갑니다.'
      : '모델이 글로 출력한 도구 호출입니다. 이름과 인자만 적었을 뿐 실행한 것이 아니고, 이 출력도 목록에 붙어 다음 요청에 같이 갑니다.';
  }
  return m.err
    ? '도구 결과를 모은 메시지입니다. 형식이 틀린 호출은 예외를 던지지 않고 오류 문구를 결과로 담았고, 모델이 이 문구를 읽고 인자를 고칩니다.'
    : '도구 결과를 호출마다 짝지어 한 메시지에 담은 것입니다. 모델은 이 결과를 읽고 다음에 무엇을 할지 정합니다.';
};

// 메시지 상자의 높이와 위치는 시나리오마다 미리 계산해 두어 step이 바뀌어도 자리가 움직이지 않게 한다.
const boxH = (m) => 8 + LINE * (1 + m.lines.length) + 4;
const layout = (msgs) => {
  let y = TOP;
  return msgs.map((m) => {
    const h = boxH(m);
    const pos = {y, h};
    y += h + GAP;
    return pos;
  });
};
const LAYOUTS = SCENARIOS.map((sc) => layout(sc.msgs));
const H = Math.max.apply(null, LAYOUTS.map((l) => l[l.length - 1].y + l[l.length - 1].h)) + 8;

const CARD_H = 66;
const CARD_X = 4;
const CARD_W = 118;
const CARD_Y = [26, 26 + CARD_H + 34, 26 + 2 * (CARD_H + 34)];

export default function ToolCallFlow() {
  const [scnId, setScnId] = useState('ok');
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

  const k = SCENARIOS.findIndex((x) => x.id === scnId);
  const sc = SCENARIOS[k];
  const pos = LAYOUTS[k];
  const last = sc.steps.length - 1;
  const ph = sc.steps[Math.min(i, last)];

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
    const id = setInterval(() => setI((v) => (v >= last ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const pick = (id) => {
    setScnId(id);
    setI(0);
  };

  const fade = still ? 'none' : 'opacity 500ms ease';
  const trBox = still ? 'none' : 'fill 400ms ease, stroke 400ms ease, stroke-width 400ms ease';
  const surface = 'var(--ifm-background-surface-color)';
  const arrowOn = (a, b) => ph.active.includes(a) && ph.active.includes(b);

  return (
    <Viz
      title="tool calling 한 바퀴: 모델은 글을 쓰고 harness가 실행한다"
      caption="왼쪽은 지금 일하는 쪽이고 불이 켜진 칸이 이번 step의 주인입니다. 오른쪽은 모델을 부를 때마다 통째로 보내는 메시지 목록이며 굵은 테두리가 이번에 새로 붙은 메시지입니다. 보라는 사용자, 파랑은 모델이 쓴 글, 주황은 도구 결과, 빨강 테두리는 오류가 섞인 결과입니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, i - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, i + 1)); }}>Next</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <span className={s.ts}>{Math.min(i, last) + 1} / {sc.steps.length}</span>
      </Controls>
      <Controls>
        {SCENARIOS.map((x) => (
          <Btn key={x.id} on={x.id === scnId} onClick={() => pick(x.id)}>{x.button}</Btn>
        ))}
      </Controls>
      <div className={s.tipWrap}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        style={{maxWidth: 560, margin: '0 auto', display: 'block'}}
        role="img"
        aria-label="모델이 도구 호출을 글로 출력하면 harness가 도구를 실행하고, 결과나 오류 문구를 메시지 목록에 붙여 모델을 다시 부르는 과정"
      >
        <g {...tipProps(TIP_ACTORS)}>
          <text x={CARD_X} y={16} className={s.ts} style={{fontWeight: 700}}>지금 일하는 쪽</text>
          <TipMark x={CARD_X} y={16} text="지금 일하는 쪽" size={11.5} bold anchor="start" dy={2.5} />
        </g>
        {ACTORS.map((a, n) => {
          const on = ph.active.includes(a.id);
          return (
            <g key={a.id} transform={`translate(${CARD_X}, ${CARD_Y[n]})`} {...tipProps(ACTOR_TIP[a.id])}>
              <rect
                width={CARD_W}
                height={CARD_H}
                rx={8}
                style={{
                  fill: on ? `color-mix(in srgb, ${a.color} 22%, ${surface})` : surface,
                  stroke: on ? a.color : 'var(--ifm-color-emphasis-300)',
                  strokeWidth: on ? 2.5 : 1,
                  transition: trBox,
                }}
                pointerEvents="all"
              />
              <text x={CARD_W / 2} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{a.name}</text>
              <TipMark x={CARD_W / 2} y={20} text={a.name} bold />
              <text x={CARD_W / 2} y={36} textAnchor="middle" className={s.ts}>{a.sub}</text>
              <text x={CARD_W / 2} y={56} textAnchor="middle" className={s.ts} style={{fontWeight: on ? 700 : 400, fill: on ? a.color : undefined}}>{ph.st[a.id]}</text>
            </g>
          );
        })}
        {[0, 1].map((n) => {
          const a = ACTORS[n].id;
          const b = ACTORS[n + 1].id;
          const on = arrowOn(a, b);
          const y0 = CARD_Y[n] + CARD_H;
          const y1 = CARD_Y[n + 1];
          const x = CARD_X + CARD_W / 2;
          return (
            <g key={`ar-${n}`}>
              <line x1={x} y1={y0 + 2} x2={x} y2={y1 - 2} style={{stroke: on ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)', strokeWidth: on ? 2.5 : 1.5, strokeDasharray: on ? 'none' : '3 3'}} />
              <polygon points={`${x},${y1 - 2} ${x - 4},${y1 - 9} ${x + 4},${y1 - 9}`} style={{fill: on ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)'}} />
            </g>
          );
        })}

        <g {...tipProps(TIP_LIST)}>
          <text x={MX} y={16} className={s.ts} style={{fontWeight: 700}}>메시지 목록 (모델을 부를 때마다 통째로 보냄)</text>
          <TipMark x={MX} y={16} text="메시지 목록 (모델을 부를 때마다 통째로 보냄)" size={11.5} bold anchor="start" dy={2.5} />
        </g>
        {sc.msgs.map((m, n) => {
          const role = ROLE[m.role];
          const p = pos[n];
          const vis = n < ph.vis;
          const isNew = n === ph.fresh;
          const edge = m.err ? 'var(--vbad)' : role.color;
          return (
            <g key={`m-${scnId}-${n}`} {...(vis ? tipProps(msgTip(m)) : {})} style={{opacity: vis ? 1 : 0, transition: fade, cursor: vis ? 'help' : undefined}}>
              <rect
                x={MX}
                y={p.y}
                width={MW}
                height={p.h}
                rx={6}
                style={{
                  fill: `color-mix(in srgb, ${edge} 13%, ${surface})`,
                  stroke: isNew ? edge : m.err ? edge : 'var(--ifm-color-emphasis-300)',
                  strokeWidth: isNew ? 2.5 : 1,
                  transition: trBox,
                }}
                pointerEvents="all"
              />
              <text x={MX + 8} y={p.y + 18} className={s.ts} style={{fontWeight: 700, fill: edge}}>{m.label}</text>
              {m.lines.map((ln, j) => (
                <text key={j} x={MX + 8} y={p.y + 18 + LINE * (j + 1)} className={s.t} style={{fontSize: 12}}>{ln}</text>
              ))}
            </g>
          );
        })}
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="모델 호출" value={`${ph.calls}번`} />
        <Stat label="도구 실행" value={`${ph.runs}번`} />
        <Stat label="메시지 목록" value={`${ph.vis}개`} />
      </Stats>
      <Note><b>{ph.label}</b></Note>
      <Note><b>모델이 한 일:</b> {ph.model}</Note>
      <Note><b>harness가 한 일:</b> {ph.harness}</Note>
    </Viz>
  );
}
