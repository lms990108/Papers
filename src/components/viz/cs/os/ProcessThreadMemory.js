import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 왼쪽: 프로세스 2개는 메모리가 따로. 오른쪽: 스레드 2개는 메모리를 함께 쓴다.
// viewBox 600 x 262.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, color, label, bold}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={color ? tint(color, 18) : 'none'} stroke={color || LINE} />
      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: bold ? 700 : 400}}>{label}</text>
    </g>
  );
}

export default function ProcessThreadMemory() {
  return (
    <Viz title="프로세스 2개와 스레드 2개" caption="프로세스는 각자 메모리를 갖고, 한 프로세스의 스레드는 같은 메모리를 봅니다. 스택은 스레드마다 하나씩 따로 있습니다.">
      <div>
        <svg viewBox="0 0 600 262" className={s.svg} role="img" aria-label="왼쪽은 프로세스 A와 B가 각각 따로 된 메모리를 가진다. 오른쪽은 프로세스 하나 안의 스레드 1과 2가 힙 메모리를 함께 쓰고 스택만 따로 가진다.">
          <text x={144} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>프로세스 2개</text>
          {[0, 1].map((i) => (
            <g key={i}>
              <rect x={12 + i * 138} y={32} width={128} height={216} rx={10} fill="none" stroke="var(--va)" strokeWidth={1.5} />
              <text x={76 + i * 138} y={52} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{i === 0 ? '프로세스 A' : '프로세스 B'}</text>
              <Box x={24 + i * 138} y={64} w={104} h={40} label="스레드 1개" />
              <Box x={24 + i * 138} y={120} w={104} h={116} color="var(--va)" label={i === 0 ? 'count = 1' : 'count = 0'} bold />
              <text x={76 + i * 138} y={140} textAnchor="middle" className={s.ts}>자기 메모리</text>
            </g>
          ))}
          <line x1={300} y1={12} x2={300} y2={250} stroke={LINE} strokeDasharray="4 4" />
          <text x={450} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>스레드 2개</text>
          <rect x={312} y={32} width={276} height={216} rx={10} fill="none" stroke="var(--va)" strokeWidth={1.5} />
          <text x={450} y={52} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>프로세스 하나</text>
          <Box x={326} y={64} w={118} h={26} label="스레드 1" />
          <Box x={456} y={64} w={118} h={26} label="스레드 2" />
          <Box x={326} y={94} w={118} h={26} color="var(--vc)" label="스택 1" />
          <Box x={456} y={94} w={118} h={26} color="var(--vc)" label="스택 2" />
          <line x1={385} y1={120} x2={420} y2={158} stroke="var(--vb)" strokeWidth={1.5} />
          <line x1={515} y1={120} x2={480} y2={158} stroke="var(--vb)" strokeWidth={1.5} />
          <Box x={326} y={158} w={248} h={78} color="var(--vb)" label="count = 1" bold />
          <text x={450} y={176} textAnchor="middle" className={s.ts}>함께 쓰는 메모리(힙, 전역 변수)</text>
        </svg>
      </div>
    </Viz>
  );
}
