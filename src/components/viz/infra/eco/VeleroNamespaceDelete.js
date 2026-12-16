import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// kubectl delete namespace rag 한 줄이 namespace 안 오브젝트와 PVC, PV, 실제 디스크까지 지우는 연쇄를 보여 주는 정적 그림.
// 아래 띠는 git으로 되살릴 수 있는 것과 없는 것을 나눈다.
// 색: 삭제는 빨강(--vbad), git으로 되살림 초록(--vok), 명령 상자 주황(--vb).
// 좌표: viewBox 460 x 366. 명령 y 8~38, namespace 상자 y 54~246 (왼쪽 오브젝트 x 22~192, 오른쪽 볼륨 연쇄 x 204~438), 아래 띠 y 262~354.

const W = 460;
const H = 366;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const ORG = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NS = {x: 12, y: 54, w: 436, h: 192};
const OBJ = [
  'Deployment ingest-api, agent-api',
  'StatefulSet vector-db',
  'Service ×2 · CronJob reindex',
  'ConfigMap ingest-api-config',
  'Secret ingest-api-auth',
];
const CHAIN_X = [204, 286, 362];
const CHAIN_W = [74, 68, 76];
const VOLS = [
  {y: 112, pvc: 'dump-storage', disk: 'NFS 50Gi', tip: '공유 PVC dump-storage가 지워지면 묶여 있던 PV가 reclaim policy를 따릅니다. 자동으로 만든 PV의 기본값은 Delete라 PV와 NFS 디렉터리의 덤프 파일 50Gi가 함께 지워집니다.'},
  {y: 180, pvc: 'data-vector-db-0', disk: '디스크 100Gi', tip: 'vector-db의 PVC도 같은 길을 갑니다. 블록 디스크가 지워지면서 벡터 인덱스 100Gi가 사라집니다. 덤프에서 다시 만들 수는 있지만 몇 시간이 걸립니다.'},
];

export default function VeleroNamespaceDelete() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="kubectl delete namespace rag 한 줄이 지우는 것"
      caption="namespace를 지우면 안의 오브젝트가 모두 지워지고, PVC가 지워지면서 기본 reclaim policy가 Delete인 PV와 실제 디스크까지 지워집니다. git은 매니페스트만 되살립니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="맨 위에 kubectl delete namespace rag 명령이 있다. 그 아래 rag namespace 상자 안 왼쪽에 Deployment, StatefulSet, Service, CronJob, ConfigMap, Secret이 모두 삭제로 표시되어 있다. 오른쪽에는 PVC dump-storage에서 PV, NFS 50Gi로, PVC data-vector-db-0에서 PV, 디스크 100Gi로 이어지는 삭제 연쇄가 있다. 아래 띠는 git으로 되살릴 수 있는 매니페스트와, 되살릴 수 없는 볼륨 데이터 150Gi, 손으로 만든 Secret 값, kubectl edit 변경을 나눈다."
        >
          <defs>
            <marker id="vndArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={BAD} />
            </marker>
          </defs>

          <g {...tipProps('운영 클러스터를 개발 클러스터로 착각한 채 실행한 명령입니다. 확인 질문 없이 바로 실행됩니다.')}>
            <rect x={110} y={8} width={240} height={30} rx={7} fill={tint(ORG, 12)} stroke={ORG} strokeWidth={1.5} pointerEvents="all" />
            <text x={230} y={28} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontFamily: 'var(--ifm-font-family-monospace)', fontSize: 12}}>
              kubectl delete namespace rag
            </text>
          </g>
          <line x1={230} y1={39} x2={230} y2={NS.y - 2} stroke={BAD} strokeWidth={1.6} markerEnd="url(#vndArrow)" />

          <rect x={NS.x} y={NS.y} width={NS.w} height={NS.h} rx={10} fill={tint(BAD, 4)} stroke={BAD} strokeWidth={1.4} strokeDasharray="6 3" />
          <text x={NS.x + 10} y={NS.y + 18} className={s.ts} style={{fontWeight: 700}}>
            namespace rag
          </text>

          <g {...tipProps('namespace를 지우면 그 안의 namespace 범위 오브젝트가 모두 지워집니다. Deployment가 지워지면 ReplicaSet과 파드도 함께 지워집니다.')}>
            <rect x={22} y={NS.y + 28} width={170} height={154} rx={7} fill={SURF} stroke={BAD} strokeWidth={1.1} pointerEvents="all" />
            <text x={30} y={NS.y + 46} className={s.ts} style={{fontWeight: 700, fill: BAD}}>
              오브젝트 전부 삭제
            </text>
            <TipMark x={30} y={NS.y + 46} text="오브젝트 전부 삭제" bold anchor="start" dy={3} />
            {OBJ.map((o, i) => (
              <text key={o} x={30} y={NS.y + 74 + i * 23} className={s.ts} style={{fontSize: 10.6, textDecoration: 'line-through'}}>
                {o}
              </text>
            ))}
          </g>

          <text x={CHAIN_X[0]} y={NS.y + 46} className={s.ts} style={{fontWeight: 700, fill: BAD}}>
            볼륨의 연쇄 삭제
          </text>
          {VOLS.map((v) => {
            const labels = [
              ['PVC', v.pvc],
              ['PV', 'Delete 정책'],
              ['실제 저장소', v.disk],
            ];
            return (
              <g key={v.pvc} {...tipProps(v.tip)}>
                {labels.map((l, i) => (
                  <g key={i}>
                    <rect x={CHAIN_X[i]} y={v.y} width={CHAIN_W[i]} height={50} rx={6} fill={tint(BAD, i === 2 ? 14 : 8)} stroke={BAD} strokeWidth={1.2} pointerEvents="all" />
                    <text x={CHAIN_X[i] + CHAIN_W[i] / 2} y={v.y + 20} textAnchor="middle" className={s.t} style={{fontSize: 11.5, fontWeight: 700}}>
                      {l[0]}
                    </text>
                    <text x={CHAIN_X[i] + CHAIN_W[i] / 2} y={v.y + 37} textAnchor="middle" className={s.ts} style={{fontSize: i === 0 ? 9.2 : 10}}>
                      {l[1]}
                    </text>
                    {i < 2 ? (
                      <line x1={CHAIN_X[i] + CHAIN_W[i] + 1} y1={v.y + 25} x2={CHAIN_X[i + 1] - 2} y2={v.y + 25} stroke={BAD} strokeWidth={1.4} markerEnd="url(#vndArrow)" />
                    ) : null}
                  </g>
                ))}
              </g>
            );
          })}

          <g {...tipProps('Argo CD 같은 GitOps를 쓰면 매니페스트는 git에서 다시 적용할 수 있습니다. Deployment, Service, ConfigMap, PVC 정의가 돌아옵니다. 새로 만든 PVC는 빈 볼륨입니다.')}>
            <rect x={12} y={262} width={170} height={92} rx={8} fill={tint(OK, 9)} stroke={OK} strokeWidth={1.4} pointerEvents="all" />
            <text x={97} y={284} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: OK}}>
              git으로 되살림
            </text>
            <TipMark x={97} y={284} text="git으로 되살림" bold dy={3} />
            <text x={97} y={308} textAnchor="middle" className={s.ts} style={{fontSize: 10.8}}>
              매니페스트
            </text>
            <text x={97} y={326} textAnchor="middle" className={s.ts} style={{fontSize: 10.8}}>
              (PVC는 빈 볼륨으로)
            </text>
          </g>
          <g {...tipProps('이 셋은 git에 없습니다. 볼륨 데이터는 스토리지에서 지워졌고, 손으로 만든 Secret 값과 kubectl edit으로 바꾼 값은 처음부터 git에 없었습니다. 이것을 되살리려면 클러스터 밖에 백업이 있어야 합니다.')}>
            <rect x={196} y={262} width={252} height={92} rx={8} fill={tint(BAD, 9)} stroke={BAD} strokeWidth={1.4} pointerEvents="all" />
            <text x={322} y={284} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: BAD}}>
              git으로 되살릴 수 없음
            </text>
            <TipMark x={322} y={284} text="git으로 되살릴 수 없음" bold dy={3} />
            <text x={210} y={308} className={s.ts} style={{fontSize: 10.8}}>
              · 볼륨 데이터 150Gi (덤프, 벡터 인덱스)
            </text>
            <text x={210} y={326} className={s.ts} style={{fontSize: 10.8}}>
              · 손으로 만든 Secret 값
            </text>
            <text x={210} y={344} className={s.ts} style={{fontSize: 10.8}}>
              · kubectl edit으로 바꾼 값
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
