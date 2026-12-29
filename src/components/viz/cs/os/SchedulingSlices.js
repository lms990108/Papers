import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 코어 1개. A 60ms, B 10ms, C 10ms. 차례대로 vs 10ms씩 번갈아.
// viewBox 600 x 196. 0~80ms를 x 130~570에 그린다(1ms = 5.5).

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const COLOR = {A: 'var(--va)', B: 'var(--vb)', C: 'var(--vc)'};
const X = (t) => 130 + t * 5.5;

const ROWS = [
  {y: 40, name: '끝날 때까지', segs: [['A', 0, 60], ['B', 60, 70], ['C', 70, 80]], done: 'A 60 · B 70 · C 80ms에 끝남'},
  {y: 112, name: '10ms씩 번갈아', segs: [['A', 0, 10], ['B', 10, 20], ['C', 20, 30], ['A', 30, 80]], done: 'B 20 · C 30 · A 80ms에 끝남'},
];

export default function SchedulingSlices() {
  return (
    <Viz title="코어 하나를 세 작업이 나눠 쓰기" caption="A는 CPU 60ms, B와 C는 10ms가 필요합니다. 값은 설명용이고 실제 커널은 나눠 주는 길이를 상황에 따라 바꿉니다.">
      <div>
        <svg viewBox="0 0 600 196" className={s.svg} role="img" aria-label="차례대로 실행하면 A 60ms, B 70ms, C 80ms에 끝난다. 10ms씩 번갈아 실행하면 B는 20ms, C는 30ms, A는 80ms에 끝난다.">
          {ROWS.map((r) => (
            <g key={r.name}>
              <text x={8} y={r.y + 19} className={s.t} style={{fontWeight: 700}}>{r.name}</text>
              {r.segs.map(([n, a, b]) => (
                <g key={`${n}-${a}`}>
                  <rect x={X(a)} y={r.y} width={X(b) - X(a)} height={30} fill={tint(COLOR[n], 24)} stroke={COLOR[n]} />
                  <text x={(X(a) + X(b)) / 2} y={r.y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{n}</text>
                </g>
              ))}
              <text x={X(0)} y={r.y + 50} className={s.ts}>{r.done}</text>
            </g>
          ))}
          {[0, 20, 40, 60, 80].map((t) => (
            <text key={t} x={X(t)} y={26} textAnchor="middle" className={s.ts}>{t}ms</text>
          ))}
        </svg>
      </div>
    </Viz>
  );
}
