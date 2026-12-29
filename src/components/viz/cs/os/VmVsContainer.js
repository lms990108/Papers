import React from 'react';
import {Viz, styles as s} from '../../Viz';

// VM은 커널을 각자, 컨테이너는 호스트 커널 하나를 함께. viewBox 600 x 232.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h = 30, label, color}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={color ? tint(color, 20) : SURF} stroke={color || LINE} />
      <text x={x + w / 2} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{label}</text>
    </g>
  );
}

export default function VmVsContainer() {
  return (
    <Viz title="가상 머신과 컨테이너" caption="주황은 커널입니다. VM은 앱마다 커널이 따로 뜨고, 컨테이너는 호스트의 커널 하나를 함께 씁니다.">
      <div>
        <svg viewBox="0 0 600 232" className={s.svg} role="img" aria-label="가상 머신 쪽은 하드웨어, 하이퍼바이저 위에 VM마다 게스트 커널과 앱이 있다. 컨테이너 쪽은 하드웨어 위의 호스트 커널 하나를 두 컨테이너가 함께 쓴다.">
          <text x={146} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>가상 머신</text>
          {[0, 1].map((i) => (
            <g key={i}>
              <rect x={10 + i * 140} y={30} width={132} height={108} rx={8} fill="none" stroke="var(--va)" />
              <Box x={18 + i * 140} y={38} w={116} label={i ? '앱 B + 파일' : '앱 A + 파일'} color="var(--va)" />
              <Box x={18 + i * 140} y={96} w={116} label="게스트 커널" color="var(--vb)" />
            </g>
          ))}
          <Box x={10} y={146} w={272} label="하이퍼바이저" />
          <Box x={10} y={184} w={272} label="하드웨어" />
          <line x1={300} y1={12} x2={300} y2={220} stroke={LINE} strokeDasharray="4 4" />
          <text x={454} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>컨테이너</text>
          {[0, 1].map((i) => (
            <g key={i}>
              <rect x={318 + i * 140} y={66} width={132} height={72} rx={8} fill="none" stroke="var(--va)" />
              <text x={384 + i * 140} y={86} textAnchor="middle" className={s.ts}>{i ? '컨테이너 B' : '컨테이너 A'}</text>
              <Box x={326 + i * 140} y={98} w={116} label={i ? '앱 B + 파일' : '앱 A + 파일'} color="var(--va)" />
            </g>
          ))}
          <Box x={318} y={146} w={272} label="호스트 커널 (하나)" color="var(--vb)" />
          <Box x={318} y={184} w={272} label="하드웨어" />
        </svg>
      </div>
    </Viz>
  );
}
