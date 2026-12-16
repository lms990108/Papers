import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 파드 → PVC(요청서) → StorageClass(만드는 방법) → PV(클러스터에 등록된 볼륨) → 실제 디스크(NFS 디렉터리)의 관계를 보여 주는 정적 그림.
// 두 파드는 서로 다른 노드에 떠 있고 같은 PVC를 쓴다(ReadWriteMany).
// 색: 파드 파랑/보라, PVC 주황, PV·StorageClass 회색, 디스크 초록.
// 좌표: viewBox 460 x 430. namespace 점선 상자 y 26~218, 그 아래는 클러스터 전체 범위.

const W = 460;
const H = 430;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const ING = 'var(--va)';
const AGT = 'var(--vc)';
const PVC = 'var(--vb)';
const DISK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, label, lines = [], color, tip, dash}) {
  const cx = x + w / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 12)} stroke={color} strokeWidth={1.5} strokeDasharray={dash} pointerEvents="all" />
      <text x={cx} y={y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={cx} y={y + 20} text={label} bold dy={3} />
      {lines.map((ln, i) => (
        <text key={ln} x={cx} y={y + 38 + i * 15} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {ln}
        </text>
      ))}
    </g>
  );
}

export default function VolumeClaimBinding() {
  const {tipProps, tipLayer} = useSvgTip();

  const N1 = {x: 18, y: 50, w: 202, h: 74};
  const N2 = {x: 240, y: 50, w: 202, h: 74};
  const P1 = {x: 34, y: 76, w: 170, h: 38};
  const P2 = {x: 256, y: 76, w: 170, h: 38};
  const C = {x: 120, y: 150, w: 220, h: 58};
  const SC = {x: 12, y: 262, w: 190, h: 58};
  const PV = {x: 258, y: 262, w: 190, h: 58};
  const D = {x: 258, y: 360, w: 190, h: 52};

  const arrow = (x1, y1, x2, y2, color = MUTED, dash) => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} strokeDasharray={dash} markerEnd="url(#vcbArrow)" />
  );

  return (
    <Viz
      title="PVC는 요청서, PV는 실제로 붙는 볼륨"
      caption="두 파드는 PVC 이름만 압니다. PVC가 'nfs 클래스로 10Gi, 여러 노드에서 읽고 쓰기'를 요청하면 StorageClass가 PV를 만들고, PV는 NFS 서버의 실제 디렉터리를 가리킵니다. 파드와 PVC는 namespace 안에 있고, StorageClass와 PV는 클러스터 전체에 하나씩 있습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="노드 1의 ingest-api 파드와 노드 2의 agent-api 파드가 namespace rag 안의 PVC dump-storage를 함께 쓴다. PVC는 StorageClass nfs를 지목하고, StorageClass가 PV를 만든다. PV는 PVC와 1대1로 묶이고 NFS 서버의 디렉터리를 가리킨다."
        >
          <defs>
            <marker id="vcbArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* namespace 범위 */}
          <g {...tipProps('namespace rag: 파드와 PVC는 namespace에 속합니다. 파드는 같은 namespace에 있는 PVC만 이름으로 쓸 수 있습니다.')}>
            <rect x={6} y={26} width={448} height={196} rx={10} fill="none" stroke={LINE} strokeWidth={1.2} strokeDasharray="5 4" pointerEvents="all" />
            <text x={14} y={42} className={s.ts} style={{fontWeight: 700}}>namespace rag</text>
          </g>
          <text x={14} y={244} className={s.ts} style={{fontWeight: 700}}>클러스터 전체</text>

          {/* 노드와 파드 */}
          <g {...tipProps('노드 1: 쿠버네티스가 파드를 띄우는 서버 한 대입니다. ingest-api 파드가 여기에 떠 있습니다.')}>
            <rect x={N1.x} y={N1.y} width={N1.w} height={N1.h} rx={8} fill="none" stroke={MUTED} strokeWidth={1} pointerEvents="all" />
            <text x={N1.x + N1.w - 8} y={N1.y + 16} textAnchor="end" className={s.ts}>노드 1</text>
          </g>
          <g {...tipProps('노드 2: 다른 서버입니다. agent-api 파드가 여기에 떠 있어서, 두 파드가 같은 볼륨을 읽고 쓰려면 볼륨이 여러 노드 동시 마운트를 지원해야 합니다.')}>
            <rect x={N2.x} y={N2.y} width={N2.w} height={N2.h} rx={8} fill="none" stroke={MUTED} strokeWidth={1} pointerEvents="all" />
            <text x={N2.x + N2.w - 8} y={N2.y + 16} textAnchor="end" className={s.ts}>노드 2</text>
          </g>
          <Box {...P1} label="ingest-api 파드" color={ING} tip={tipProps('ingest-api 파드: volumes에 claimName: dump-storage를 적고 /usr/src/data/dump에 붙입니다. 어느 디스크인지는 모릅니다.')} />
          <Box {...P2} label="agent-api 파드" color={AGT} tip={tipProps('agent-api 파드: 같은 claimName: dump-storage를 같은 경로에 붙입니다.')} />

          {arrow(P1.x + P1.w / 2, P1.y + P1.h, C.x + 60, C.y - 2, ING)}
          {arrow(P2.x + P2.w / 2, P2.y + P2.h, C.x + C.w - 60, C.y - 2, AGT)}
          <text x={230} y={140} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>claimName으로 지목</text>

          <Box
            {...C}
            label="PVC dump-storage"
            lines={['10Gi, ReadWriteMany', 'storageClassName: nfs']}
            color={PVC}
            tip={tipProps('PVC: 이만큼의 저장소를 이런 접근 방식으로 달라는 요청서입니다. 개발자가 만드는 쪽은 보통 이것입니다. 조건에 맞는 PV와 묶이면 상태가 Bound가 됩니다.')}
          />

          {/* PVC → StorageClass, StorageClass → PV, PV ↔ PVC, PV → 디스크 */}
          <g {...tipProps('PVC가 storageClassName으로 StorageClass를 지목합니다. 맞는 PV가 아직 없으면 그 클래스의 provisioner가 새로 만듭니다(동적 프로비저닝).')}>
            {arrow(C.x + 40, C.y + C.h, SC.x + SC.w / 2, SC.y - 2, MUTED, '5 3')}
            <line x1={C.x + 40} y1={C.y + C.h} x2={SC.x + SC.w / 2} y2={SC.y - 2} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          <text x={146} y={240} className={s.ts} style={{fontSize: 10.5}}>클래스 지목</text>

          <g {...tipProps('바인딩: PVC 하나와 PV 하나가 1대1로 묶입니다. 한번 묶이면 다른 PVC가 그 PV를 가져가지 못합니다.')}>
            <line x1={C.x + C.w - 40} y1={C.y + C.h} x2={PV.x + PV.w / 2} y2={PV.y} stroke={PVC} strokeWidth={2.5} />
            <line x1={C.x + C.w - 40} y1={C.y + C.h} x2={PV.x + PV.w / 2} y2={PV.y} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          <text x={360} y={238} className={s.ts} style={{fontSize: 10.5, fill: PVC, fontWeight: 700}}>1:1 바인딩</text>

          <g {...tipProps('StorageClass가 PVC의 요청을 보고 PV를 만들어 줍니다.')}>
            {arrow(SC.x + SC.w, SC.y + SC.h / 2, PV.x - 2, PV.y + PV.h / 2)}
            <line x1={SC.x + SC.w} y1={SC.y + SC.h / 2} x2={PV.x - 2} y2={PV.y + PV.h / 2} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={(SC.x + SC.w + PV.x) / 2} y={SC.y + SC.h / 2 - 7} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              만듦
            </text>
          </g>

          <Box
            {...SC}
            label="StorageClass nfs"
            lines={['PV를 만드는 방법', 'reclaimPolicy: Delete']}
            color={MUTED}
            tip={tipProps('StorageClass: 어떤 종류의 저장소를 어떤 프로그램(provisioner)으로 만들지 적은 설정입니다. 보통 클러스터 관리자가 만들어 둡니다. 여기서 만든 PV는 이 클래스의 reclaimPolicy를 물려받고, 적지 않으면 Delete입니다.')}
          />
          <Box
            {...PV}
            label="PV pvc-3f2a…"
            lines={['10Gi, ReadWriteMany', '실제 저장소의 주소']}
            color={MUTED}
            tip={tipProps('PV: 클러스터에 등록된 볼륨 하나입니다. 실제 저장소가 어디 있는지(NFS 서버 주소와 경로 등)를 담고 있습니다. 동적으로 만들어진 PV는 이름이 pvc-로 시작합니다.')}
          />

          {arrow(PV.x + PV.w / 2, PV.y + PV.h, D.x + D.w / 2, D.y - 2, DISK)}
          <Box
            {...D}
            label="NFS 서버 디렉터리"
            lines={['실제 디스크, 파일이 사는 곳']}
            color={DISK}
            tip={tipProps('실제 디스크: 덤프 파일이 실제로 저장되는 곳입니다. 파드가 지워져도 여기 있는 파일은 남습니다. 지워지는지는 PVC를 지울 때 PV의 reclaimPolicy가 정합니다.')}
          />
          <text x={12} y={352} className={s.ts} style={{fontSize: 10.5}}>
            개발자가 쓰는 것: PVC 이름
          </text>
          <text x={12} y={370} className={s.ts} style={{fontSize: 10.5}}>
            관리자·클러스터가 맡는 것:
          </text>
          <text x={12} y={386} className={s.ts} style={{fontSize: 10.5}}>
            StorageClass, PV, 실제 디스크
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
