import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// CSI 드라이버가 PVC 하나에 디스크를 만들어 파드에 붙이기까지의 다섯 단계를 한 장에 보여 주는 정적 그림.
// 위: API 서버에 기록되는 오브젝트(PVC, PV, VolumeAttachment). 가운데 왼쪽: controller 플러그인, 오른쪽: 노드 b1.
// 아래: 클라우드 저장소 API. 번호는 본문 목록 1~5와 같다.
// 좌표: viewBox 460 x 430.

const W = 460;
const H = 430;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const OBJ = 'var(--vb)';
const CTRL = 'var(--vc)';
const NODE = 'var(--va)';
const DISK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, label, sub, color, tip, bold = true}) {
  const cx = x + w / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={tint(color, 12)} stroke={color} strokeWidth={1.4} pointerEvents="all" />
      <text x={cx} y={sub ? y + h / 2 - 2 : y + h / 2 + 4} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 400, fontSize: 11.5}}>
        {label}
      </text>
      <TipMark x={cx} y={sub ? y + h / 2 - 2 : y + h / 2 + 4} text={label} size={11.5} bold={bold} dy={3} />
      {sub ? (
        <text x={cx} y={y + h / 2 + 12} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Num({x, y, n}) {
  return (
    <g>
      <circle cx={x} cy={y} r={9} fill="var(--ifm-font-color-base)" />
      <text x={x} y={y + 4} textAnchor="middle" style={{fontSize: 11, fontWeight: 700, fill: SURF}}>
        {n}
      </text>
    </g>
  );
}

export default function StorageDeepCsiFlow() {
  const {tipProps, tipLayer} = useSvgTip();

  const PVC = {x: 16, y: 40, w: 130, h: 44};
  const PV = {x: 165, y: 40, w: 130, h: 44};
  const VA = {x: 314, y: 40, w: 130, h: 44};
  const CP = {x: 10, y: 130, w: 212, h: 186};
  const ND = {x: 238, y: 130, w: 212, h: 186};
  const PROV = {x: 22, y: 158, w: 188, h: 32};
  const ATT = {x: 22, y: 198, w: 188, h: 32};
  const RES = {x: 22, y: 238, w: 188, h: 28};
  const DRV = {x: 22, y: 274, w: 188, h: 32};
  const KUB = {x: 250, y: 158, w: 188, h: 32};
  const NPL = {x: 250, y: 204, w: 188, h: 40};
  const POD = {x: 250, y: 262, w: 188, h: 44};
  const CLOUD = {x: 10, y: 350, w: 440, h: 64};

  const arrow = (x1, y1, x2, y2, color = MUTED, dash) => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.5} strokeDasharray={dash} markerEnd="url(#sdcfArrow)" />
  );

  return (
    <Viz
      title="CSI 드라이버가 PVC에 디스크를 만들어 붙이기까지"
      caption="controller 플러그인의 사이드카가 API 서버의 오브젝트(PVC, VolumeAttachment)를 지켜보다가 드라이버를 불러 디스크를 만들고(②) VM에 붙입니다(④). 파드가 뜬 노드의 kubelet은 node 플러그인을 불러 포맷과 마운트를 맡깁니다(⑤). 점선은 지켜보기, 실선은 호출입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="1. StatefulSet이 PVC를 만든다. 2. controller 플러그인의 external-provisioner가 PVC를 보고 CSI 드라이버로 클라우드에 디스크를 만들고 PV를 등록한다. 3. 파드가 노드 b1에 배정되면 VolumeAttachment가 생긴다. 4. external-attacher가 디스크를 b1 VM에 붙인다. 5. b1의 kubelet이 node 플러그인을 불러 디스크를 포맷하고 파드에 마운트한다."
        >
          <defs>
            <marker id="sdcfArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <text x={10} y={26} className={s.ts} style={{fontWeight: 700}}>API 서버에 기록되는 오브젝트</text>
          <Box {...PVC} label="PVC" sub="data-vector-db-0" color={OBJ} tip={tipProps('① PVC: vector-db StatefulSet의 volumeClaimTemplates가 파드마다 하나씩 만듭니다. storageClassName: fast-ssd를 적고 있습니다.')} />
          <Box {...PV} label="PV" sub="pvc-7c1e…" color={OBJ} tip={tipProps('PV: external-provisioner가 디스크를 만든 뒤 등록합니다. 실제 디스크 ID(volumeHandle)와 영역 조건(node affinity)을 담습니다.')} />
          <Box {...VA} label="VolumeAttachment" sub="PV → 노드 b1" color={OBJ} tip={tipProps('③ VolumeAttachment: 파드가 b1에 배정되면 컨트롤 플레인(attach-detach 컨트롤러)이 "이 PV를 b1에 붙여라"는 뜻으로 만듭니다. kubectl get volumeattachment의 ATTACHED 칸으로 붙었는지 봅니다.')} />
          <Num x={PVC.x + 10} y={PVC.y - 2} n={1} />
          <Num x={VA.x + 10} y={VA.y - 2} n={3} />

          {/* controller 플러그인 */}
          <g {...tipProps('controller 플러그인: Deployment나 StatefulSet으로 클러스터 어딘가에 뜹니다. 저장소 API를 부르는 일을 모두 여기서 합니다.')}>
            <rect x={CP.x} y={CP.y} width={CP.w} height={CP.h} rx={9} fill="none" stroke={CTRL} strokeWidth={1.2} strokeDasharray="5 4" pointerEvents="all" />
            <text x={CP.x + 8} y={CP.y + 16} className={s.ts} style={{fontWeight: 700}}>controller 플러그인</text>
          </g>
          <Box {...PROV} label="external-provisioner" color={CTRL} bold={false} tip={tipProps('external-provisioner: 새 PVC를 지켜보다가 드라이버에 CreateVolume을 요청하고, 디스크가 생기면 PV를 등록해 PVC와 묶습니다.')} />
          <Box {...ATT} label="external-attacher" color={CTRL} bold={false} tip={tipProps('external-attacher: VolumeAttachment를 지켜보다가 드라이버에 ControllerPublishVolume(디스크를 VM에 붙이기)을 요청합니다. NFS처럼 붙이기 단계가 없는 드라이버에는 없습니다.')} />
          <Box {...RES} label="resizer · snapshotter" color={CTRL} bold={false} tip={tipProps('external-resizer는 PVC 크기 변경을, csi-snapshotter는 VolumeSnapshotContent를 지켜보다가 드라이버의 확장·스냅샷 호출을 부릅니다.')} />
          <Box {...DRV} label="CSI 드라이버" color={CTRL} tip={tipProps('CSI 드라이버(controller 쪽): 저장소 회사가 만든 프로그램입니다. 사이드카와 같은 파드 안에서 유닉스 소켓으로 호출을 받아 클라우드 API를 부릅니다.')} />
          <Num x={PROV.x + PROV.w - 4} y={PROV.y + 2} n={2} />
          <Num x={ATT.x + ATT.w - 4} y={ATT.y + 2} n={4} />

          {/* 노드 b1 */}
          <g {...tipProps('노드 b1: 파드가 배정된 노드입니다. node 플러그인은 DaemonSet이라 모든 노드에 하나씩 떠 있습니다.')}>
            <rect x={ND.x} y={ND.y} width={ND.w} height={ND.h} rx={9} fill="none" stroke={NODE} strokeWidth={1.2} strokeDasharray="5 4" pointerEvents="all" />
            <text x={ND.x + 8} y={ND.y + 16} className={s.ts} style={{fontWeight: 700}}>노드 b1</text>
          </g>
          <Box {...KUB} label="kubelet" color={NODE} tip={tipProps('kubelet: 파드를 띄우기 전에 볼륨이 붙었는지 확인하고, node 플러그인을 불러 마운트를 맡깁니다.')} />
          <Box {...NPL} label="node 플러그인 (DaemonSet)" sub="+ node-driver-registrar" color={NODE} tip={tipProps('node 플러그인: 노드에 붙은 디스크를 포맷하고(NodeStageVolume) 파드 디렉터리에 마운트합니다(NodePublishVolume). node-driver-registrar가 드라이버를 kubelet에 등록합니다.')} />
          <Box {...POD} label="vector-db-0" sub="/var/lib/vector 에 마운트" color={NODE} tip={tipProps('파드 vector-db-0: 마운트가 끝나야 컨테이너가 뜹니다. 실패하면 파드 이벤트에 FailedMount가 남고 ContainerCreating에 머뭅니다.')} />
          {arrow(KUB.x + KUB.w / 2, KUB.y + KUB.h, NPL.x + NPL.w / 2, NPL.y - 2, NODE)}
          {arrow(NPL.x + NPL.w / 2, NPL.y + NPL.h, POD.x + POD.w / 2, POD.y - 2, NODE)}
          <Num x={NPL.x + NPL.w - 4} y={NPL.y + 2} n={5} />

          {/* 지켜보기(점선): 오브젝트 → 사이드카 */}
          <g {...tipProps('지켜보기: 사이드카는 API 서버의 PVC와 VolumeAttachment를 watch합니다. 새 오브젝트가 생기면 그때 드라이버를 부릅니다.')}>
            {arrow(PVC.x + 120, PVC.y + PVC.h, PROV.x + 114, PROV.y - 2, MUTED, '4 3')}
            <path d={`M${VA.x + 16} ${VA.y + VA.h} V120 H230 V${ATT.y + ATT.h / 2} H${ATT.x + ATT.w + 2}`} fill="none" stroke={MUTED} strokeWidth={1.5} strokeDasharray="4 3" markerEnd="url(#sdcfArrow)" />
            <path d={`M${VA.x + 16} ${VA.y + VA.h} V120 H230 V${ATT.y + ATT.h / 2} H${ATT.x + ATT.w + 2}`} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          {/* provisioner → PV 등록 */}
          {arrow(PROV.x + 150, PROV.y - 2, PV.x + 40, PV.y + PV.h + 2, OBJ)}
          <text x={196} y={126} className={s.ts} style={{fontSize: 10}}>PV 등록</text>
          {/* 드라이버 → 클라우드 */}
          {arrow(DRV.x + DRV.w / 2, DRV.y + DRV.h, DRV.x + DRV.w / 2, CLOUD.y - 2, CTRL)}
          <text x={DRV.x + DRV.w / 2 + 6} y={CLOUD.y - 12} className={s.ts} style={{fontSize: 10}}>CreateVolume, 붙이기</text>

          {/* 클라우드 저장소 */}
          <g {...tipProps('클라우드 저장소: 드라이버의 호출로 영역 b에 디스크가 생기고, 노드 b1의 VM에 장치로 붙습니다. 파드 안에서는 이 디스크가 마운트 경로의 디렉터리로 보입니다.')}>
            <rect x={CLOUD.x} y={CLOUD.y} width={CLOUD.w} height={CLOUD.h} rx={9} fill={tint(DISK, 10)} stroke={DISK} strokeWidth={1.4} pointerEvents="all" />
            <text x={CLOUD.x + 10} y={CLOUD.y + 18} className={s.t} style={{fontWeight: 700, fontSize: 12}}>클라우드 저장소 API</text>
            <TipMark x={CLOUD.x + 10} y={CLOUD.y + 18} text="클라우드 저장소 API" size={12} bold anchor="start" dy={3} />
            <rect x={300} y={CLOUD.y + 18} width={130} height={30} rx={15} fill={tint(DISK, 25)} stroke={DISK} strokeWidth={1.4} />
            <text x={365} y={CLOUD.y + 37} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 700}}>디스크 20Gi (영역 b)</text>
            <text x={CLOUD.x + 10} y={CLOUD.y + 40} className={s.ts} style={{fontSize: 10}}>디스크 생성 → VM b1에 장치로 붙음</text>
          </g>
          {/* 디스크 → 노드(장치로 보임) */}
          {arrow(365, CLOUD.y, 365, ND.y + ND.h + 2, DISK, '4 3')}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
