import React, {useState} from 'react';
import {Viz, Note, styles as s} from '../../Viz';
import {Steps, LINE, tint} from './kit';

// A→B,C / B→D / C→D,E / D→F / E→F. 방문 순서는 본문 코드 실행 결과.
const POS = {A: [28, 100], B: [98, 50], C: [98, 150], D: [176, 50], E: [176, 150], F: [250, 100]};
const EDGES = ['AB', 'AC', 'BD', 'CD', 'CE', 'DF', 'EF'];
const BFS = ['A', 'B', 'C', 'D', 'E', 'F'];
const DFS = ['A', 'B', 'D', 'F', 'C', 'E'];
const NOTES = [
  '둘 다 A에서 시작합니다.',
  '둘 다 A를 방문합니다.',
  '둘 다 B를 방문합니다.',
  'BFS는 A의 다른 이웃 C로 갑니다. DFS는 B에서 더 들어가 D로 갑니다.',
  'BFS는 B의 이웃 D를 봅니다. DFS는 D에서 F까지 내려갑니다.',
  'BFS는 C의 이웃 E를 봅니다. DFS는 막혀서 A까지 되돌아온 뒤 C로 갑니다.',
  'BFS의 마지막은 F, DFS의 마지막은 E입니다. 여섯 노드를 모두 한 번씩 방문했습니다.',
];

function G({dx, title, order, step, color}) {
  const seen = order.slice(0, step);
  return (
    <g transform={`translate(${dx},0)`}>
      <text x={140} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{title}</text>
      {EDGES.map((e) => {
        const [x1, y1] = POS[e[0]];
        const [x2, y2] = POS[e[1]];
        const len = Math.hypot(x2 - x1, y2 - y1);
        const ux = (x2 - x1) / len;
        const uy = (y2 - y1) / len;
        const ex = x2 - ux * 17;
        const ey = y2 - uy * 17;
        return (
          <g key={e}>
            <line x1={x1 + ux * 16} y1={y1 + uy * 16} x2={ex} y2={ey} stroke={LINE} strokeWidth={1.6} />
            <path d={`M ${ex} ${ey} L ${ex - ux * 8 - uy * 4} ${ey - uy * 8 + ux * 4} L ${ex - ux * 8 + uy * 4} ${ey - uy * 8 - ux * 4} z`} fill="var(--ifm-color-emphasis-500)" />
          </g>
        );
      })}
      {Object.entries(POS).map(([n, [x, y]]) => {
        const k = seen.indexOf(n);
        const now = k === step - 1 && k >= 0;
        return (
          <g key={n}>
            <circle cx={x} cy={y} r={15} fill={k >= 0 ? tint(color, now ? 40 : 18) : 'var(--ifm-background-surface-color)'} stroke={k >= 0 ? color : LINE} strokeWidth={now ? 2.6 : 1.4} />
            <text x={x} y={y + 4} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{n}</text>
          </g>
        );
      })}
      <text x={140} y={192} textAnchor="middle" className={s.t}>{seen.join(' → ') || '아직 없음'}</text>
    </g>
  );
}

export default function GraphOrder() {
  const [step, setStep] = useState(0);
  return (
    <Viz title="같은 그래프를 BFS와 DFS로 방문하기" caption="이웃이 여럿이면 목록에 먼저 적힌 쪽(B가 C보다 앞)부터 갑니다.">
      <Steps step={step} max={6} setStep={setStep} />
      <div>
        <svg viewBox="0 0 600 205" className={s.svg} role="img" aria-label={`${NOTES[step]} BFS 방문: ${BFS.slice(0, step).join(', ') || '없음'}. DFS 방문: ${DFS.slice(0, step).join(', ') || '없음'}.`}>
          <G dx={8} title="BFS (너비 우선)" order={BFS} step={step} color="var(--va)" />
          <line x1={300} y1={8} x2={300} y2={197} stroke={LINE} />
          <G dx={312} title="DFS (깊이 우선)" order={DFS} step={step} color="var(--vb)" />
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
