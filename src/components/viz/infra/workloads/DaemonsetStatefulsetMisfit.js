import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 문제 상황 그림. 노드마다 하나여야 하는 log-agent와, 복제본마다 자기 디스크가 있어야 하는 vector-db를
// 둘 다 Deployment(replicas 3)로 띄웠을 때 생기는 일을 정적으로 보여 준다.
// 위: log-agent가 worker-1에 2개, worker-2에 1개, worker-3에 0개. 새로 붙인 worker-4도 빠진다.
// 아래: vector-db 파드 3개가 PVC 하나(ReadWriteOnce)를 가리켜 다른 노드의 두 파드가 Multi-Attach error로 멈춘다.

const W = 460;
const H = 382;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Node({x, y, w, h, name, dashed, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={7}
        fill={dashed ? 'none' : tint(MUTED, 5)}
        stroke={MUTED}
        strokeWidth={1}
        strokeDasharray={dashed ? '4 3' : undefined}
        pointerEvents="all"
      />
      <text x={x + 8} y={y + 15} className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
        {name}
      </text>
      <TipMark x={x + 8} y={y + 15} text={name} size={10.5} bold anchor="start" dy={3} />
    </g>
  );
}

function Pod({x, y, w, label, color, sub, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={sub ? 32 : 22} rx={5} fill={tint(color, 22)} stroke={color} strokeWidth={1.2} pointerEvents="all" />
      <text x={x + w / 2} y={y + 15} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
        {label}
      </text>
      {sub ? (
        <text x={x + w / 2} y={y + 27} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fill: color, fontWeight: 600}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

export default function DaemonsetStatefulsetMisfit() {
  const {tipProps, tipLayer} = useSvgTip();
  const NW = 104;
  const NX = [8, 118, 228, 338];
  const NY = 34;
  const NH = 118;
  const agent = 'var(--va)';
  const app = MUTED;
  const bad = 'var(--vbad)';
  const ok = 'var(--vok)';

  const BX = [8, 160, 312];
  const BW = 140;
  const BY = 210;
  const BH = 76;
  const PVC = {x: 150, y: 330, w: 160, h: 40};

  return (
    <Viz
      title="Deployment로 띄우면: 개수만 맞고 자리와 이름은 맞지 않는다"
      caption="위: replicas 3인 log-agent Deployment는 스케줄러가 고른 노드에 뜹니다. worker-1에 두 개, worker-3에는 하나도 없고, 새로 붙인 worker-4도 빠집니다. 아래: replicas 3인 vector-db Deployment는 세 파드가 PVC 하나를 가리킵니다. ReadWriteOnce라 다른 노드의 두 파드는 볼륨을 붙이지 못하고, 이름 끝은 무작위라 복제본을 이름으로 가리킬 수 없습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽: log-agent Deployment replicas 3. worker-1에 log-agent 2개와 ingest-api, worker-2에 log-agent 1개와 agent-api, worker-3에 ingest-api만 있어 로그를 모으지 않는다. 새로 붙인 worker-4에는 log-agent가 없다. 아래쪽: vector-db Deployment replicas 3. worker-1의 파드는 PVC를 붙여 Running, worker-2와 worker-3의 파드는 같은 PVC를 붙이지 못해 ContainerCreating에 머문다."
        >
          <text x={8} y={22} className={s.t} style={{fontWeight: 600, fontSize: 12}}>
            log-agent: Deployment, replicas 3
          </text>
          <Node x={NX[0]} y={NY} w={NW} h={NH} name="worker-1" tipProps={tipProps} tip="worker-1: 자원이 가장 많이 남아 스케줄러가 log-agent 두 개를 모두 여기에 놓았습니다. 같은 /var/log를 두 파드가 읽어 같은 로그가 두 번 갈 수 있습니다." />
          <Pod x={NX[0] + 8} y={NY + 24} w={NW - 16} label="log-agent" color={agent} tipProps={tipProps} tip="log-agent 파드 1: worker-1의 /var/log를 읽습니다." />
          <Pod x={NX[0] + 8} y={NY + 52} w={NW - 16} label="log-agent" color={bad} tipProps={tipProps} tip="log-agent 파드 2: 같은 worker-1에 또 떴습니다. 이 노드에는 필요 없는 두 번째 수집기입니다." />
          <Pod x={NX[0] + 8} y={NY + 82} w={NW - 16} label="ingest-api" color={app} tipProps={tipProps} tip="ingest-api 파드: 이 노드의 로그는 수집됩니다." />

          <Node x={NX[1]} y={NY} w={NW} h={NH} name="worker-2" tipProps={tipProps} tip="worker-2: log-agent가 하나 있어 정상입니다." />
          <Pod x={NX[1] + 8} y={NY + 24} w={NW - 16} label="log-agent" color={agent} tipProps={tipProps} tip="log-agent 파드 3: worker-2의 /var/log를 읽습니다." />
          <Pod x={NX[1] + 8} y={NY + 82} w={NW - 16} label="agent-api" color={app} tipProps={tipProps} tip="agent-api 파드: 이 노드의 로그는 수집됩니다." />

          <Node x={NX[2]} y={NY} w={NW} h={NH} name="worker-3" tipProps={tipProps} tip="worker-3: log-agent가 하나도 없습니다. replicas 3은 이미 채워졌으므로 Deployment는 아무것도 하지 않습니다." />
          <g {...tipProps('worker-3에는 수집기가 없어 이 노드에서 도는 ingest-api의 로그가 로그 저장소에 가지 않습니다. 장애가 나도 이 노드의 로그는 보이지 않습니다.')}>
            <rect x={NX[2] + 8} y={NY + 24} width={NW - 16} height={50} rx={5} fill="none" stroke={bad} strokeDasharray="3 3" pointerEvents="all" />
            <text x={NX[2] + NW / 2} y={NY + 44} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: bad, fontWeight: 600}}>
              수집기 없음
            </text>
            <text x={NX[2] + NW / 2} y={NY + 60} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fill: bad}}>
              로그가 안 모임
            </text>
          </g>
          <Pod x={NX[2] + 8} y={NY + 82} w={NW - 16} label="ingest-api" color={app} tipProps={tipProps} tip="ingest-api 파드: 같은 앱이지만 worker-3에 떴다는 이유로 로그가 빠집니다." />

          <Node x={NX[3]} y={NY} w={NW} h={NH} name="worker-4 (새 노드)" dashed tipProps={tipProps} tip="새로 붙인 worker-4: replicas는 여전히 3이라 log-agent가 생기지 않습니다. 노드를 늘릴 때마다 사람이 replicas를 고쳐야 하고, 그래도 어느 노드에 뜰지는 보장되지 않습니다." />
          <text x={NX[3] + NW / 2} y={NY + 62} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: bad}}>
            replicas 3 그대로
          </text>
          <text x={NX[3] + NW / 2} y={NY + 76} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: bad}}>
            → 수집기 없음
          </text>

          {/* 아래: vector-db */}
          <text x={8} y={BY - 12} className={s.t} style={{fontWeight: 600, fontSize: 12}}>
            vector-db: Deployment, replicas 3, PVC 하나
          </text>
          {[0, 1, 2].map((i) => {
            const names = ['x2k8q', 'p7m4c', 'z9w1d'];
            const okPod = i === 0;
            const tip = okPod
              ? `vector-db-7c9d8b6f5d-${names[i]}: 먼저 뜬 파드라 PVC를 worker-1에 붙여 Running입니다. 이름 끝 ${names[i]}는 무작위라 다시 뜨면 바뀝니다.`
              : `vector-db-7c9d8b6f5d-${names[i]}: 같은 PVC를 worker-${i + 1}에 붙이려 했지만 ReadWriteOnce 볼륨이 이미 worker-1에 붙어 있어 Multi-Attach error로 ContainerCreating에 머뭅니다. 붙는다 해도 세 프로세스가 한 디렉터리에 같은 파일로 써서 데이터가 깨집니다.`;
            return (
              <g key={i}>
                <Node x={BX[i]} y={BY} w={BW} h={BH} name={`worker-${i + 1}`} tipProps={tipProps} tip={`worker-${i + 1}`} />
                <Pod
                  x={BX[i] + 8}
                  y={BY + 24}
                  w={BW - 16}
                  label={`vector-db-…-${names[i]}`}
                  sub={okPod ? 'Running' : 'ContainerCreating'}
                  color={okPod ? ok : bad}
                  tipProps={tipProps}
                  tip={tip}
                />
                <line
                  x1={BX[i] + BW / 2}
                  y1={BY + 56}
                  x2={PVC.x + PVC.w / 2 + (i - 1) * 40}
                  y2={PVC.y}
                  stroke={okPod ? ok : bad}
                  strokeWidth={1.4}
                  strokeDasharray={okPod ? undefined : '4 3'}
                />
              </g>
            );
          })}
          <text x={BX[2] + BW / 2 - 10} y={PVC.y - 14} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: bad, fontWeight: 600}}>
            Multi-Attach error
          </text>
          <g {...tipProps('PVC 하나를 세 파드가 함께 가리킵니다. Deployment의 template은 하나라 파드마다 다른 PVC를 줄 방법이 없습니다. ReadWriteOnce 볼륨은 한 번에 노드 하나에만 붙습니다.')}>
            <rect x={PVC.x} y={PVC.y} width={PVC.w} height={PVC.h} rx={6} fill={tint('var(--vb)', 16)} stroke="var(--vb)" strokeWidth={1.2} pointerEvents="all" />
            <text x={PVC.x + PVC.w / 2} y={PVC.y + 17} textAnchor="middle" className={s.t} style={{fontSize: 11.5, fontWeight: 600}}>
              PVC vector-db-data
            </text>
            <text x={PVC.x + PVC.w / 2} y={PVC.y + 32} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              ReadWriteOnce · 하나뿐
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
