import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// read() 한 번의 흐름. viewBox 600 x 250.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const STEPS = [
  {at: 'user', note: '프로그램이 사용자 모드에서 돌다가 파일 내용이 필요해집니다.'},
  {at: 'gate', note: 'read 시스템 콜을 부릅니다. CPU가 커널 모드로 바뀌고, 커널이 정해 둔 입구에서 실행을 이어 갑니다.'},
  {at: 'kernel', note: '커널이 요청을 검사합니다. 파일 번호가 유효한지, 결과를 받을 메모리가 이 프로세스의 것인지 봅니다.'},
  {at: 'disk', note: 'page cache에 없으면 디스크에 읽기를 시킵니다. 스레드는 잠들고 코어는 다른 일을 합니다.'},
  {at: 'back', note: '데이터가 오면 커널이 프로그램의 메모리로 복사하고 사용자 모드로 돌아갑니다. read는 읽은 바이트 수를 돌려줍니다.'},
];
const MAX = STEPS.length - 1;

function Box({x, y, w, label, on, color}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={40} rx={8} fill={on ? tint(color, 24) : SURF} stroke={on ? color : LINE} strokeWidth={on ? 2 : 1} />
      <text x={x + w / 2} y={y + 25} textAnchor="middle" className={s.t} style={{fontWeight: on ? 700 : 400, fontSize: 12}}>{label}</text>
    </g>
  );
}

export default function SyscallRead() {
  const [step, setStep] = useState(0);
  const at = STEPS[step].at;
  return (
    <Viz title="read 한 번이 지나는 길" caption="프로그램은 디스크를 직접 만지지 못하고 커널에 부탁합니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 250" className={s.svg} role="img" aria-label={`사용자 모드의 프로그램, 커널 모드의 커널, 디스크. ${STEPS[step].note}`}>
          <text x={12} y={22} className={s.ts}>사용자 모드</text>
          <Box x={150} y={16} w={300} label={at === 'back' ? '프로그램: read가 돌려준 데이터를 사용' : '프로그램: read(fd, buf, 4096)'} on={at === 'user' || at === 'back'} color={at === 'back' ? 'var(--vok)' : 'var(--va)'} />
          <line x1={8} y1={80} x2={592} y2={80} stroke="var(--vbad)" strokeDasharray="6 5" />
          <Box x={200} y={60} w={200} label="시스템 콜 입구" on={at === 'gate'} color="var(--vb)" />
          <text x={12} y={136} className={s.ts}>커널 모드</text>
          <Box x={150} y={116} w={300} label="커널: 검사하고 page cache 확인" on={at === 'kernel' || at === 'back'} color="var(--vc)" />
          <line x1={300} y1={156} x2={300} y2={194} stroke={LINE} strokeWidth={1.5} />
          <text x={12} y={218} className={s.ts}>하드웨어</text>
          <Box x={200} y={196} w={200} label="디스크" on={at === 'disk'} color="var(--vb)" />
        </svg>
      </div>
      <Note>{STEPS[step].note}</Note>
    </Viz>
  );
}
