import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 비동기 복제와 동기 복제에서 리더가 죽는 순간을 나란히 본다. viewBox 600 x 250.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const STEPS = [
  {note: '두 방식 모두 주문 1, 2가 리더와 팔로워에 있습니다. 이제 주문 3을 씁니다.', a: [[1, 2], [1, 2], ''], b: [[1, 2], [1, 2], '']},
  {note: '비동기는 리더에 쓰자마자 성공을 답합니다. 동기는 팔로워가 받았다는 답을 기다리는 중이라 아직 답하지 않았습니다.', a: [[1, 2, 3], [1, 2], '성공 응답함'], b: [[1, 2, 3], [1, 2], '기다리는 중']},
  {note: '동기 쪽은 팔로워가 주문 3을 받은 뒤에 성공을 답합니다. 비동기 쪽 팔로워에는 아직 도착하지 않았습니다.', a: [[1, 2, 3], [1, 2], '성공 응답함'], b: [[1, 2, 3], [1, 2, 3], '성공 응답함']},
  {note: '이때 두 리더가 죽고 팔로워가 새 리더가 됩니다. 비동기 쪽은 성공했다고 답한 주문 3이 없어졌고, 동기 쪽에는 남아 있습니다.', dead: true, a: [[1, 2, 3], [1, 2], '주문 3 사라짐'], b: [[1, 2, 3], [1, 2, 3], '주문 3 남음']},
];

function Node({x, y, label, items, dead}) {
  return (
    <g opacity={dead ? 0.4 : 1}>
      <rect x={x} y={y} width={250} height={56} rx={8} fill="none" stroke={dead ? 'var(--vbad)' : LINE} strokeWidth={1.5} />
      <text x={x + 10} y={y + 17} className={s.ts}>{label}</text>
      {items.map((n) => (
        <g key={n}>
          <rect x={x + 10 + (n - 1) * 76} y={y + 24} width={68} height={24} rx={5} fill={tint(n === 3 ? 'var(--vb)' : 'var(--va)', 20)} stroke={n === 3 ? 'var(--vb)' : 'var(--va)'} />
          <text x={x + 44 + (n - 1) * 76} y={y + 41} textAnchor="middle" className={s.t} style={{fontSize: 12}}>주문 {n}</text>
        </g>
      ))}
    </g>
  );
}

export default function ReplicationAckLoss() {
  const [step, setStep] = useState(0);
  const cur = STEPS[step];
  return (
    <Viz title="성공 응답을 언제 주느냐와 리더 장애" caption="주황이 새로 쓰는 주문입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(3, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step + 1} / 4</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 250" className={s.svg} role="img" aria-label={cur.note}>
          {[['비동기 복제', cur.a, 20], ['동기 복제', cur.b, 330]].map(([title, data, x]) => (
            <g key={title}>
              <text x={x + 125} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{title}</text>
              <Node x={x} y={36} label={cur.dead ? '리더 (죽음)' : '리더'} items={data[0]} dead={cur.dead} />
              <text x={x + 125} y={116} textAnchor="middle" className={s.ts}>↓ 변경을 보냄</text>
              <Node x={x} y={128} label={cur.dead ? '새 리더 (전 팔로워)' : '팔로워'} items={data[1]} />
              {data[2] ? (
                <text x={x + 125} y={222} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: data[2] === '주문 3 사라짐' ? 'var(--vbad)' : data[2] === '기다리는 중' ? 'var(--vb)' : 'var(--vok)'}}>{data[2]}</text>
              ) : null}
            </g>
          ))}
        </svg>
      </div>
      <Note>{cur.note}</Note>
    </Viz>
  );
}
