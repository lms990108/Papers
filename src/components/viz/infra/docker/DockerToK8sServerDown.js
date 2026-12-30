import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 위: 도커 서버 한 대가 꺼지면 컨테이너가 모두 사라진다.
// 아래: 쿠버네티스는 남은 노드에 파드를 다시 만든다.
// 좌표: viewBox 600 x 330.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Server({x, y, w, name, down, pods}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={96} rx={8} fill={down ? tint('var(--vbad)', 10) : SURF} stroke={down ? 'var(--vbad)' : LINE} />
      <text x={x + w / 2} y={y + 20} textAnchor="middle" className={s.ts} style={down ? {fill: 'var(--vbad)', fontWeight: 700} : {fontWeight: 700}}>{name}</text>
      {pods.map((p, i) => (
        <g key={p.name}>
          <rect x={x + 10} y={y + 30 + i * 31} width={w - 20} height={26} rx={5} fill={p.c ? tint(p.c, 18) : SURF} stroke={p.c || LINE} strokeDasharray={p.c ? undefined : '5 4'} />
          <text x={x + w / 2} y={y + 47 + i * 31} textAnchor="middle" className={s.ts}>{p.name}</text>
        </g>
      ))}
    </g>
  );
}

export default function DockerToK8sServerDown() {
  return (
    <Viz title="서버 한 대가 꺼졌을 때" caption="점선은 꺼진 서버에 있던 컨테이너, 초록은 다른 노드에 새로 만든 파드입니다.">
      <div>
        <svg viewBox="0 0 600 330" className={s.svg} role="img" aria-label="위: 도커를 돌리는 서버 한 대가 꺼지면 api와 db가 함께 멈추고 받아 줄 다른 서버가 없다. 아래: 쿠버네티스는 노드 1이 꺼지면 거기 있던 api 파드를 노드 2에 새로 만들어 개수 2를 다시 맞춘다.">
          <text x={16} y={22} className={s.t} style={{fontWeight: 700}}>도커: 서버 한 대</text>
          <Server x={16} y={34} w={200} name="서버 (꺼짐)" down pods={[{name: 'api'}, {name: 'db'}]} />
          <text x={240} y={80} className={s.t}>대신 띄워 줄 곳이 없어</text>
          <text x={240} y={102} className={s.t}>사람이 서버를 살릴 때까지 멈춤</text>

          <line x1={16} y1={150} x2={584} y2={150} stroke={LINE} />

          <text x={16} y={176} className={s.t} style={{fontWeight: 700}}>쿠버네티스: api 2개를 유지</text>
          <Server x={16} y={190} w={180} name="노드 1 (꺼짐)" down pods={[{name: 'api'}]} />
          <Server x={210} y={190} w={180} name="노드 2" pods={[{name: 'api', c: 'var(--va)'}, {name: 'api (새로 만듦)', c: 'var(--vok)'}]} />
          <Server x={404} y={190} w={180} name="노드 3" pods={[{name: '다른 앱', c: 'var(--vc)'}]} />
          <text x={300} y={314} textAnchor="middle" className={s.ts}>줄어든 개수를 알아채고 남은 노드에 채움</text>
        </svg>
      </div>
    </Viz>
  );
}
