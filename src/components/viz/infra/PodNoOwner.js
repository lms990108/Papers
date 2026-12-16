import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 파드를 직접 만들었을 때(위)와 Deployment로 만들었을 때(아래), 노드 장애 뒤에 무슨 일이 생기는지 세 칸으로 비교하는 정적 그림.
// 색: 살아 있는 파드 파랑(--va), 지워진 파드 빨강(--vbad), 새로 생긴 파드 초록(--vok), Deployment·ReplicaSet 보라(--vc).
// 좌표: viewBox 460 x 312. 위 패널 y 0~150, 구분선 y 156, 아래 패널 y 162부터.

const W = 460;
const H = 312;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COL = [82, 230, 378]; // 칸 가운데
const BOX_W = 128;
const BOX_H = 56;
const HEAD_Y = 16;

const ROW1_TITLE = 44;
const ROW1_Y = 56;
const ROW1_NOTE = 136;
const DIV_Y = 156;
const ROW2_TITLE = 180;
const CTRL_Y = 190;
const ROW2_Y = 226;
const ROW2_NOTE = 302;

function PodBox({cx, y, name, ip, node, color, dashed = false, faded = false, tip}) {
  const x = cx - BOX_W / 2;
  return (
    <g {...tip} opacity={faded ? 0.55 : 1}>
      <rect
        x={x}
        y={y}
        width={BOX_W}
        height={BOX_H}
        rx={7}
        fill={tint(color, 14)}
        stroke={color}
        strokeWidth={1.5}
        strokeDasharray={dashed ? '4 3' : undefined}
        pointerEvents="all"
      />
      <text x={cx} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
        {name}
      </text>
      <TipMark x={cx} y={y + 18} text={name} size={12} bold dy={3} />
      <text x={cx} y={y + 34} textAnchor="middle" className={s.ts}>
        {ip}
      </text>
      <text x={cx} y={y + 49} textAnchor="middle" className={s.ts}>
        {node}
      </text>
    </g>
  );
}

function Cross({cx, y}) {
  const c = 'var(--vbad)';
  const m = BOX_H / 2;
  return (
    <g pointerEvents="none">
      <line x1={cx - 22} y1={y + m - 22} x2={cx + 22} y2={y + m + 22} stroke={c} strokeWidth={3} strokeLinecap="round" />
      <line x1={cx + 22} y1={y + m - 22} x2={cx - 22} y2={y + m + 22} stroke={c} strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}

function Arrow({x1, x2, y}) {
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y} x2={x2 - 6} y2={y} stroke={MUTED} strokeWidth={1.5} />
      <polygon points={`${x2},${y} ${x2 - 7},${y - 4} ${x2 - 7},${y + 4}`} fill={MUTED} />
    </g>
  );
}

export default function PodNoOwner() {
  const {tipProps, tipLayer} = useSvgTip();
  const heads = [
    ['처음', '파드가 node-1에서 돌고 있습니다. 파드 IP는 파드가 생길 때 받는 주소입니다.'],
    ['node-1 장애', 'node-1이 꺼지면 그 위의 파드는 비정상으로 처리되고 결국 지워집니다. 파드는 다른 노드로 옮겨지지 않습니다.'],
    ['몇 분 뒤', '장애가 난 뒤 시간이 지난 모습입니다. 누군가 새 파드를 만들어야 다시 요청을 받을 수 있습니다.'],
  ];
  const arrowsY1 = ROW1_Y + BOX_H / 2;
  const arrowsY2 = ROW2_Y + BOX_H / 2;
  const gapL = (i) => COL[i] + BOX_W / 2 + 3;
  const gapR = (i) => COL[i + 1] - BOX_W / 2 - 3;

  return (
    <Viz
      title="노드가 죽었을 때 파드를 다시 만드는 주체"
      caption="위: kind: Pod로 직접 만든 파드는 노드가 죽으면 지워지고 그걸로 끝입니다. 아래: Deployment가 만든 ReplicaSet은 파드 수를 1로 유지하려고 다른 노드에 새 파드를 만듭니다. 새 파드는 이름 끝과 IP가 바뀝니다. 파랑은 돌고 있는 파드, 빨강 ✕는 지워진 파드, 초록은 새로 생긴 파드입니다. IP와 이름 끝 글자는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 칸짜리 비교 그림. 위 줄은 직접 만든 파드가 node-1 장애로 지워진 뒤 빈 칸으로 남는 모습이다. 아래 줄은 Deployment와 ReplicaSet이 관리하는 파드가 지워진 뒤 node-2에 이름과 IP가 다른 새 파드가 생기는 모습이다."
        >
          {heads.map(([h, tip], i) => (
            <g key={h} {...tipProps(tip)}>
              <rect x={COL[i] - 50} y={HEAD_Y - 13} width={100} height={18} fill="none" pointerEvents="all" />
              <text x={COL[i]} y={HEAD_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                {h}
              </text>
              <TipMark x={COL[i]} y={HEAD_Y} text={h} size={11.5} bold dy={3} />
            </g>
          ))}

          {/* ---------- 위: 파드를 직접 만들 때 ---------- */}
          <text x={12} y={ROW1_TITLE} className={s.t} style={{fontWeight: 700}}>
            파드를 직접 만들 때 (kind: Pod)
          </text>
          <PodBox
            cx={COL[0]}
            y={ROW1_Y}
            name="ingest-api"
            ip="IP 10.244.1.17"
            node="node-1"
            color="var(--va)"
            tip={tipProps('kubectl apply로 kind: Pod 매니페스트를 바로 적용해 만든 파드입니다. 이 파드를 지켜보는 컨트롤러가 없습니다.')}
          />
          <Arrow x1={gapL(0)} x2={gapR(0)} y={arrowsY1} />
          <PodBox
            cx={COL[1]}
            y={ROW1_Y}
            name="ingest-api"
            ip="IP 10.244.1.17"
            node="node-1"
            color="var(--vbad)"
            faded
            tip={tipProps('node-1이 죽어 파드가 지워졌습니다. kubectl delete pod로 지워도, 메모리 부족으로 노드에서 쫓겨나도 같습니다.')}
          />
          <Cross cx={COL[1]} y={ROW1_Y} />
          <Arrow x1={gapL(1)} x2={gapR(1)} y={arrowsY1} />
          <g {...tipProps('파드를 다시 만들라고 정해 둔 객체가 없어서 파드 수는 0개로 남습니다. 사람이 알아채고 다시 apply할 때까지 API가 멈춰 있습니다.')}>
            <rect
              x={COL[2] - BOX_W / 2}
              y={ROW1_Y}
              width={BOX_W}
              height={BOX_H}
              rx={7}
              fill="none"
              stroke={LINE}
              strokeWidth={1.5}
              strokeDasharray="4 4"
              pointerEvents="all"
            />
            <text x={COL[2]} y={ROW1_Y + 25} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              파드 0개
            </text>
            <TipMark x={COL[2]} y={ROW1_Y + 25} text="파드 0개" size={12} bold dy={3} />
            <text x={COL[2]} y={ROW1_Y + 42} textAnchor="middle" className={s.ts}>
              다시 만드는 주체 없음
            </text>
          </g>
          <text x={W / 2} y={ROW1_NOTE} textAnchor="middle" className={s.ts}>
            사람이 다시 apply할 때까지 요청을 받을 파드가 없습니다
          </text>

          <line x1={12} y1={DIV_Y} x2={W - 12} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: Deployment로 만들 때 ---------- */}
          <text x={12} y={ROW2_TITLE} className={s.t} style={{fontWeight: 700}}>
            Deployment로 만들 때 (replicas: 1)
          </text>
          <g
            {...tipProps(
              'Deployment는 ReplicaSet을 만들고, ReplicaSet은 label이 맞는 파드가 몇 개인지 계속 세어 replicas와 다르면 파드를 만들거나 지웁니다. 장애 전후로 이 객체는 그대로 남아 있습니다.'
            )}
          >
            <rect
              x={COL[0] - BOX_W / 2}
              y={CTRL_Y}
              width={COL[2] - COL[0] + BOX_W}
              height={24}
              rx={6}
              fill={tint('var(--vc)', 12)}
              stroke="var(--vc)"
              strokeWidth={1.2}
              pointerEvents="all"
            />
            <text x={W / 2} y={CTRL_Y + 16} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
              Deployment → ReplicaSet: 파드 수를 1개로 유지
            </text>
            <TipMark x={W / 2} y={CTRL_Y + 16} text="Deployment → ReplicaSet: 파드 수를 1개로 유지" size={11.5} bold dy={3} />
          </g>
          <PodBox
            cx={COL[0]}
            y={ROW2_Y}
            name="ingest-api-…-abcde"
            ip="IP 10.244.1.17"
            node="node-1"
            color="var(--va)"
            tip={tipProps('ReplicaSet이 만든 파드라 이름 끝에 임의의 다섯 글자가 붙습니다. 파드에는 이 ReplicaSet이 주인이라는 표시(ownerReference)가 달립니다.')}
          />
          <Arrow x1={gapL(0)} x2={gapR(0)} y={arrowsY2} />
          <PodBox
            cx={COL[1]}
            y={ROW2_Y}
            name="ingest-api-…-abcde"
            ip="IP 10.244.1.17"
            node="node-1"
            color="var(--vbad)"
            faded
            tip={tipProps('위와 똑같이 파드는 지워집니다. 다른 점은 ReplicaSet이 파드 수가 0개가 된 것을 알아챈다는 것입니다.')}
          />
          <Cross cx={COL[1]} y={ROW2_Y} />
          <Arrow x1={gapL(1)} x2={gapR(1)} y={arrowsY2} />
          <PodBox
            cx={COL[2]}
            y={ROW2_Y}
            name="ingest-api-…-x2k8q"
            ip="IP 10.244.2.31"
            node="node-2"
            color="var(--vok)"
            tip={tipProps('ReplicaSet이 같은 template으로 새 파드를 만들었습니다. 옛 파드를 옮긴 것이 아니라 새로 만든 것이라 이름 끝, IP, 노드가 모두 다를 수 있습니다.')}
          />
          <text x={W / 2} y={ROW2_NOTE} textAnchor="middle" className={s.ts}>
            새 파드가 다른 노드에 생기고 이름 끝과 IP가 바뀝니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
