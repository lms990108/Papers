import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 서버에서 사람마다 kubectl 로 손대다 보니 git 저장소에 적힌 내용과 클러스터에 실제로 떠 있는 것이 어긋난(drift) 모습.
// 왼쪽 열은 git(rag-deploy 저장소 main), 오른쪽 열은 클러스터(namespace rag)의 실제 상태.
// 같은 줄은 회색 실선, 어긋난 줄은 빨간 점선과 "누가 어떻게 바꿨는지" 꼬리표.
// 좌표: viewBox 460 x 340.

const W = 460;
const H = 340;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const L_X = 14;
const R_X = 286;
const COL_W = 160;
const ROW_H = 40;
const ROW_Y0 = 64;
const ROW_STEP = 56;

const ROWS = [
  {
    item: 'ingest-api image tag',
    git: '20261216.092613',
    live: '20261217.101500',
    same: false,
    who: 'A가 자기 PC 브랜치에서 apply',
    tip: 'A가 아직 merge하지 않은 브랜치의 매니페스트를 서버에서 apply했습니다. git의 main에는 옛 tag가 적혀 있어서, 다음 사람이 main을 apply하면 A의 배포가 소리 없이 되돌아갑니다.',
  },
  {
    item: 'ingest-api replicas',
    git: '1',
    live: '4',
    same: false,
    who: 'B가 kubectl scale',
    tip: '요청이 몰린 날 B가 kubectl scale --replicas=4를 했습니다. 파일에는 1이 그대로라 누군가 apply하는 순간 파드가 1개로 줄어듭니다.',
  },
  {
    item: 'ConfigMap API_TIMEOUT',
    git: '1200',
    live: '1800',
    same: false,
    who: 'C가 kubectl edit',
    tip: 'C가 kubectl edit로 클러스터의 ConfigMap만 고쳤습니다. 왜 1800인지는 C의 기억에만 남아 있고 git 기록에는 없습니다.',
  },
  {
    item: 'Service ingest-api',
    git: '있음',
    live: '있음',
    same: true,
    who: '',
    tip: 'git과 클러스터가 같은 줄입니다. 손댄 사람이 없으면 이렇게 맞아 있습니다.',
  },
  {
    item: 'Service ingest-api-debug',
    git: '없음 (파일 삭제)',
    live: '남아 있음',
    same: false,
    who: '파일만 지우고 클러스터에선 그대로',
    tip: '디버깅용으로 만든 Service 파일을 저장소에서 지웠지만 kubectl apply는 파일에 없는 객체를 지우지 않습니다. 클러스터에는 아무도 기억하지 못하는 Service가 남습니다.',
  },
];

function Cell({x, y, label, sub, color, tip, dash}) {
  return (
    <g {...tip}>
      <rect
        x={x}
        y={y}
        width={COL_W}
        height={ROW_H}
        rx={7}
        fill={tint(color, 12)}
        stroke={color}
        strokeWidth={1.4}
        strokeDasharray={dash}
        pointerEvents="all"
      />
      <text x={x + COL_W / 2} y={y + 17} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
        {sub}
      </text>
      <text x={x + COL_W / 2} y={y + 32} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
        {label}
      </text>
      <TipMark x={x + COL_W / 2} y={y + 32} text={label} size={12.5} bold dy={3} />
    </g>
  );
}

export default function ArgocdDriftProblem() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="git에 적힌 것과 클러스터에 떠 있는 것이 어긋난 모습"
      caption="서버에서 사람마다 kubectl로 손대면 git 저장소(왼쪽)와 클러스터의 실제 상태(오른쪽)가 조금씩 벌어집니다. 다섯 줄 중 네 줄이 어긋나 있고, 어느 쪽이 맞는지는 git만 봐서는 알 수 없습니다. 빨간 점선이 어긋난 줄이고, 그 위 꼬리표가 어긋난 이유입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽은 git 저장소 rag-deploy의 main 브랜치, 오른쪽은 클러스터 namespace rag의 실제 상태다. image tag, replicas, ConfigMap 값, 디버깅용 Service 네 줄이 서로 다르고 ingest-api Service 한 줄만 같다."
        >
          <g {...tipProps('git 저장소 rag-deploy의 main 브랜치입니다. 팀이 합의한 매니페스트가 여기 있다고 다들 믿고 있습니다.')}>
            <rect x={L_X} y={10} width={COL_W} height={34} rx={8} fill={tint('var(--va)', 18)} stroke="var(--va)" strokeWidth={1.5} pointerEvents="all" />
            <text x={L_X + COL_W / 2} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              git · rag-deploy main
            </text>
            <TipMark x={L_X + COL_W / 2} y={32} text="git · rag-deploy main" bold dy={3} />
          </g>
          <g {...tipProps('클러스터 namespace rag에 지금 실제로 떠 있는 객체입니다. kubectl get으로 보이는 것이 이쪽입니다.')}>
            <rect x={R_X} y={10} width={COL_W} height={34} rx={8} fill={tint('var(--vb)', 18)} stroke="var(--vb)" strokeWidth={1.5} pointerEvents="all" />
            <text x={R_X + COL_W / 2} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              클러스터 · namespace rag
            </text>
            <TipMark x={R_X + COL_W / 2} y={32} text="클러스터 · namespace rag" bold dy={3} />
          </g>

          {ROWS.map((r, i) => {
            const y = ROW_Y0 + i * ROW_STEP;
            const cy = y + ROW_H / 2;
            const lineColor = r.same ? MUTED : 'var(--vbad)';
            const tip = tipProps(r.tip);
            return (
              <g key={r.item}>
                <g {...tip}>
                  <line x1={L_X + COL_W} y1={cy} x2={R_X} y2={cy} stroke={lineColor} strokeWidth={1.6} strokeDasharray={r.same ? undefined : '5 4'} />
                  <line x1={L_X + COL_W} y1={cy} x2={R_X} y2={cy} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                  <text x={W / 2} y={cy + 4} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: lineColor, fontSize: 13}}>
                    {r.same ? '=' : '≠'}
                  </text>
                </g>
                {r.who ? (
                  <g {...tip}>
                    <rect x={L_X + COL_W + 4} y={y - 16} width={R_X - L_X - COL_W - 8} height={14} fill="none" pointerEvents="all" />
                    <text x={W / 2} y={y - 5} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: 'var(--vbad)'}}>
                      {r.who}
                    </text>
                  </g>
                ) : null}
                <Cell x={L_X} y={y} label={r.git} sub={r.item} color="var(--va)" tip={tip} />
                <Cell x={R_X} y={y} label={r.live} sub={r.item} color={r.same ? 'var(--va)' : 'var(--vbad)'} tip={tip} dash={r.same ? undefined : '5 3'} />
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
