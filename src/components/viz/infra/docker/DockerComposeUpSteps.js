import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// docker compose up이 네트워크, 볼륨, 컨테이너를 만드는 순서.
// 좌표: viewBox 600 x 300.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// state: none(아직 없음), up(떠 있음), wait(검사 중), ok(healthy)
const STEPS = [
  {net: false, vol: false, db: 'none', redis: 'none', api: 'none', note: 'compose 파일을 읽은 상태입니다. 아직 만든 것이 없습니다.'},
  {net: true, vol: true, db: 'none', redis: 'none', api: 'none', note: '네트워크 summary_default와 볼륨 summary_db-data를 먼저 만듭니다.'},
  {net: true, vol: true, db: 'wait', redis: 'up', api: 'none', note: '의존하는 것이 없는 db와 redis를 띄웁니다. db는 아직 healthcheck를 통과하지 못했습니다.'},
  {net: true, vol: true, db: 'ok', redis: 'up', api: 'none', note: 'db의 검사 명령이 성공해 healthy가 됩니다. api는 이때까지 기다렸습니다.'},
  {net: true, vol: true, db: 'ok', redis: 'up', api: 'up', note: 'api를 띄우고 호스트의 127.0.0.1:8000을 컨테이너의 8000에 잇습니다.'},
];

const LABEL = {none: '아직 없음', up: '실행 중', wait: '검사 중', ok: 'healthy'};
const COLOR = {up: 'var(--va)', wait: 'var(--vb)', ok: 'var(--vok)'};

function Box({x, name, image, state}) {
  const c = COLOR[state];
  return (
    <g>
      <rect x={x} y={132} width={150} height={76} rx={8} fill={c ? tint(c, 16) : SURF} stroke={c || LINE} strokeDasharray={c ? undefined : '5 4'} />
      <text x={x + 75} y={155} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{name}</text>
      <text x={x + 75} y={175} textAnchor="middle" className={s.ts}>{image}</text>
      <text x={x + 75} y={196} textAnchor="middle" className={s.ts} style={c ? {fill: c, fontWeight: 700} : undefined}>{LABEL[state]}</text>
    </g>
  );
}

export default function DockerComposeUpSteps() {
  const [i, setI] = useState(0);
  const st = STEPS[i];
  return (
    <Viz title="docker compose up이 만드는 순서" caption="점선은 아직 없는 것입니다.">
      <Controls>
        <Btn onClick={() => setI(Math.max(0, i - 1))}>Prev</Btn>
        <Btn onClick={() => setI(Math.min(STEPS.length - 1, i + 1))}>Next</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <span>step {i + 1} / {STEPS.length}</span>
      </Controls>
      <svg viewBox="0 0 600 300" className={s.svg} role="img" aria-label={`compose up ${i + 1}번째 step. ${st.note}`}>
        <text x={300} y={24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>프로젝트 summary</text>

        <rect x={16} y={70} width={568} height={154} rx={10} fill="none" stroke={st.net ? 'var(--vc)' : LINE} strokeDasharray={st.net ? undefined : '5 4'} />
        <text x={572} y={92} textAnchor="end" className={s.ts} style={st.net ? {fill: 'var(--vc)', fontWeight: 700} : undefined}>네트워크 summary_default</text>

        <Box x={40} name="api" image="summary-api:1.4.2" state={st.api} />
        <Box x={225} name="db" image="postgres:17" state={st.db} />
        <Box x={410} name="redis" image="redis:7" state={st.redis} />

        <text x={115} y={48} textAnchor="middle" className={s.ts} style={st.api === 'up' ? {fill: 'var(--va)', fontWeight: 700} : undefined}>호스트 127.0.0.1:8000</text>
        <line x1={115} y1={56} x2={115} y2={130} stroke={st.api === 'up' ? 'var(--va)' : LINE} strokeWidth={1.6} strokeDasharray={st.api === 'up' ? undefined : '5 4'} />

        <line x1={300} y1={208} x2={300} y2={244} stroke={st.vol ? 'var(--vc)' : LINE} strokeWidth={1.6} strokeDasharray={st.vol ? undefined : '5 4'} />
        <rect x={205} y={244} width={190} height={40} rx={8} fill={st.vol ? tint('var(--vc)', 14) : SURF} stroke={st.vol ? 'var(--vc)' : LINE} strokeDasharray={st.vol ? undefined : '5 4'} />
        <text x={300} y={269} textAnchor="middle" className={s.ts}>볼륨 summary_db-data</text>
      </svg>
      <Note>{st.note}</Note>
    </Viz>
  );
}
