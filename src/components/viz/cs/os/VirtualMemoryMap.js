import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 두 프로세스의 가상 주소 → RAM / swap. viewBox 600 x 270.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Cell({x, y, w = 130, label, color}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={28} rx={4} fill={color ? tint(color, 20) : SURF} stroke={color || LINE} />
      <text x={x + w / 2} y={y + 18.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{label}</text>
    </g>
  );
}

export default function VirtualMemoryMap() {
  const link = (x1, y1, x2, y2, c, k) => <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={1.5} />;
  return (
    <Viz title="프로세스가 보는 주소와 실제 위치" caption="프로세스는 자기 주소만 봅니다. 그 페이지가 실제로 RAM에 있는지, 디스크의 swap에 있는지, 아직 어디에도 없는지는 커널이 관리합니다.">
      <div>
        <svg viewBox="0 0 600 270" className={s.svg} role="img" aria-label="프로세스 A와 B는 각자 0번부터 시작하는 가상 페이지를 갖는다. 커널이 각 페이지를 RAM의 서로 다른 칸에 연결한다. 일부 페이지는 swap에 있고, 아직 쓰지 않은 페이지는 RAM을 차지하지 않는다.">
          <text x={75} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>프로세스 A</text>
          <text x={300} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>실제 RAM</text>
          <text x={525} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>프로세스 B</text>
          {link(140, 46, 235, 46, 'var(--va)', 1)}
          {link(140, 82, 235, 118, 'var(--va)', 2)}
          {link(460, 46, 365, 82, 'var(--vb)', 3)}
          {link(460, 82, 365, 154, 'var(--vb)', 4)}
          {link(140, 118, 235, 232, 'var(--va)', 5)}
          <Cell x={10} y={32} w={130} label="페이지 0" color="var(--va)" />
          <Cell x={10} y={68} w={130} label="페이지 1" color="var(--va)" />
          <Cell x={10} y={104} w={130} label="페이지 2" color="var(--va)" />
          <Cell x={10} y={140} w={130} label="페이지 3 (미사용)" />
          <Cell x={460} y={32} w={130} label="페이지 0" color="var(--vb)" />
          <Cell x={460} y={68} w={130} label="페이지 1" color="var(--vb)" />
          <Cell x={235} y={32} label="A의 페이지 0" color="var(--va)" />
          <Cell x={235} y={68} label="B의 페이지 0" color="var(--vb)" />
          <Cell x={235} y={104} label="A의 페이지 1" color="var(--va)" />
          <Cell x={235} y={140} label="B의 페이지 1" color="var(--vb)" />
          <rect x={180} y={200} width={240} height={62} rx={8} fill="none" stroke={LINE} />
          <text x={300} y={196} textAnchor="middle" className={s.ts}>디스크의 swap (느림)</text>
          <Cell x={235} y={218} label="A의 페이지 2" color="var(--va)" />
        </svg>
      </div>
    </Viz>
  );
}
