import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 같은 파일을 두 번 읽기. viewBox 600 x 170.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const STEPS = [
  {cached: false, proc: false, path: null, note: '파일은 디스크에만 있습니다.'},
  {cached: false, proc: false, path: 'ask', note: '첫 번째 읽기. 커널이 page cache를 먼저 확인합니다. 없습니다.'},
  {cached: true, proc: false, path: 'disk', note: '커널이 디스크에서 읽어 page cache에 올립니다. 이 구간이 느립니다.'},
  {cached: true, proc: true, path: 'copy', note: 'page cache의 내용을 프로세스 메모리로 복사해 줍니다. 프로세스가 끝나도 page cache의 내용은 남습니다.'},
  {cached: true, proc: true, path: 'copy', note: '두 번째 읽기. page cache에 있으므로 디스크에 가지 않고 바로 복사합니다.'},
];
const MAX = STEPS.length - 1;

function Box({x, title, body, color}) {
  return (
    <g>
      <rect x={x} y={30} width={150} height={96} rx={10} fill={color ? tint(color, 18) : SURF} stroke={color || LINE} strokeWidth={color ? 1.8 : 1} />
      <text x={x + 75} y={56} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{title}</text>
      <text x={x + 75} y={96} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{body}</text>
    </g>
  );
}

export default function PageCacheRead() {
  const [step, setStep] = useState(0);
  const st = STEPS[step];
  const arrow = (x1, x2, label, color) => (
    <g>
      <line x1={x1} y1={78} x2={x2} y2={78} stroke={color} strokeWidth={2.5} markerEnd="url(#cs-os-pc-arrow)" />
      <text x={(x1 + x2) / 2} y={148} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700}}>{label}</text>
    </g>
  );
  return (
    <Viz title="같은 파일을 두 번 읽을 때" caption="page cache는 RAM 안에 있고 커널이 관리합니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 170" className={s.svg} role="img" aria-label={`디스크, page cache, 프로세스 메모리. ${st.note}`}>
          <defs>
            <marker id="cs-os-pc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--vb)" />
            </marker>
          </defs>
          <Box x={8} title="디스크" body="report.csv" color={st.path === 'disk' ? 'var(--vb)' : null} />
          <Box x={225} title="page cache (RAM)" body={st.cached ? 'report.csv' : '비어 있음'} color={st.cached ? 'var(--vok)' : null} />
          <Box x={442} title="프로세스 메모리" body={st.proc ? 'report.csv 복사본' : '비어 있음'} color={st.proc ? 'var(--va)' : null} />
          {st.path === 'ask' ? arrow(442, 378, '있나?', 'var(--vb)') : null}
          {st.path === 'disk' ? arrow(160, 223, '디스크 읽기', 'var(--vb)') : null}
          {st.path === 'copy' ? arrow(377, 440, '메모리 복사', 'var(--vb)') : null}
        </svg>
      </div>
      <Note>{st.note}</Note>
    </Viz>
  );
}
