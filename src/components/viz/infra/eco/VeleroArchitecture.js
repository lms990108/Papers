import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// Velero 백업 하나가 흘러가는 길: 클러스터 안 Velero 서버와 node-agent가 리소스 묶음과 볼륨 데이터를 클러스터 밖 오브젝트 스토리지(BSL)에 올리고,
// CSI 스냅샷은 스토리지 시스템 안에 남는다. 아래는 같은 버킷을 연결한 새 클러스터가 복원하는 모습.
// 색: 클러스터 파랑(--va), 오브젝트 스토리지 초록(--vok), 스토리지 시스템 스냅샷 주황(--vb), 새 클러스터 보라(--vc).
// 좌표: viewBox 460 x 352. 클러스터 x 12~206, 클러스터 밖 x 266~448.

const W = 460;
const H = 352;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const ACC = 'var(--va)';
const OK = 'var(--vok)';
const ORG = 'var(--vb)';
const PURP = 'var(--vc)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CL = {x: 12, y: 30, w: 194, h: 240};
const SRV = {x: 24, y: 44, w: 170, h: 62};
const NA = {x: 24, y: 118, w: 170, h: 62};
const RAG = {x: 24, y: 192, w: 170, h: 64};
const BKT = {x: 266, y: 30, w: 182, h: 132};
const SNAP = {x: 266, y: 190, w: 152, h: 64};
const NEW = {x: 266, y: 284, w: 182, h: 56};

function Box({b, color, head, l2, l3, tip, tipProps, fillPct = 9, dashed}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={7} fill={tint(color, fillPct)} stroke={color} strokeWidth={1.4} strokeDasharray={dashed ? '5 3' : undefined} pointerEvents="all" />
      <text x={b.x + b.w / 2} y={b.y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.3}}>
        {head}
      </text>
      <TipMark x={b.x + b.w / 2} y={b.y + 19} text={head} bold dy={3} />
      {l2 ? (
        <text x={b.x + b.w / 2} y={b.y + 37} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {l2}
        </text>
      ) : null}
      {l3 ? (
        <text x={b.x + b.w / 2} y={b.y + 53} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {l3}
        </text>
      ) : null}
    </g>
  );
}

export default function VeleroArchitecture() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="Velero 백업 하나가 흘러가는 길"
      caption="Velero 서버는 API에서 읽은 리소스를 묶어 버킷에 올리고(①), node-agent는 볼륨 데이터를 Kopia로 올립니다(②). 데이터 이동 없이 찍은 CSI 스냅샷은 원래 스토리지 안에 남습니다(③). 새 클러스터는 같은 버킷을 연결해 복원합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 클러스터 안에 Velero 서버, node-agent DaemonSet, rag namespace의 파드와 PVC가 있다. 오른쪽 클러스터 밖에는 오브젝트 스토리지 버킷 rag-backup이 있고 그 안에 리소스 묶음과 Kopia 저장소가 있다. 1번 화살표는 Velero 서버에서 버킷으로 리소스 묶음을, 2번 화살표는 node-agent에서 버킷으로 볼륨 데이터를 보낸다. 3번 화살표는 Velero 서버에서 스토리지 시스템 안 CSI 스냅샷으로 간다. 아래에는 같은 버킷을 연결해 복원하는 새 클러스터가 있다."
        >
          <defs>
            <marker id="vaArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <text x={CL.x + CL.w / 2} y={20} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            클러스터 안
          </text>
          <text x={BKT.x + BKT.w / 2} y={20} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            클러스터 밖
          </text>
          <rect x={CL.x} y={CL.y} width={CL.w} height={CL.h} rx={10} fill={tint(ACC, 4)} stroke={ACC} strokeWidth={1.3} />

          <Box
            b={SRV}
            color={ACC}
            head="Velero 서버"
            l2="Deployment, velero ns"
            l3="Backup·Restore·Schedule"
            tip="Backup, Restore, Schedule 커스텀 리소스를 보고 일하는 컨트롤러입니다. API 서버에서 백업 범위의 오브젝트를 읽어 tar로 묶고, CSI 스냅샷을 만들고, node-agent에 볼륨 작업을 맡깁니다."
            tipProps={tipProps}
          />
          <Box
            b={NA}
            color={ACC}
            head="node-agent"
            l2="DaemonSet, 노드마다"
            l3="볼륨 파일을 읽음"
            tip="파일 수준 백업이나 스냅샷 데이터 이동을 할 때 필요합니다. 자기 노드에 붙은 볼륨이나 스냅샷에서 만든 볼륨을 읽어 Kopia로 올립니다."
            tipProps={tipProps}
          />
          <Box
            b={RAG}
            color={MUTED}
            head="rag namespace"
            l2="ingest-api · agent-api · vector-db"
            l3="PVC 2개 (덤프, 벡터 인덱스)"
            fillPct={6}
            tip="백업 대상입니다. 오브젝트 정의는 Velero 서버가 API로 읽고, 볼륨 데이터는 방식에 따라 스냅샷이나 node-agent가 맡습니다."
            tipProps={tipProps}
          />

          <g {...tipProps('BackupStorageLocation(BSL)으로 지정한 S3 호환 버킷입니다. 리소스 tar와 메타데이터, 볼륨 데이터를 담은 Kopia 저장소가 여기에 쌓입니다. 클러스터가 통째로 사라져도 남도록 클러스터 밖에 둡니다.')}>
            <rect x={BKT.x} y={BKT.y} width={BKT.w} height={BKT.h} rx={9} fill={tint(OK, 9)} stroke={OK} strokeWidth={1.5} pointerEvents="all" />
            <text x={BKT.x + BKT.w / 2} y={BKT.y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.3}}>
              오브젝트 스토리지 (BSL)
            </text>
            <TipMark x={BKT.x + BKT.w / 2} y={BKT.y + 20} text="오브젝트 스토리지 (BSL)" bold dy={3} />
            <text x={BKT.x + BKT.w / 2} y={BKT.y + 37} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              버킷 rag-backup
            </text>
            <rect x={BKT.x + 10} y={BKT.y + 48} width={BKT.w - 20} height={32} rx={5} fill={SURF} stroke={OK} strokeWidth={1} />
            <text x={BKT.x + BKT.w / 2} y={BKT.y + 68} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              리소스 tar + 메타데이터
            </text>
            <rect x={BKT.x + 10} y={BKT.y + 88} width={BKT.w - 20} height={32} rx={5} fill={SURF} stroke={OK} strokeWidth={1} />
            <text x={BKT.x + BKT.w / 2} y={BKT.y + 108} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              Kopia 저장소 (볼륨 데이터)
            </text>
          </g>

          <Box
            b={SNAP}
            color={ORG}
            head="CSI 스냅샷"
            l2="스토리지 시스템 안"
            l3="원래 장비와 운명을 같이함"
            tip="데이터 이동(--snapshot-move-data) 없이 찍은 CSI 스냅샷은 원래 스토리지 안에 남고, 버킷에는 그것을 가리키는 정보만 올라갑니다. 스토리지 장비가 고장 나면 스냅샷도 함께 잃습니다."
            tipProps={tipProps}
          />

          <g {...tipProps('① Velero 서버가 API에서 읽은 오브젝트를 JSON으로 묶은 tar와 백업 메타데이터를 버킷에 올립니다.')}>
            <line x1={SRV.x + SRV.w + 2} y1={SRV.y + 20} x2={BKT.x - 3} y2={BKT.y + 64} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vaArrow)" />
            <line x1={SRV.x + SRV.w + 2} y1={SRV.y + 20} x2={BKT.x - 3} y2={BKT.y + 64} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <text x={232} y={SRV.y + 26} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              ①
            </text>
          </g>
          <g {...tipProps('② node-agent가 볼륨 파일(파일 수준 백업)이나 스냅샷 내용(데이터 이동)을 읽어 Kopia 저장소로 올립니다. 이미 올린 조각은 다시 올리지 않습니다.')}>
            <line x1={NA.x + NA.w + 2} y1={NA.y + 25} x2={BKT.x - 3} y2={BKT.y + 104} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vaArrow)" />
            <line x1={NA.x + NA.w + 2} y1={NA.y + 25} x2={BKT.x - 3} y2={BKT.y + 104} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <text x={232} y={NA.y + 12} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              ②
            </text>
          </g>
          <g {...tipProps('③ CSI 스냅샷은 Velero가 VolumeSnapshot을 만들면 CSI 드라이버가 스토리지 시스템 API로 찍습니다. 데이터는 스토리지 안에 있습니다.')}>
            <path d={`M ${RAG.x + RAG.w + 2} ${RAG.y + 32} L ${SNAP.x - 3} ${SNAP.y + 32}`} stroke={ORG} strokeWidth={1.5} strokeDasharray="5 3" fill="none" markerEnd="url(#vaArrow)" />
            <line x1={RAG.x + RAG.w + 2} y1={RAG.y + 32} x2={SNAP.x - 3} y2={SNAP.y + 32} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <text x={232} y={RAG.y + 26} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              ③
            </text>
          </g>

          <Box
            b={NEW}
            color={PURP}
            head="새 클러스터"
            l2="같은 버킷을 BSL로 연결"
            l3="백업 목록이 돌아오고 복원"
            dashed
            tip="Velero는 버킷을 기준으로 삼습니다. 새 클러스터에 Velero를 설치하고 같은 버킷을 연결하면 버킷의 백업이 Backup 리소스로 나타나고, 그것으로 복원합니다. 이전 중에는 ReadOnly로 연결합니다."
            tipProps={tipProps}
          />
          <line x1={BKT.x + BKT.w - 14} y1={BKT.y + BKT.h + 2} x2={NEW.x + NEW.w - 14} y2={NEW.y - 3} stroke={PURP} strokeWidth={1.4} strokeDasharray="4 3" markerEnd="url(#vaArrow)" />
          <text x={BKT.x + BKT.w - 22} y={180} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
            복원·이전
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
