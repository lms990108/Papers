import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 상한이 없는 컨테이너 하나가 서버의 메모리와 디스크를 다 차지하는 상황.
// 좌표: viewBox 600 x 250.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 막대 하나: x, 폭, 색, 이름
function Bar({y, parts}) {
  return parts.map((p) => (
    <g key={p.name}>
      <rect x={p.x} y={y} width={p.w} height={40} fill={p.c ? tint(p.c, 22) : SURF} stroke={p.c || LINE} />
      <text x={p.x + p.w / 2} y={y + 25} textAnchor="middle" className={s.ts}>{p.name}</text>
    </g>
  ));
}

export default function DockerProdNoLimits() {
  return (
    <Viz title="상한이 없는 서버" caption="메모리 8GB, 디스크 100GB인 서버를 가정한 설명용 값입니다.">
      <div>
        <svg viewBox="0 0 600 250" className={s.svg} role="img" aria-label="메모리 8GB 중 api가 처음에는 1GB를 쓰다가 7GB까지 늘어 db가 쓸 자리가 없어진다. 디스크 100GB 중 api의 로그 파일이 70GB를 차지해 남은 공간이 없어진다.">
          <text x={16} y={22} className={s.t} style={{fontWeight: 700}}>메모리 8GB, 배포 직후</text>
          <Bar y={32} parts={[
            {x: 16, w: 71, c: 'var(--va)', name: 'api 1GB'},
            {x: 87, w: 142, c: 'var(--vc)', name: 'db 2GB'},
            {x: 229, w: 355, name: '남음'},
          ]} />
          <text x={16} y={100} className={s.t} style={{fontWeight: 700}}>메모리 8GB, 사흘 뒤</text>
          <Bar y={110} parts={[
            {x: 16, w: 497, c: 'var(--vbad)', name: 'api 7GB (계속 늘어남)'},
            {x: 513, w: 71, c: 'var(--vc)', name: 'db 1GB'},
          ]} />
          <text x={16} y={178} className={s.t} style={{fontWeight: 700}}>디스크 100GB, 석 달 뒤</text>
          <Bar y={188} parts={[
            {x: 16, w: 170, c: 'var(--vc)', name: '이미지·db 30GB'},
            {x: 186, w: 398, c: 'var(--vbad)', name: 'api 로그 파일 70GB'},
          ]} />
        </svg>
      </div>
    </Viz>
  );
}
