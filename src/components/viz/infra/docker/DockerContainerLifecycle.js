import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 컨테이너 하나가 created -> running -> exited -> running -> 삭제로 가는 동안 쓰기 층이 어떻게 되는지.
// 색: 지금 상태 파랑(--va), 방금 지난 화살표 주황(--vb), 쓰기 층의 파일 보라(--vc).
// 좌표: viewBox 600 x 270.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const ARROW = 'var(--ifm-color-emphasis-500)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const STEPS = [
  {state: 'created', edge: 'create', layer: '비어 있음', note: 'docker create로 컨테이너를 만들었습니다. 설정과 빈 쓰기 층만 있고 프로세스는 아직 없습니다.'},
  {state: 'running', edge: 'start', layer: '비어 있음', note: 'docker start가 주 프로세스를 띄웁니다. docker run은 create와 start를 한 번에 합니다.'},
  {state: 'running', edge: null, layer: 'result.json', note: '앱이 컨테이너 안에 result.json을 씁니다. 파일은 이 컨테이너의 쓰기 층에 남습니다.'},
  {state: 'exited', edge: 'stop', layer: 'result.json', note: '주 프로세스가 끝나면 컨테이너는 exited가 됩니다. 컨테이너와 쓰기 층은 지워지지 않습니다.'},
  {state: 'running', edge: 'restart', layer: 'result.json', note: '같은 컨테이너를 docker start로 다시 띄우면 result.json이 그대로 있습니다.'},
  {state: 'removed', edge: 'rm', layer: null, note: '멈춘 뒤 docker rm으로 지우면 쓰기 층도 사라집니다. 같은 이미지로 새로 만든 컨테이너에는 result.json이 없습니다.'},
];
const BOXES = [
  {id: 'created', x: 10, label: 'created'},
  {id: 'running', x: 170, label: 'running'},
  {id: 'exited', x: 330, label: 'exited'},
  {id: 'removed', x: 490, label: '삭제됨'},
];
const MAX = STEPS.length - 1;

export default function DockerContainerLifecycle() {
  const [step, setStep] = useState(0);
  const cur = STEPS[step];
  const arrow = (d, key) => {
    const on = cur.edge === key;
    return <path d={d} fill="none" stroke={on ? 'var(--vb)' : ARROW} strokeWidth={on ? 2.5 : 1.2} markerEnd={`url(#docker-life-${on ? 'on' : 'off'})`} />;
  };
  return (
    <Viz title="컨테이너의 상태와 쓰기 층">
      <Controls>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 270" className={s.svg} role="img" aria-label={`컨테이너 상태 그림. 지금 상태 ${cur.state === 'removed' ? '삭제됨' : cur.state}, 쓰기 층 ${cur.layer || '없음'}. ${cur.note}`}>
          <defs>
            <marker id="docker-life-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--vb)" />
            </marker>
            <marker id="docker-life-off" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={ARROW} />
            </marker>
          </defs>
          <text x={60} y={26} textAnchor="middle" className={s.ts} style={{fontWeight: cur.edge === 'create' ? 700 : 400}}>docker create</text>
          {arrow('M 60 34 L 60 56', 'create')}
          {arrow('M 110 83 L 168 83', 'start')}
          <text x={140} y={73} textAnchor="middle" className={s.ts}>start</text>
          {arrow('M 270 83 L 328 83', 'stop')}
          <text x={300} y={73} textAnchor="middle" className={s.ts}>종료</text>
          {arrow('M 430 83 L 488 83', 'rm')}
          <text x={460} y={73} textAnchor="middle" className={s.ts}>rm</text>
          {arrow('M 380 108 L 380 140 L 220 140 L 220 110', 'restart')}
          <text x={300} y={158} textAnchor="middle" className={s.ts}>start (다시 띄움)</text>

          {BOXES.map((b) => {
            const on = b.id === cur.state;
            return (
              <g key={b.id}>
                <rect x={b.x} y={58} width={100} height={50} rx={8} fill={on ? tint('var(--va)', 20) : SURF} stroke={on ? 'var(--va)' : LINE} strokeWidth={on ? 2 : 1} />
                <text x={b.x + 50} y={88} textAnchor="middle" className={s.t} style={{fontWeight: on ? 700 : 400}}>{b.label}</text>
              </g>
            );
          })}

          <text x={8} y={188} className={s.t} style={{fontWeight: 700}}>이 컨테이너의 쓰기 층</text>
          <rect x={8} y={198} width={584} height={30} rx={6} fill={SURF} stroke={LINE} strokeDasharray={cur.layer ? undefined : '5 4'} />
          {cur.layer === 'result.json' ? <rect x={16} y={202} width={110} height={22} rx={5} fill={tint('var(--vc)', 22)} stroke="var(--vc)" /> : null}
          <text x={cur.layer === 'result.json' ? 71 : 300} y={218} textAnchor="middle" className={s.ts}>{cur.layer || '컨테이너와 함께 사라짐'}</text>
          <rect x={8} y={234} width={584} height={30} rx={6} fill={tint('var(--va)', 8)} stroke={LINE} />
          <text x={300} y={254} textAnchor="middle" className={s.ts}>이미지 레이어 (읽기 전용, 컨테이너를 지워도 남음)</text>
        </svg>
      </div>
      <Note>{cur.note}</Note>
    </Viz>
  );
}
