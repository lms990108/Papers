import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// StatefulSet vector-db(replicas 3)가 만드는 것: headless Service 아래 파드별 DNS 이름, 순번 이름 파드, 파드별 PVC.
// 생성 순서 0 → 1 → 2(앞 파드가 Running·Ready가 된 뒤), 삭제·업데이트 순서 2 → 1 → 0.
// vector-db-1을 지우면 같은 이름으로 다시 떠 data-vector-db-1을 다시 붙이고 IP만 바뀐다(예시 IP).

const W = 460;
const H = 316;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLS = [80, 230, 380];
const PODS = [
  {n: 0, ip: '10.244.2.15', node: 'worker-2'},
  {n: 1, ip: '10.244.3.7', node: 'worker-3', moved: true},
  {n: 2, ip: '10.244.1.31', node: 'worker-1'},
];

const SVC = {x: 120, y: 10, w: 220, h: 36};
const Y_DNS = 78;
const Y_POD = 98;
const POD_H = 52;
const Y_PVC = 186;
const PVC_H = 38;

export default function DaemonsetStatefulsetIdentity() {
  const {tipProps, tipLayer} = useSvgTip();
  const blue = 'var(--va)';
  const pvc = 'var(--vb)';
  return (
    <Viz
      title="StatefulSet vector-db가 만드는 것: 순번 이름, 파드별 DNS, 파드별 PVC"
      caption="headless Service는 가상 IP 없이 파드마다 DNS 이름을 줍니다. 파드는 0번부터 앞 파드가 Ready가 된 뒤 차례로 만들어지고, 줄이거나 업데이트할 때는 2번부터 거꾸로 갑니다. vector-db-1을 지우면 같은 이름으로 다시 떠 data-vector-db-1을 다시 붙이고, 바뀌는 것은 IP와 노드뿐입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="맨 위에 headless Service vector-db(clusterIP None)가 있고 그 아래 세 열이 있다. 각 열은 위에서부터 DNS 이름 vector-db-0.vector-db, vector-db-1.vector-db, vector-db-2.vector-db, 파드 vector-db-0, 1, 2와 그 IP, 그리고 PVC data-vector-db-0, 1, 2(50Gi)다. 생성 순서는 0, 1, 2이고 삭제와 업데이트 순서는 2, 1, 0이다. vector-db-1은 다시 떠 노드와 IP가 바뀌었지만 같은 PVC를 붙였다."
        >
          <defs>
            <marker id="dssArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* headless Service */}
          <g {...tipProps('Service vector-db, clusterIP: None. 가상 IP가 없어서 vector-db.rag.svc.cluster.local을 물으면 Ready인 파드 IP 세 개를 모두 돌려주고, 파드마다 따로 이름을 만들어 줍니다. StatefulSet의 serviceName이 이 Service를 가리킵니다.')}>
            <rect x={SVC.x} y={SVC.y} width={SVC.w} height={SVC.h} rx={7} fill={tint(blue, 12)} stroke={blue} strokeWidth={1.2} pointerEvents="all" />
            <text x={SVC.x + SVC.w / 2} y={SVC.y + 16} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 600}}>
              Service vector-db
            </text>
            <TipMark x={SVC.x + SVC.w / 2} y={SVC.y + 16} text="Service vector-db" size={12} bold />
            <text x={SVC.x + SVC.w / 2} y={SVC.y + 30} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              headless · clusterIP: None
            </text>
          </g>

          {PODS.map((p, i) => {
            const cx = COLS[i];
            const name = `vector-db-${p.n}`;
            const podTip = p.moved
              ? `${name}: 한 번 지워졌다가 다시 떴습니다. 이름과 순번은 그대로이고 같은 PVC data-${name}을 다시 붙였습니다. 바뀐 것은 노드(worker-1 → ${p.node})와 IP(10.244.1.22 → ${p.ip})뿐입니다.`
              : `${name}: ${p.node}에서 도는 파드, IP ${p.ip}. 다시 떠도 이름은 ${name} 그대로입니다. 생성 순서 ${p.n + 1}번째, 삭제·업데이트 순서 ${3 - p.n}번째입니다.`;
            return (
              <g key={p.n}>
                <line x1={SVC.x + SVC.w / 2} y1={SVC.y + SVC.h} x2={cx} y2={Y_DNS - 14} stroke={LINE} strokeWidth={1.2} />
                <g {...tipProps(`DNS 이름 ${name}.vector-db.rag.svc.cluster.local: 언제나 ${name} 파드의 지금 IP를 돌려줍니다. 같은 namespace에서는 ${name}.vector-db로 줄여 씁니다.`)}>
                  <rect x={cx - 70} y={Y_DNS - 14} width={140} height={18} fill="none" pointerEvents="all" />
                  <text x={cx} y={Y_DNS} textAnchor="middle" className={s.ts} style={{fontSize: 10, fontFamily: 'var(--ifm-font-family-monospace)'}}>
                    {`${name}.vector-db`}
                  </text>
                </g>
                <g {...tipProps(podTip)}>
                  <rect
                    x={cx - 66}
                    y={Y_POD}
                    width={132}
                    height={POD_H}
                    rx={7}
                    fill={tint(blue, 20)}
                    stroke={blue}
                    strokeWidth={1.3}
                    strokeDasharray={p.moved ? '5 3' : undefined}
                    pointerEvents="all"
                  />
                  <text x={cx} y={Y_POD + 19} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 600}}>
                    {name}
                  </text>
                  <text x={cx} y={Y_POD + 33} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                    {p.ip}
                  </text>
                  <text x={cx} y={Y_POD + 46} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
                    {p.moved ? `${p.node}에서 다시 뜸` : p.node}
                  </text>
                </g>
                <line x1={cx} y1={Y_POD + POD_H} x2={cx} y2={Y_PVC - 2} stroke={MUTED} strokeWidth={1.2} markerEnd="url(#dssArrow)" />
                <g {...tipProps(`PVC data-${name}: volumeClaimTemplates의 틀 이름 data에 파드 이름을 붙여 만든 ${name} 전용 PVC입니다. 파드가 지워져도, StatefulSet을 줄이거나 지워도 기본으로 남습니다.`)}>
                  <rect x={cx - 62} y={Y_PVC} width={124} height={PVC_H} rx={6} fill={tint(pvc, 14)} stroke={pvc} strokeWidth={1.1} pointerEvents="all" />
                  <text x={cx} y={Y_PVC + 16} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
                    {`data-${name}`}
                  </text>
                  <text x={cx} y={Y_PVC + 30} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                    50Gi · RWO
                  </text>
                </g>
              </g>
            );
          })}

          {/* 순서 */}
          <g {...tipProps('podManagementPolicy: OrderedReady(기본). vector-db-0이 Running이고 Ready가 된 뒤에 vector-db-1을 만들고, 1이 Ready가 된 뒤에 2를 만듭니다. Ready까지 40초면 세 개에 120초가 걸립니다.')}>
            <rect x={10} y={244} width={440} height={22} fill="none" pointerEvents="all" />
            <line x1={COLS[0]} y1={256} x2={COLS[2]} y2={256} stroke={blue} strokeWidth={1.4} markerEnd="url(#dssArrow)" />
            <text x={14} y={260} className={s.ts} style={{fontSize: 10.5, fontWeight: 600, fill: blue}}>
              생성
            </text>
            <text x={(COLS[0] + COLS[1]) / 2} y={250} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              0번 Ready 뒤
            </text>
            <text x={(COLS[1] + COLS[2]) / 2} y={250} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              1번 Ready 뒤
            </text>
          </g>
          <g {...tipProps('줄일 때와 RollingUpdate는 큰 순번부터 갑니다. vector-db-2가 완전히 내려가거나 새 버전으로 Ready가 된 뒤에 vector-db-1로 넘어갑니다. partition을 2로 두면 2번만 바꾸고 멈춥니다.')}>
            <rect x={10} y={276} width={440} height={22} fill="none" pointerEvents="all" />
            <line x1={COLS[2]} y1={288} x2={COLS[0]} y2={288} stroke="var(--vb)" strokeWidth={1.4} markerEnd="url(#dssArrow)" />
            <text x={14} y={292} className={s.ts} style={{fontSize: 10.5, fontWeight: 600, fill: 'var(--vb)'}}>
              삭제
            </text>
            <text x={14} y={306} className={s.ts} style={{fontSize: 10.5, fontWeight: 600, fill: 'var(--vb)'}}>
              업데이트
            </text>
            <text x={(COLS[1] + COLS[2]) / 2} y={304} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              2번부터 거꾸로
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
