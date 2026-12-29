import React from 'react';
import {Viz, styles as s} from '../../Viz';

// -rwxr-x--- = 750 분해. viewBox 600 x 196.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const GROUPS = [
  {name: '소유자', bits: ['r', 'w', 'x'], sum: '4 + 2 + 1 = 7', color: 'var(--va)'},
  {name: '그룹', bits: ['r', '-', 'x'], sum: '4 + 0 + 1 = 5', color: 'var(--vb)'},
  {name: '그 밖', bits: ['-', '-', '-'], sum: '0 + 0 + 0 = 0', color: 'var(--vc)'},
];

export default function PermissionBits() {
  return (
    <Viz title="-rwxr-x--- 를 숫자 750으로 읽기" caption="맨 앞 글자는 종류(- 파일, d 디렉터리)이고, 뒤 9칸을 3칸씩 끊어 읽습니다.">
      <div>
        <svg viewBox="0 0 600 196" className={s.svg} role="img" aria-label="rwx는 4+2+1로 7, r-x는 4+1로 5, ---는 0. 합쳐서 750.">
          <rect x={20} y={46} width={40} height={44} rx={6} fill={SURF} stroke={LINE} />
          <text x={40} y={74} textAnchor="middle" className={s.t} style={{fontSize: 18}}>-</text>
          <text x={40} y={110} textAnchor="middle" className={s.ts}>종류</text>
          {GROUPS.map((g, i) => {
            const x = 84 + i * 172;
            return (
              <g key={g.name}>
                <text x={x + 71} y={30} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{g.name}</text>
                {g.bits.map((b, j) => (
                  <g key={j}>
                    <rect x={x + j * 48} y={46} width={44} height={44} rx={6} fill={b === '-' ? SURF : tint(g.color, 24)} stroke={g.color} />
                    <text x={x + j * 48 + 22} y={74} textAnchor="middle" className={s.t} style={{fontSize: 18, fontWeight: 700}}>{b}</text>
                    <text x={x + j * 48 + 22} y={110} textAnchor="middle" className={s.ts}>{['r=4', 'w=2', 'x=1'][j]}</text>
                  </g>
                ))}
                <text x={x + 71} y={146} textAnchor="middle" className={s.t}>{g.sum}</text>
                <text x={x + 71} y={182} textAnchor="middle" className={s.t} style={{fontSize: 22, fontWeight: 700}}>{['7', '5', '0'][i]}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </Viz>
  );
}
