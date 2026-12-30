import React from 'react';
import {Viz, styles as s} from '../../Viz';

// API 컨테이너에서 localhost로는 DB에 갈 수 없고, 같은 네트워크의 이름 db로는 갈 수 있다.
// 바깥에서는 -p로 연 호스트 포트를 거쳐 들어온다. 좌표: viewBox 600 x 282.

const W = 600;
const H = 282;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

export default function DockerNetworkPaths() {
  return (
    <Viz
      title="컨테이너의 localhost는 어디인가"
      caption="초록 화살표는 연결되는 길, 빨강은 실패하는 길입니다. db라는 이름은 사용자 정의 네트워크 안에서만 찾아집니다."
    >
      <div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="브라우저는 호스트의 8000 포트를 거쳐 summary-api 컨테이너의 8000 포트로 들어온다. summary-api가 localhost:5432에 접속하면 자기 자신을 가리켜 실패하고, db:5432로 접속하면 db 컨테이너에 연결된다."
        >
          <defs>
            <marker id="docker-net-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--vok)" />
            </marker>
            <marker id="docker-net-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--vbad)" />
            </marker>
          </defs>

          <rect x={116} y={8} width={476} height={266} rx={10} fill="none" stroke={LINE} />
          <text x={130} y={30} className={s.t} style={{fontWeight: 700}}>호스트</text>

          <rect x={8} y={110} width={76} height={44} rx={8} fill={SURF} stroke={LINE} />
          <text x={46} y={137} textAnchor="middle" className={s.t}>브라우저</text>

          <rect x={124} y={118} width={60} height={28} rx={5} fill={tint('var(--va)', 18)} stroke="var(--va)" />
          <text x={154} y={136.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>:8000</text>
          <text x={154} y={164} textAnchor="middle" className={s.ts}>-p로 연 포트</text>
          <line x1={84} y1={132} x2={122} y2={132} stroke="var(--vok)" strokeWidth={2} markerEnd="url(#docker-net-ok)" />
          <line x1={184} y1={132} x2={226} y2={132} stroke="var(--vok)" strokeWidth={2} markerEnd="url(#docker-net-ok)" />

          <rect x={210} y={42} width={372} height={222} rx={8} fill="none" stroke="var(--va)" strokeDasharray="5 4" />
          <text x={572} y={62} textAnchor="end" className={s.ts}>사용자 정의 네트워크</text>

          <rect x={228} y={76} width={156} height={174} rx={8} fill={SURF} stroke={LINE} />
          <text x={306} y={98} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>summary-api</text>
          <text x={306} y={136} textAnchor="middle" className={s.t}>앱 :8000</text>
          <rect x={242} y={182} width={128} height={28} rx={5} fill={tint('var(--vbad)', 14)} stroke="var(--vbad)" />
          <text x={306} y={200.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>localhost:5432</text>
          {/* 자기 자신으로 되돌아오는 길 */}
          <path d="M 270 182 C 262 150, 350 150, 342 180" fill="none" stroke="var(--vbad)" strokeWidth={2} markerEnd="url(#docker-net-bad)" />
          <text x={306} y={232} textAnchor="middle" className={s.ts}>자기 안에 DB가 없음</text>

          <rect x={468} y={76} width={100} height={100} rx={8} fill={SURF} stroke={LINE} />
          <text x={518} y={98} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>db</text>
          <text x={518} y={130} textAnchor="middle" className={s.ts}>postgres</text>
          <text x={518} y={148} textAnchor="middle" className={s.ts}>:5432</text>

          <line x1={384} y1={112} x2={466} y2={112} stroke="var(--vok)" strokeWidth={2} markerEnd="url(#docker-net-ok)" />
          <text x={426} y={104} textAnchor="middle" className={s.t} style={{fontSize: 12, fill: 'var(--vok)'}}>db:5432</text>
        </svg>
      </div>
    </Viz>
  );
}
