import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 코드 한 줄을 고친 뒤 다시 빌드할 때, Dockerfile 줄 순서에 따라 다시 실행되는 범위.
// 초록: 캐시 재사용, 주황: 다시 실행. 좌표: viewBox 600 x 232.

const W = 600;
const H = 232;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SIDES = [
  {
    x: 8,
    title: '코드를 먼저 복사',
    foot: '라이브러리를 다시 설치함',
    footColor: 'var(--vb)',
    rows: [
      ['FROM python:3.12-slim', true],
      ['COPY . .', false],
      ['RUN pip install …', false],
    ],
  },
  {
    x: 308,
    title: '의존성 목록을 먼저 복사',
    foot: '코드 복사만 다시 함',
    footColor: 'var(--vok)',
    rows: [
      ['FROM python:3.12-slim', true],
      ['COPY requirements.txt .', true],
      ['RUN pip install …', true],
      ['COPY . .', false],
    ],
  },
];

export default function DockerCacheOrder() {
  return (
    <Viz
      title="app.py 한 줄을 고치고 다시 빌드하면"
      caption="위에서 아래로 빌드합니다. 바뀐 줄부터 그 아래는 모두 다시 실행합니다."
    >
      <div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="코드를 먼저 복사하는 Dockerfile은 FROM만 재사용하고 COPY와 pip install을 다시 실행한다. 의존성 목록을 먼저 복사하는 Dockerfile은 FROM, requirements.txt 복사, pip install을 재사용하고 코드 복사만 다시 실행한다."
        >
          {SIDES.map((side) => (
            <g key={side.title}>
              <rect x={side.x} y={8} width={284} height={216} rx={8} fill="none" stroke={LINE} />
              <text x={side.x + 142} y={30} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{side.title}</text>
              {side.rows.map(([code, hit], i) => {
                const y = 42 + i * 36;
                const c = hit ? 'var(--vok)' : 'var(--vb)';
                return (
                  <g key={code}>
                    <rect x={side.x + 8} y={y} width={268} height={30} rx={5} fill={tint(c, 18)} stroke={c} />
                    <text x={side.x + 18} y={y + 19.5} className={s.t} style={{fontSize: 12}}>{code}</text>
                    <text x={side.x + 266} y={y + 19.5} textAnchor="end" className={s.ts}>{hit ? '재사용' : '다시 실행'}</text>
                  </g>
                );
              })}
              <text x={side.x + 142} y={210} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: side.footColor}}>{side.foot}</text>
            </g>
          ))}
        </svg>
      </div>
    </Viz>
  );
}
