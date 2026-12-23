import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 한 파드 안의 컨테이너 둘이 파드 IP와 볼륨을 함께 쓰는 모습을 보여 주는 정적 그림.
// 색: 파드·컨테이너 파랑(--va), 공유 볼륨 주황(--vb).
// 좌표: viewBox 460 x 280. node-1 x 8~324, y 8~248. 파드 x 20~312, y 40~236. 컨테이너 y 80~132(x 32~152, 180~300),
//   볼륨 y 180~220. 옆 파드 agent-api x 352~452, y 76~140. 아래 설명 y 270.

const W = 460;
const H = 280;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const RUN = 'var(--va)';
const VOL = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CONTAINERS = [
  {x: 32, name: 'ingest-api', sub: ':18083', tip: '앱 컨테이너입니다. 18083 포트로 요청을 받고 로그 파일을 공유 볼륨에 씁니다.'},
  {x: 180, name: '로그 수집기', sub: '보조 컨테이너', tip: '앱 옆에서 돕는 컨테이너(사이드카)입니다. 같은 볼륨에서 로그 파일을 읽어 다른 곳으로 보냅니다.'},
];

export default function PodSharedBox() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="파드는 IP 하나와 볼륨을 함께 쓰는 컨테이너 묶음"
      caption="같은 파드의 컨테이너는 IP를 함께 써서 localhost로 서로 부르고, 볼륨을 통해 파일을 주고받습니다. 다른 파드는 IP가 따로 있습니다. IP와 포트는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="node-1 안의 파드(IP 10.244.1.17)에 ingest-api 컨테이너와 로그 수집기 컨테이너가 있다. 둘은 localhost로 서로 부르고, 공유 볼륨 logs에 ingest-api가 쓰고 로그 수집기가 읽는다. 다른 파드 agent-api(IP 10.244.2.9)는 IP로, 실제로는 Service를 거쳐 부른다."
        >
          <defs>
            <marker id="psbArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <g {...tipProps('노드는 파드가 놓이는 서버 한 대입니다. 한 파드의 컨테이너들은 항상 같은 노드에 함께 놓입니다.')}>
            <rect x={8} y={8} width={316} height={240} rx={10} fill={tint(MUTED, 5)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
            <text x={18} y={26} className={s.t} style={{fontWeight: 700}}>
              node-1
            </text>
          </g>

          <g {...tipProps('파드는 함께 배치되고 함께 지워지는 컨테이너 묶음입니다.')}>
            <rect x={20} y={40} width={292} height={196} rx={10} fill={tint(RUN, 6)} stroke={RUN} strokeWidth={1.8} pointerEvents="all" />
          </g>
          <g {...tipProps('IP는 컨테이너마다가 아니라 파드에 하나 붙습니다. 그래서 같은 파드의 컨테이너끼리는 같은 포트를 동시에 쓸 수 없습니다. 파드가 새로 만들어지면 IP도 바뀔 수 있습니다.')}>
            <rect x={90} y={30} width={152} height={20} rx={10} fill={SURF} stroke={RUN} strokeWidth={1.4} />
            <text x={166} y={44} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700}}>
              파드 IP 10.244.1.17
            </text>
          </g>

          <g {...tipProps('두 컨테이너는 네트워크를 함께 쓰므로 http://localhost:18083처럼 localhost로 부를 수 있습니다.')}>
            <text x={166} y={70} textAnchor="middle" className={s.ts}>
              localhost로 서로 부름
            </text>
            <TipMark x={166} y={70} text="localhost로 서로 부름" size={11.5} dy={3} />
            <line x1={154} y1={106} x2={178} y2={106} stroke={MUTED} strokeWidth={1.5} markerStart="url(#psbArrow)" markerEnd="url(#psbArrow)" />
            <rect x={152} y={96} width={28} height={20} fill="none" pointerEvents="all" />
          </g>

          {CONTAINERS.map((c) => (
            <g key={c.name} {...tipProps(c.tip)}>
              <rect x={c.x} y={80} width={120} height={52} rx={7} fill={tint(RUN, 18)} stroke={RUN} strokeWidth={1.3} />
              <text x={c.x + 60} y={102} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                {c.name}
              </text>
              <text x={c.x + 60} y={120} textAnchor="middle" className={s.ts}>
                {c.sub}
              </text>
            </g>
          ))}

          {/* 쓰기: 컨테이너 -> 볼륨, 읽기: 볼륨 -> 컨테이너 */}
          <line x1={92} y1={134} x2={92} y2={178} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#psbArrow)" />
          <text x={100} y={160} className={s.ts}>
            쓰기
          </text>
          <line x1={240} y1={178} x2={240} y2={134} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#psbArrow)" />
          <text x={248} y={160} className={s.ts}>
            읽기
          </text>

          <g {...tipProps('파드에 정의한 볼륨은 그 파드의 컨테이너들이 각자 원하는 경로에 붙여 함께 씁니다. emptyDir 볼륨이라면 파드가 지워질 때 내용도 사라집니다.')}>
            <rect x={32} y={180} width={268} height={40} rx={8} fill={tint(VOL, 14)} stroke={VOL} strokeWidth={1.4} />
            <text x={166} y={205} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              공유 볼륨 logs
            </text>
            <TipMark x={166} y={205} text="공유 볼륨 logs" bold />
          </g>

          <g {...tipProps('다른 파드는 IP가 다릅니다. 파드 IP는 바뀔 수 있어서 실제로는 바뀌지 않는 이름과 주소를 주는 Service를 거쳐 부릅니다.')}>
            <line x1={314} y1={106} x2={350} y2={106} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#psbArrow)" />
            <rect x={312} y={96} width={40} height={20} fill="none" pointerEvents="all" />
            <rect x={352} y={76} width={100} height={64} rx={9} fill={tint(RUN, 8)} stroke={RUN} strokeWidth={1.5} pointerEvents="all" />
            <text x={402} y={102} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 11.5}}>
              agent-api 파드
            </text>
            <text x={402} y={122} textAnchor="middle" className={s.ts}>
              10.244.2.9
            </text>
            <text x={402} y={158} textAnchor="middle" className={s.ts}>
              다른 노드
            </text>
          </g>

          <text x={W / 2} y={270} textAnchor="middle" className={s.ts}>
            다른 파드는 IP(실제로는 Service)로 부름
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
