import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 쓰기 층에 둔 파일과 볼륨에 둔 파일이 컨테이너를 지우고 다시 만들 때 어떻게 되는지.
// 단계: 0 컨테이너 A가 두 곳에 씀 / 1 A 삭제 / 2 새 컨테이너 B.
// 좌표: viewBox 600 x 238.

const W = 600;
const H = 238;
const MAXSTEP = 2;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NOTES = [
  '컨테이너 A가 파일 두 개를 씁니다. /tmp/draft.txt는 컨테이너의 쓰기 층에, /data/result.txt는 볼륨에 저장됩니다.',
  'docker rm으로 A를 지웁니다. 쓰기 층은 A의 것이라 함께 사라집니다. 볼륨은 컨테이너 바깥에 있어서 그대로입니다.',
  '같은 이미지로 B를 만들고 같은 볼륨을 붙입니다. 쓰기 층은 빈 상태로 새로 생기고 /data/result.txt는 그대로 읽힙니다.',
];

export default function DockerVolumeLifetime() {
  const [step, setStep] = useState(0);
  const gone = step === 1;
  const name = step === 2 ? '컨테이너 B' : '컨테이너 A';

  return (
    <Viz title="컨테이너를 지우면 무엇이 남나" caption="주황은 쓰기 층, 초록은 볼륨, 회색은 읽기 전용 이미지 레이어입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(Math.min(MAXSTEP, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAXSTEP}</span>
      </Controls>
      <div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={NOTES[step]}
        >
          <rect x={8} y={8} width={330} height={222} rx={8} fill="none" stroke={LINE} strokeDasharray={gone ? '6 4' : undefined} />
          <text x={22} y={31} className={s.t} style={{fontWeight: 700}}>{gone ? '컨테이너 A (삭제됨)' : name}</text>

          <g opacity={gone ? 0.3 : 1}>
            <rect x={20} y={44} width={306} height={52} rx={6} fill={tint('var(--vb)', 16)} stroke="var(--vb)" />
            <text x={32} y={64} className={s.ts}>쓰기 층</text>
            <text x={32} y={84} className={s.t}>{step === 2 ? '(비어 있음)' : '/tmp/draft.txt'}</text>

            <rect x={20} y={104} width={306} height={52} rx={6} fill="var(--ifm-color-emphasis-200)" stroke={LINE} />
            <text x={32} y={124} className={s.ts}>이미지 레이어 (읽기 전용)</text>
            <text x={32} y={144} className={s.t}>/app, /usr/local/lib …</text>

            <rect x={20} y={170} width={306} height={46} rx={6} fill={tint('var(--vok)', 10)} stroke="var(--vok)" strokeDasharray="4 3" />
            <text x={32} y={198} className={s.t}>/data (볼륨을 붙인 자리)</text>
          </g>

          {gone ? (
            <text x={326} y={31} textAnchor="end" className={s.t} style={{fontWeight: 700, fill: 'var(--vbad)'}}>쓰기 층도 삭제</text>
          ) : (
            <line x1={326} y1={193} x2={392} y2={193} stroke="var(--vok)" strokeWidth={2} />
          )}

          <rect x={392} y={140} width={200} height={90} rx={8} fill={tint('var(--vok)', 18)} stroke="var(--vok)" strokeWidth={1.5} />
          <text x={492} y={162} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>볼륨 summary-data</text>
          <text x={492} y={188} textAnchor="middle" className={s.t}>result.txt</text>
          <text x={492} y={214} textAnchor="middle" className={s.ts}>{gone ? '남아 있음' : '컨테이너 바깥에 저장'}</text>
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
