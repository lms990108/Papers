import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// docker run 한 줄이 CLI -> dockerd -> containerd -> shim -> runc -> 프로세스로 이어지는 단계형 그림.
// 색: 지금 일하는 곳 파랑(--va), 지금 지나가는 화살표 주황(--vb), 돌고 있는 프로세스 초록(--vok).
// 좌표: viewBox 600 x 320.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const ARROW = 'var(--ifm-color-emphasis-500)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NOTES = [
  '터미널에 docker run을 칩니다. 아직 아무 일도 일어나지 않았습니다. Next를 눌러 따라갑니다.',
  'docker CLI는 컨테이너를 만들지 않습니다. 명령을 API 요청으로 바꿔 dockerd에 보냅니다.',
  'dockerd가 이미지를 확인합니다. 이 컴퓨터에 없으면 레지스트리에서 받아 옵니다.',
  'dockerd는 컨테이너를 만들고 돌리는 일을 containerd에 맡깁니다.',
  'containerd는 이 컨테이너를 담당할 shim을 띄우고, shim이 runc를 실행합니다.',
  'runc가 namespace와 cgroup을 설정해 프로세스를 시작하고 끝납니다. shim이 남아 프로세스를 지킵니다.',
];
const MAX = NOTES.length - 1;

function Box({x, y, w, name, role, on, ok, gone}) {
  const c = ok ? 'var(--vok)' : on ? 'var(--va)' : null;
  return (
    <g opacity={gone ? 0.5 : 1}>
      <rect x={x} y={y} width={w} height={46} rx={7} fill={c ? tint(c, 18) : SURF} stroke={c || LINE} strokeWidth={c ? 2 : 1} strokeDasharray={gone ? '5 4' : undefined} />
      <text x={x + w / 2} y={y + 19} textAnchor="middle" className={s.t} style={{fontSize: 13, fontWeight: 700}}>{name}</text>
      <text x={x + w / 2} y={y + 37} textAnchor="middle" className={s.ts} style={{fontSize: 11}}>{role}</text>
    </g>
  );
}

function Arrow({d, on}) {
  return (
    <path d={d} fill="none" stroke={on ? 'var(--vb)' : ARROW} strokeWidth={on ? 2.5 : 1.2} markerEnd={`url(#docker-runpath-${on ? 'on' : 'off'})`} />
  );
}

export default function DockerRunPath() {
  const [step, setStep] = useState(0);
  return (
    <Viz title="docker run 한 줄이 컨테이너가 되기까지" caption="맥의 Docker Desktop을 기준으로 그렸습니다. 리눅스 서버에서는 CLI와 나머지가 같은 운영체제에 있습니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 320" className={s.svg} role="img" aria-label={`내 PC의 docker CLI, 리눅스 VM의 dockerd, containerd, shim, runc, 컨테이너 프로세스의 연결. step ${step}: ${NOTES[step]}`}>
          <defs>
            <marker id="docker-runpath-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--vb)" />
            </marker>
            <marker id="docker-runpath-off" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={ARROW} />
            </marker>
          </defs>
          <rect x={8} y={8} width={150} height={214} rx={8} fill="none" stroke={LINE} />
          <text x={20} y={30} className={s.t} style={{fontWeight: 700}}>내 PC (macOS)</text>
          <text x={20} y={136} className={s.ts} style={{fontSize: 11}}>$ docker run …</text>
          <rect x={172} y={8} width={420} height={304} rx={8} fill="none" stroke={LINE} />
          <text x={188} y={30} className={s.t} style={{fontWeight: 700}}>Linux VM</text>

          <Arrow d="M 148 173 L 186 173" on={step === 1} />
          <Arrow d="M 120 250 L 186 194" on={step === 2} />
          <Arrow d="M 248 150 L 248 108" on={step === 3} />
          {step >= 4 ? <Arrow d="M 308 83 L 368 83" on={step === 4} /> : null}
          {step >= 4 ? <Arrow d="M 430 106 L 430 148" on={step === 4} /> : null}
          {step >= 5 ? <Arrow d="M 430 196 L 430 246" on /> : null}
          {step >= 5 ? (
            <g>
              <Arrow d="M 490 83 L 540 83 L 540 273 L 522 273" />
              <text x={548} y={182} className={s.ts} style={{fontSize: 11}}>부모</text>
            </g>
          ) : null}

          <Box x={18} y={150} w={130} name="docker CLI" role="명령을 보냄" on={step === 1 || step === 0} />
          <Box x={8} y={252} w={150} name="레지스트리" role="이미지 저장소" on={step === 2} />
          <Box x={188} y={150} w={120} name="dockerd" role="API를 받는 데몬" on={step >= 1 && step <= 3} />
          <Box x={188} y={60} w={120} name="containerd" role="컨테이너 관리" on={step === 3 || step === 4} />
          {step >= 4 ? <Box x={370} y={60} w={120} name="shim" role="곁에 남아 지킴" on={step === 4} /> : null}
          {step >= 4 ? <Box x={370} y={150} w={120} name="runc" role={step === 5 ? '시작 후 종료' : '격리 설정 준비'} on={step === 4} gone={step === 5} /> : null}
          {step >= 5 ? <Box x={360} y={250} w={160} name="summary-api" role="컨테이너의 프로세스" ok /> : null}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
