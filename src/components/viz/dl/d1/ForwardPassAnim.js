import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// neural-network.md의 두 단계 계산을 입력에서 출력까지 한 칸씩 자동 재생한다.
// 입력 x = (1, 1), W₁ = [[0.5, -0.2], [0.1, 0.4]] (본문 '계산' 절), W₂ = [[1, 1], [0.5, -1]] (본문 '더 깊이'의 같은 값).
// 이름은 backpropagation.md와 같다: a = 곱하고 더한 점수, h = 활성화를 거친 값, y = 출력.
// 파랑: 곱하고 더하는 단계. 주황: 활성화 단계. 초록/빨강: 합친 한 단계와 같은지 비교한 결과.
//
// 좌표 설계 (viewBox 480 x 336)
//  - 열 중심 x: 입력 44, a 164, h 284, y 404. 상자 64x44이므로 열 사이 빈 틈은 52(예: 78~130)다.
//  - 줄 위쪽: 첫째 줄 30(중심 52), 둘째 줄 110(중심 132). 대각선은 틈 안에서 가로 52, 세로 80이다.
//  - 가중치 글자: 같은 줄 연결은 선 옆(첫째 줄은 위, 둘째 줄은 아래)에, 대각선은 선의 한가운데에 놓는다.
//    대각선이 들어오는 쪽의 반대편에 가로 글자를 두어 서로 겹치지 않는다.
//  - 계산 패널 A: y 178~226. 비교 패널 B: y 238~328.

const X = [1, 1];
const W1 = [[0.5, -0.2], [0.1, 0.4]];
const W2 = [[1, 1], [0.5, -1]];

const W = 480;
const H = 336;
const BW = 64;
const BH = 44;
const CX = {x: 44, a: 164, h: 284, y: 404};
const ROW = [30, 110];
const VA = 'var(--va)';
const VB = 'var(--vb)';
const VOK = 'var(--vok)';
const VBAD = 'var(--vbad)';
const BASE = 'var(--ifm-font-color-base)';
const SURFACE = 'var(--ifm-background-surface-color)';
const STEP_MS = 2800;
const LAST = 6; // 0 시작, 1~2 첫 단계, 3 활성화, 4~5 둘째 단계, 6 비교
const SUB = ['₁', '₂'];

const tr = (v, n = 4) => {
  const r = parseFloat(v.toFixed(n));
  return String(Object.is(r, -0) ? 0 : r);
};
const m = (v) => tr(v).replace('-', '−');
const p = (v) => (v < 0 ? `(${m(v)})` : m(v));
const mv = (M, v) => M.map((row) => row.reduce((acc, w, j) => acc + w * v[j], 0));
const mm = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((acc, w, k) => acc + w * B[k][j], 0)));

// 모드별 숫자를 모두 코드로 계산한다.
function compute(useAct) {
  const a = mv(W1, X);
  const h = useAct ? a.map(Math.tanh) : a;
  const y = mv(W2, h);
  const M = mm(W2, W1);
  const merged = mv(M, X);
  const same = y.every((v, i) => Math.abs(v - merged[i]) < 1e-9);
  return {a, h, y, M, merged, same};
}

function Box({cx, y, title, val, on, cur, color, still}) {
  const stroke = cur ? color : on ? BASE : 'var(--ifm-color-emphasis-400)';
  return (
    <g style={{opacity: on ? 1 : 0.3, transition: still ? 'none' : 'opacity 500ms ease'}}>
      <rect
        x={cx - BW / 2}
        y={y}
        width={BW}
        height={BH}
        rx={6}
        fill={cur ? `color-mix(in srgb, ${color} 14%, ${SURFACE})` : 'none'}
        stroke={stroke}
        strokeWidth={cur ? 3 : 1.5}
      />
      <text x={cx} y={y + 17} textAnchor="middle" className={s.ts} style={{fill: color}}>
        {title}
      </text>
      <text x={cx} y={y + 36} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
        {on ? val : '?'}
      </text>
    </g>
  );
}

// 연결선 하나. state: 'off'(아직), 'done'(지나감), 'act'(지금)
function Edge({x1, y1, x2, y2, state, color, label, labelSide, diagonal}) {
  const stroke = state === 'act' ? color : state === 'done' ? 'var(--ifm-color-emphasis-500)' : 'var(--ifm-color-emphasis-300)';
  const width = state === 'act' ? 2.5 : state === 'done' ? 1.5 : 1;
  const mx = (x1 + x2) / 2;
  const my = diagonal ? (y1 + y2) / 2 : y1 + (labelSide === 'below' ? 12 : -12);
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={width} />
      {state === 'act' ? (
        <g>
          <rect x={mx - 21} y={my - 9} width={42} height={18} rx={9} fill={SURFACE} stroke={color} strokeWidth={1.5} />
          <text x={mx} y={my + 4} textAnchor="middle" className={s.ts} style={{fill: color, fontWeight: 700}}>
            {label}
          </text>
        </g>
      ) : null}
    </g>
  );
}

export default function ForwardPassAnim() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const [useAct, setUseAct] = useState(true);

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
    const id = setInterval(() => setI((k) => (k >= LAST ? 0 : k + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const k = Math.min(Math.max(i, 0), LAST);
  const c = compute(useAct);
  const actName = useAct ? 'tanh' : '그대로';

  // 노드가 만들어지는 단계: a₁ 1, a₂ 2, h 둘 다 3, y₁ 4, y₂ 5
  const aStep = [1, 2];
  const hStep = [3, 3];
  const yStep = [4, 5];

  // 연결선 목록
  const edges = [];
  [0, 1].forEach((t) => {
    [0, 1].forEach((src) => {
      const st = k === aStep[t] ? 'act' : k > aStep[t] ? 'done' : 'off';
      edges.push({
        key: `w1-${t}-${src}`,
        x1: CX.x + BW / 2 + 2,
        y1: ROW[src] + BH / 2,
        x2: CX.a - BW / 2 - 2,
        y2: ROW[t] + BH / 2,
        state: st,
        color: VA,
        label: m(W1[t][src]),
        labelSide: t === 0 ? 'above' : 'below',
        diagonal: src !== t,
      });
    });
    edges.push({
      key: `act-${t}`,
      x1: CX.a + BW / 2 + 2,
      y1: ROW[t] + BH / 2,
      x2: CX.h - BW / 2 - 2,
      y2: ROW[t] + BH / 2,
      state: k === hStep[t] ? 'act' : k > hStep[t] ? 'done' : 'off',
      color: VB,
      label: actName,
      labelSide: 'above',
      diagonal: false,
    });
    [0, 1].forEach((src) => {
      const st = k === yStep[t] ? 'act' : k > yStep[t] ? 'done' : 'off';
      edges.push({
        key: `w2-${t}-${src}`,
        x1: CX.h + BW / 2 + 2,
        y1: ROW[src] + BH / 2,
        x2: CX.y - BW / 2 - 2,
        y2: ROW[t] + BH / 2,
        state: st,
        color: VA,
        label: m(W2[t][src]),
        labelSide: t === 0 ? 'above' : 'below',
        diagonal: src !== t,
      });
    });
  });
  const order = {off: 0, done: 1, act: 2};
  const sorted = edges.slice().sort((e1, e2) => order[e1.state] - order[e2.state]);

  // 계산 패널 A: 지금 단계의 식
  let calcLine = '';
  let calcSub = '';
  if (k === 0) {
    calcLine = `x = (${m(X[0])}, ${m(X[1])})`;
    calcSub = '입력에서 출발합니다. 값을 왼쪽에서 오른쪽으로 한 칸씩 계산합니다.';
  } else if (k <= 2) {
    const t = k - 1;
    calcLine = `a${SUB[t]} = ${p(W1[t][0])} × ${m(X[0])} + ${p(W1[t][1])} × ${m(X[1])} = ${m(c.a[t])}`;
    calcSub = `첫 단계: W₁의 ${t === 0 ? '첫' : '둘째'} 줄을 입력에 곱해서 더합니다.`;
  } else if (k === 3) {
    calcLine = useAct
      ? `h = tanh(a): tanh(${m(c.a[0])}) = ${m(c.h[0])}, tanh(${m(c.a[1])}) = ${m(c.h[1])}`
      : `h = a: ${m(c.h[0])}, ${m(c.h[1])}`;
    calcSub = useAct ? '활성화: 칸마다 tanh를 씌웁니다.' : '활성화 함수가 없습니다: 값을 그대로 넘깁니다.';
  } else if (k <= 5) {
    const t = k - 4;
    calcLine = `y${SUB[t]} = ${p(W2[t][0])} × ${m(c.h[0])} + ${p(W2[t][1])} × ${m(c.h[1])} = ${m(c.y[t])}`;
    calcSub = `둘째 단계: W₂의 ${t === 0 ? '첫' : '둘째'} 줄을 h에 곱해서 더합니다.`;
  } else {
    calcLine = `y = (${m(c.y[0])}, ${m(c.y[1])})`;
    calcSub = '한 바퀴가 끝났습니다. 아래에서 두 단계를 한 단계로 합친 계산과 견줍니다.';
  }

  const notes = [
    `입력 x = (1, 1)입니다. 첫 단계의 W₁은 첫 줄 (0.5, −0.2), 둘째 줄 (0.1, 0.4)이고, 둘째 단계의 W₂는 첫 줄 (1, 1), 둘째 줄 (0.5, −1)입니다. 지금은 활성화 ${useAct ? 'tanh를 끼운' : '없는'} 경우입니다.`,
    `첫 단계의 첫 칸: a₁ = 0.5 × 1 + (−0.2) × 1 = ${m(c.a[0])}. 본문 '계산' 절의 첫 칸과 같은 계산입니다.`,
    `첫 단계의 둘째 칸: a₂ = 0.1 × 1 + 0.4 × 1 = ${m(c.a[1])}. 점수 a = (0.3, 0.5)가 나왔습니다.`,
    useAct
      ? `활성화: tanh(0.3) = ${m(c.h[0])}, tanh(0.5) = ${m(c.h[1])}. 값이 −1과 1 사이로 눌렸고 큰 값일수록 더 눌렸습니다. 두 번째 값 0.4621은 역전파 문서의 h와 같은 계산입니다.`
      : `활성화 함수가 없으므로 h = a = (0.3, 0.5)를 그대로 다음 단계로 넘깁니다.`,
    `둘째 단계의 첫 칸: y₁ = 1 × ${m(c.h[0])} + 1 × ${m(c.h[1])} = ${m(c.y[0])}.`,
    `둘째 단계의 둘째 칸: y₂ = 0.5 × ${m(c.h[0])} + (−1) × ${m(c.h[1])} = ${m(c.y[1])}. 출력 y = (${m(c.y[0])}, ${m(c.y[1])})가 나왔습니다.`,
    c.same
      ? `두 단계의 곱셈표를 하나로 합친 W₂W₁ = [[${m(c.M[0][0])}, ${m(c.M[0][1])}], [${m(c.M[1][0])}, ${m(c.M[1][1])}]]를 x에 곱하면 (${m(c.merged[0])}, ${m(c.merged[1])})이고, 실제 출력 y = (${m(c.y[0])}, ${m(c.y[1])})와 같습니다. 활성화 함수가 없으면 단계를 몇 개 쌓아도 한 단계로 합쳐집니다.`
      : `두 단계의 곱셈표를 하나로 합친 W₂W₁ = [[${m(c.M[0][0])}, ${m(c.M[0][1])}], [${m(c.M[1][0])}, ${m(c.M[1][1])}]]를 x에 곱하면 (${m(c.merged[0])}, ${m(c.merged[1])})이지만, 실제 출력은 y = (${m(c.y[0])}, ${m(c.y[1])})로 다릅니다. tanh가 칸마다 다른 비율로 값을 눌러서 곱셈표 하나로 대신할 수 없습니다.`,
  ];

  const compare = k === LAST;
  const verdictColor = c.same ? VOK : VBAD;
  const fade = still ? 'none' : 'opacity 500ms ease';

  const nodes = [
    {key: 'x0', col: 'x', r: 0, title: 'x₁', val: m(X[0]), on: true, cur: k === 0, color: VA},
    {key: 'x1', col: 'x', r: 1, title: 'x₂', val: m(X[1]), on: true, cur: k === 0, color: VA},
    {key: 'a0', col: 'a', r: 0, title: 'a₁', val: m(c.a[0]), on: k >= 1, cur: k === 1, color: VA},
    {key: 'a1', col: 'a', r: 1, title: 'a₂', val: m(c.a[1]), on: k >= 2, cur: k === 2, color: VA},
    {key: 'h0', col: 'h', r: 0, title: 'h₁', val: m(c.h[0]), on: k >= 3, cur: k === 3, color: VB},
    {key: 'h1', col: 'h', r: 1, title: 'h₂', val: m(c.h[1]), on: k >= 3, cur: k === 3, color: VB},
    {key: 'y0', col: 'y', r: 0, title: 'y₁', val: m(c.y[0]), on: k >= 4, cur: k === 4, color: VA},
    {key: 'y1', col: 'y', r: 1, title: 'y₂', val: m(c.y[1]), on: k >= 5, cur: k === 5, color: VA},
  ];

  return (
    <Viz
      title="순방향 계산 한 바퀴: 곱하고 더하고, 활성화를 거쳐, 다시 곱하고 더합니다"
      caption="입력 (1, 1)이 두 단계를 지나 출력이 되는 과정을 자동으로 되풀이합니다. 파랑은 곱하고 더하는 단계, 주황은 활성화 단계입니다. 위 버튼으로 활성화 함수가 있을 때와 없을 때를 바꿔 같은 단계에서 비교할 수 있습니다. 숫자는 소수 넷째 자리로 반올림해 보여 주므로 계산이 끝자리에서 1쯤 어긋날 수 있습니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, k - 1)); }}>이전</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(LAST, k + 1)); }}>다음</Btn>
        <Btn on={!useAct} onClick={() => setUseAct(false)}>활성화 없음</Btn>
        <Btn on={useAct} onClick={() => setUseAct(true)}>tanh 있음</Btn>
        <span className={s.ts}>{k + 1} / {LAST + 1}</span>
      </Controls>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label="입력 두 개가 가중치를 곱해 더해져 두 개의 점수가 되고, 활성화 함수를 거쳐 다시 곱하고 더해져 출력 두 개가 되는 순방향 계산. 마지막에 두 단계를 한 단계로 합친 계산과 견준다."
      >
        <text x={CX.x} y={16} textAnchor="middle" className={s.ts}>입력</text>
        <text x={CX.a} y={16} textAnchor="middle" className={s.ts}>곱하고 더함</text>
        <text x={CX.h} y={16} textAnchor="middle" className={s.ts}>활성화 뒤</text>
        <text x={CX.y} y={16} textAnchor="middle" className={s.ts}>곱하고 더함</text>

        {sorted.map(({key, ...e}) => (
          <Edge key={key} {...e} />
        ))}

        {nodes.map((nd) => (
          <Box
            key={nd.key}
            cx={CX[nd.col]}
            y={ROW[nd.r]}
            title={nd.title}
            val={nd.val}
            on={nd.on}
            cur={nd.cur}
            color={nd.color}
            still={still}
          />
        ))}

        <rect x={8} y={178} width={464} height={48} rx={8} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeWidth={1.5} />
        <text x={W / 2} y={199} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
          {calcLine}
        </text>
        <text x={W / 2} y={217} textAnchor="middle" className={s.ts}>
          {calcSub}
        </text>

        <g>
          <rect
            x={8}
            y={238}
            width={464}
            height={90}
            rx={8}
            fill={compare ? `color-mix(in srgb, ${verdictColor} 10%, ${SURFACE})` : 'none'}
            stroke={compare ? verdictColor : 'var(--ifm-color-emphasis-300)'}
            strokeWidth={compare ? 2.5 : 1.5}
            style={{transition: fade}}
          />
          {compare ? (
            <g>
              <text x={W / 2} y={258} textAnchor="middle" className={s.t}>
                {`W₂W₁ = [[${m(c.M[0][0])}, ${m(c.M[0][1])}], [${m(c.M[1][0])}, ${m(c.M[1][1])}]]`}
              </text>
              <text x={W / 2} y={278} textAnchor="middle" className={s.t}>
                {`한 단계로 합친 계산 W₂W₁ x = (${m(c.merged[0])}, ${m(c.merged[1])})`}
              </text>
              <text x={W / 2} y={298} textAnchor="middle" className={s.t}>
                {`실제 두 단계 출력 y = (${m(c.y[0])}, ${m(c.y[1])})`}
              </text>
              <text x={W / 2} y={318} textAnchor="middle" className={s.t} style={{fill: verdictColor, fontWeight: 700}}>
                {c.same ? '✓ 같다: 두 단계가 한 단계로 합쳐집니다' : '✗ 다르다: 한 단계로 합칠 수 없습니다'}
              </text>
            </g>
          ) : (
            <text x={W / 2} y={288} textAnchor="middle" className={s.ts}>
              마지막 단계에서 두 단계를 한 단계로 합친 계산과 견줍니다
            </text>
          )}
        </g>
      </svg>
      <Note>{notes[k]}</Note>
    </Viz>
  );
}
