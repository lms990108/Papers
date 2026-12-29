import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 프로세스의 세 통로와 파이프. viewBox 600 x 230.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h = 36, label, color, bold}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={color ? tint(color, 20) : SURF} stroke={color || LINE} />
      <text x={x + w / 2} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: bold ? 700 : 400}}>{label}</text>
    </g>
  );
}

export default function StdioStreams() {
  const line = (x1, y1, x2, y2, c, k) => (
    <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={2} markerEnd="url(#cs-os-stdio-arrow)" />
  );
  return (
    <Viz title="프로세스의 통로 세 개와 파이프" caption="app | grep ERROR 를 실행한 모습입니다. 파이프는 stdout만 넘기고 stderr는 그대로 터미널로 갑니다.">
      <div>
        <svg viewBox="0 0 600 230" className={s.svg} role="img" aria-label="키보드가 app의 stdin 0번에 연결된다. app의 stdout 1번은 파이프를 거쳐 grep의 stdin이 된다. app의 stderr 2번은 터미널 화면으로 바로 간다. grep의 stdout은 터미널 화면으로 간다.">
          <defs>
            <marker id="cs-os-stdio-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ifm-color-emphasis-600)" />
            </marker>
          </defs>
          <Box x={8} y={62} w={76} label="키보드" />
          {line(84, 80, 148, 80, 'var(--va)', 1)}
          <text x={116} y={70} textAnchor="middle" className={s.ts}>stdin 0</text>
          <Box x={150} y={52} w={90} h={56} label="app" color="var(--va)" bold />
          {line(240, 80, 370, 80, 'var(--vok)', 2)}
          <text x={305} y={70} textAnchor="middle" className={s.ts}>stdout 1</text>
          <text x={305} y={98} textAnchor="middle" className={s.ts}>파이프 |</text>
          <Box x={372} y={52} w={90} h={56} label="grep ERROR" color="var(--va)" bold />
          {line(195, 108, 280, 174, 'var(--vbad)', 3)}
          <text x={196} y={150} textAnchor="middle" className={s.ts}>stderr 2</text>
          {line(417, 108, 360, 174, 'var(--vok)', 4)}
          <text x={430} y={150} textAnchor="middle" className={s.ts}>stdout 1</text>
          <Box x={240} y={176} w={160} label="터미널 화면" />
        </svg>
      </div>
    </Viz>
  );
}
