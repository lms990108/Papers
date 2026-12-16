import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// volumeBindingMode에 따라 블록 디스크가 생기는 영역이 달라지는 장면을 나란히 보여 주는 정적 그림.
// 왼쪽: Immediate. PVC가 생기자마자 영역 a에 디스크가 생기고, 메모리 8Gi를 요청한 파드는 뜰 노드가 없다.
// 오른쪽: WaitForFirstConsumer. 스케줄러가 b1을 먼저 고르고 그 영역에 디스크가 생긴다.
// 좌표: viewBox 460 x 372. 패널 폭 220, 영역 상자 y 44~144 / 162~262, 파드 상자 y 290~330.

const W = 460;
const H = 372;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const POD = 'var(--va)';
const DISK = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Node({x, y, name, free, mark, markColor, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={88} height={38} rx={6} fill={SURF} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
      <text x={x + 44} y={y + 16} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
        {name}
      </text>
      <TipMark x={x + 44} y={y + 16} text={name} size={12} bold dy={3} />
      <text x={x + 44} y={y + 31} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
        남은 메모리 {free}
      </text>
      {mark ? (
        <text x={x + 84} y={y - 3} textAnchor="end" className={s.ts} style={{fontSize: 10, fill: markColor, fontWeight: 700}}>
          {mark}
        </text>
      ) : null}
    </g>
  );
}

function Zone({x, y, label, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={204} height={100} rx={9} fill="none" stroke={LINE} strokeWidth={1.2} strokeDasharray="5 4" pointerEvents="all" />
      <text x={x + 8} y={y + 15} className={s.ts} style={{fontWeight: 700, fontSize: 11}}>
        {label}
      </text>
    </g>
  );
}

function Disk({x, y, label, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={150} height={24} rx={12} fill={tint(DISK, 18)} stroke={DISK} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + 75} y={y + 16} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={x + 75} y={y + 16} text={label} size={10.5} bold dy={3} />
    </g>
  );
}

export default function StorageDeepZoneConflict() {
  const {tipProps, tipLayer} = useSvgTip();

  const panel = (x0, wait) => {
    const za = {x: x0 + 8, y: 44};
    const zb = {x: x0 + 8, y: 162};
    const nodeY = (z) => z.y + 30;
    return (
      <g>
        <text x={x0 + 110} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
          {wait ? 'WaitForFirstConsumer' : 'Immediate (기본값)'}
        </text>
        <text x={x0 + 110} y={34} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {wait ? '파드 자리를 먼저 정하고 디스크를 만듦' : 'PVC가 생기자마자 디스크를 만듦'}
        </text>

        <Zone {...za} label="영역 a" tip={tipProps('가용 영역 a: 클라우드의 한 데이터센터 묶음입니다. 블록 디스크는 만들어진 영역 안의 VM에만 붙습니다.')} />
        <Zone {...zb} label="영역 b" tip={tipProps('가용 영역 b: 영역 a와 떨어진 다른 데이터센터 묶음입니다. 여기의 노드는 메모리가 넉넉합니다.')} />

        <Node
          x={za.x + 10}
          y={nodeY(za)}
          name="a1"
          free="2Gi"
          mark="메모리 부족"
          markColor={BAD}
          tip={tipProps('노드 a1: 남은 메모리가 2Gi라 8Gi를 요청한 vector-db 파드를 받을 수 없습니다. 스케줄러가 걸러 냅니다.')}
        />
        <Node
          x={za.x + 106}
          y={nodeY(za)}
          name="a2"
          free="2Gi"
          mark="메모리 부족"
          markColor={BAD}
          tip={tipProps('노드 a2: a1과 같이 메모리가 모자랍니다.')}
        />
        <Node
          x={zb.x + 10}
          y={nodeY(zb)}
          name="b1"
          free="12Gi"
          mark={wait ? '① 배정' : '영역 불일치'}
          markColor={wait ? OK : BAD}
          tip={tipProps(
            wait
              ? '노드 b1: 메모리가 넉넉해 스케줄러가 먼저 이 노드를 고릅니다. 고른 결과는 PVC의 volume.kubernetes.io/selected-node annotation에 적힙니다.'
              : '노드 b1: 메모리는 넉넉하지만 디스크가 영역 a에 있어서 PV의 node affinity에 걸립니다. 이벤트의 volume node affinity conflict가 이것입니다.',
          )}
        />
        <Node
          x={zb.x + 106}
          y={nodeY(zb)}
          name="b2"
          free="12Gi"
          mark={wait ? '' : '영역 불일치'}
          markColor={BAD}
          tip={tipProps(wait ? '노드 b2: b1과 같이 조건을 만족합니다. 스케줄러는 둘 중 하나를 고릅니다.' : '노드 b2: b1과 같은 이유로 탈락합니다.')}
        />

        {wait ? (
          <Disk
            x={zb.x + 27}
            y={zb.y + 73}
            label="② 디스크 (영역 b)"
            tip={tipProps('WaitForFirstConsumer: 파드가 b1에 배정된 뒤에 provisioner가 b1과 같은 영역 b에 디스크를 만듭니다. 그다음 PV가 생기고 PVC와 묶입니다.')}
          />
        ) : (
          <Disk
            x={za.x + 27}
            y={za.y + 73}
            label="디스크 (영역 a)"
            tip={tipProps('Immediate: PVC가 생기는 순간 provisioner가 파드 사정을 모른 채 영역을 고릅니다. 여기서는 영역 a에 만들었고, PV에는 영역 a 노드에서만 쓸 수 있다는 node affinity가 붙습니다.')}
          />
        )}

        <g
          {...tipProps(
            wait
              ? 'vector-db-0 파드: 메모리 8Gi를 요청합니다. b1에 배정되고 영역 b의 디스크가 붙어 Running이 됩니다.'
              : 'vector-db-0 파드: 메모리 8Gi를 요청합니다. 영역 a 노드는 메모리가, 영역 b 노드는 디스크 영역이 맞지 않아 0/4 노드가 탈락하고 Pending에 머뭅니다.',
          )}
        >
          <rect x={x0 + 20} y={290} width={180} height={40} rx={7} fill={tint(POD, 12)} stroke={POD} strokeWidth={1.5} pointerEvents="all" />
          <text x={x0 + 110} y={306} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
            vector-db-0 (메모리 8Gi)
          </text>
          <TipMark x={x0 + 110} y={306} text="vector-db-0 (메모리 8Gi)" size={12} bold dy={3} />
          <text x={x0 + 110} y={322} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: wait ? OK : BAD, fontWeight: 700}}>
            {wait ? 'b1에서 Running' : 'Pending: 0/4 nodes are available'}
          </text>
        </g>
        <text x={x0 + 110} y={352} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {wait ? 'PVC는 파드가 생길 때까지 Pending' : 'PVC는 Bound인데 파드가 못 뜸'}
        </text>
      </g>
    );
  };

  return (
    <Viz
      title="디스크를 언제 만드느냐에 따라 파드가 뜨기도, 못 뜨기도 한다"
      caption="블록 디스크는 만들어진 영역 안에서만 붙습니다. 왼쪽은 PVC가 생기자마자 영역 a에 디스크를 만들어, 메모리가 남은 영역 b 노드로 파드를 보낼 수 없습니다. 오른쪽은 스케줄러가 노드를 먼저 고르고(①) 그 영역에 디스크를 만듭니다(②)."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 Immediate 모드: 영역 a에 디스크가 생기고, 영역 a 노드 a1과 a2는 남은 메모리가 2Gi라 탈락, 영역 b 노드 b1과 b2는 디스크 영역이 달라 탈락해 vector-db-0 파드가 Pending이다. 오른쪽 WaitForFirstConsumer 모드: 스케줄러가 메모리 12Gi가 남은 b1을 먼저 고르고, 영역 b에 디스크를 만들어 파드가 Running이 된다."
        >
          {panel(0, false)}
          <line x1={230} y1={8} x2={230} y2={360} stroke={LINE} strokeWidth={1} />
          {panel(240, true)}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
