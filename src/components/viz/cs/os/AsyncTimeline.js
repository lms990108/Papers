import React from 'react';
import {Viz, styles as s} from '../../Viz';

// API 3개(1초, 2초, 1.5초). 차례대로 4.5초, gather 2초. viewBox 600 x 232.
// 0~4.5초를 x 110~560에 그린다(1초 = 100).

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const X = (t) => 110 + t * 100;
const C = ['var(--va)', 'var(--vb)', 'var(--vc)'];
const NAMES = ['A 1초', 'B 2초', 'C 1.5초'];

function Bar({a, b, y, i}) {
  return (
    <g>
      <rect x={X(a)} y={y} width={X(b) - X(a)} height={20} rx={3} fill={tint(C[i], 26)} stroke={C[i]} />
      <text x={(X(a) + X(b)) / 2} y={y + 14.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{NAMES[i]}</text>
    </g>
  );
}

export default function AsyncTimeline() {
  return (
    <Viz title="API 3개를 차례대로 부르기와 겹쳐 기다리기" caption="기다리는 시간은 서버 쪽에서 흐르므로 겹칠 수 있습니다. 겹치면 전체 시간은 가장 긴 호출에 가까워집니다.">
      <div>
        <svg viewBox="0 0 600 232" className={s.svg} role="img" aria-label="차례대로 부르면 A, B, C가 이어져 4.5초가 걸린다. gather로 부르면 셋이 동시에 시작해 2초에 모두 끝난다.">
          {[0, 1, 2, 3, 4].map((t) => (
            <g key={t}>
              <line x1={X(t)} y1={22} x2={X(t)} y2={206} stroke={LINE} strokeDasharray="3 4" />
              <text x={X(t)} y={16} textAnchor="middle" className={s.ts}>{t}초</text>
            </g>
          ))}
          <text x={8} y={50} className={s.t} style={{fontWeight: 700}}>차례대로</text>
          <Bar a={0} b={1} y={34} i={0} />
          <Bar a={1} b={3} y={58} i={1} />
          <Bar a={3} b={4.5} y={82} i={2} />
          <text x={X(4.5)} y={120} textAnchor="end" className={s.t} style={{fontWeight: 700, fill: 'var(--vbad)'}}>끝: 4.5초</text>
          <text x={8} y={150} className={s.t} style={{fontWeight: 700}}>gather</text>
          <Bar a={0} b={1} y={134} i={0} />
          <Bar a={0} b={2} y={158} i={1} />
          <Bar a={0} b={1.5} y={182} i={2} />
          <text x={X(2) + 8} y={173} className={s.t} style={{fontWeight: 700, fill: 'var(--vok)'}}>끝: 2초</text>
        </svg>
      </div>
    </Viz>
  );
}
