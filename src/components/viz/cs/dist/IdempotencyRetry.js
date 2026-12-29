import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 응답이 사라진 결제 요청: 키 없이 / idempotency key와 함께. viewBox 600 x 230.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const STEPS = [
  {note: '앱이 결제 서버에 1만 원 결제를 요청합니다. 아래 표는 서버가 처리한 결과입니다.', req: '→ 1만 원 결제', res: '', plain: 0, keyed: 0},
  {note: '서버는 결제를 마쳤는데 응답이 돌아오는 길에 사라졌습니다. 앱은 성공인지 실패인지 모릅니다.', req: '→ 1만 원 결제', res: '✕ 응답 사라짐', plain: 1, keyed: 1},
  {note: '앱이 시간 초과로 같은 요청을 다시 보냅니다. 키를 쓰는 서버는 pay-7f3a가 이미 있는 것을 봅니다.', req: '→ 다시 보냄', res: '', plain: 1, keyed: 1},
  {note: '키가 없으면 새 요청으로 보고 한 번 더 결제합니다. 키가 있으면 저장해 둔 첫 결과를 그대로 돌려줍니다.', req: '→ 다시 보냄', res: '← 성공 응답', plain: 2, keyed: 1},
];

function Ledger({x, title, rows, bad, keyed}) {
  return (
    <g>
      <rect x={x} y={104} width={270} height={116} rx={8} fill="none" stroke={LINE} />
      <text x={x + 14} y={126} className={s.t} style={{fontWeight: 700}}>{title}</text>
      {Array.from({length: rows}, (_, i) => {
        const c = bad && i === 1 ? 'var(--vbad)' : 'var(--va)';
        return (
          <g key={i}>
            <rect x={x + 14} y={138 + i * 36} width={242} height={28} rx={5} fill={tint(c, 18)} stroke={c} />
            <text x={x + 24} y={157 + i * 36} className={s.t} style={{fontSize: 12}}>
              {keyed ? 'pay-7f3a · 1만 원 · 성공' : i === 0 ? '결제 1만 원' : '결제 1만 원 (두 번째)'}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export default function IdempotencyRetry() {
  const [step, setStep] = useState(0);
  const cur = STEPS[step];
  return (
    <Viz title="응답이 사라진 결제 요청을 다시 보내면" caption="pay-7f3a는 앱이 결제 한 건에 붙인 idempotency key입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(3, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step + 1} / 4</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 230" className={s.svg} role="img" aria-label={cur.note}>
          <rect x={20} y={20} width={120} height={60} rx={8} fill={tint('var(--va)', 14)} stroke="var(--va)" />
          <text x={80} y={55} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>앱</text>
          <rect x={460} y={20} width={120} height={60} rx={8} fill={tint('var(--vc)', 14)} stroke="var(--vc)" />
          <text x={520} y={55} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>결제 서버</text>
          <text x={300} y={40} textAnchor="middle" className={s.t}>{cur.req}</text>
          <text x={300} y={70} textAnchor="middle" className={s.t} style={{fill: cur.res.startsWith('✕') ? 'var(--vbad)' : 'var(--vok)', fontWeight: 700}}>{cur.res}</text>
          <Ledger x={20} title="키 없는 서버의 결제 기록" rows={cur.plain} bad />
          <Ledger x={310} title="키를 저장하는 서버의 기록" rows={cur.keyed} keyed />
        </svg>
      </div>
      <Note>{cur.note}</Note>
    </Viz>
  );
}
