import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';
import {Cell, SURF, LINE, tint} from './parts';

// 조회수 120→121 변경이 로그를 거쳐 데이터 파일에 가는 과정과, 그 전에 전원이 꺼진 경우.
const STATES = [
  {mem: '120', logMem: '', logDisk: '', data: '120', note: '글 1번의 조회수는 메모리와 디스크 모두 120입니다.'},
  {mem: '121', logMem: '글 1: 121', logDisk: '', data: '120', note: 'UPDATE를 실행합니다. 메모리의 페이지를 고치고, 무엇을 바꿨는지 로그에 적습니다. 둘 다 아직 메모리에 있습니다.'},
  {mem: '121', logMem: '', logDisk: '글 1: 121 · 커밋', data: '120', note: 'COMMIT합니다. 로그를 디스크에 내려쓰고 fsync가 끝난 뒤에 "성공"이라고 답합니다. 데이터 파일은 아직 120입니다.'},
  {mem: '-', logMem: '', logDisk: '글 1: 121 · 커밋', data: '120', off: true, note: '전원이 꺼집니다. 메모리의 내용은 모두 사라지고 디스크에 쓴 것만 남습니다.'},
  {mem: '121', logMem: '', logDisk: '글 1: 121 · 커밋', data: '120', note: '다시 켜면 최근 체크포인트부터 로그를 읽습니다. 데이터 파일에 빠진 변경(121)을 페이지에 다시 적용합니다.'},
  {mem: '121', logMem: '', logDisk: '글 1: 121 · 커밋', data: '121', note: '나중에 체크포인트가 바뀐 페이지를 데이터 파일에 씁니다. "성공"이라고 답한 변경이 그대로 남았습니다.'},
];
const MAX = STATES.length - 1;

export default function WalRecovery() {
  const [step, setStep] = useState(0);
  const st = STATES[step];
  return (
    <Viz title="커밋 직후에 전원이 꺼져도 남는 이유" caption="위는 전원이 꺼지면 사라지는 메모리, 아래는 남는 디스크입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 224" className={s.svg} role="img" aria-label={`${st.note} 메모리의 값 ${st.mem}, 디스크 로그 ${st.logDisk || '비어 있음'}, 데이터 파일 ${st.data}.`}>
          <rect x={8} y={8} width={584} height={90} rx={8} fill={st.off ? tint('var(--vbad)', 10) : SURF} stroke={st.off ? 'var(--vbad)' : LINE} />
          <text x={20} y={30} className={s.t} style={{fontWeight: 700}}>{st.off ? '메모리: 전원 꺼짐' : '메모리'}</text>
          <text x={40} y={54} className={s.ts}>데이터 페이지(views)</text>
          <Cell x={40} y={62} w={160} text={st.mem} color={st.mem === '121' ? 'var(--vb)' : null} />
          <text x={340} y={54} className={s.ts}>로그 버퍼</text>
          <Cell x={340} y={62} w={200} text={st.logMem} color={st.logMem ? 'var(--vb)' : null} />
          <rect x={8} y={118} width={584} height={98} rx={8} fill={SURF} stroke={LINE} />
          <text x={20} y={140} className={s.t} style={{fontWeight: 700}}>디스크</text>
          <text x={40} y={166} className={s.ts}>데이터 파일(views)</text>
          <Cell x={40} y={174} w={160} text={st.data} color={st.data === '121' ? 'var(--vok)' : null} />
          <text x={340} y={166} className={s.ts}>WAL 파일(뒤에 이어 씀)</text>
          <Cell x={340} y={174} w={200} text={st.logDisk} color={st.logDisk ? 'var(--vok)' : null} />
        </svg>
      </div>
      <Note>{st.note}</Note>
    </Viz>
  );
}
