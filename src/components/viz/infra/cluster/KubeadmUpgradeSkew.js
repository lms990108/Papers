import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 업그레이드 경로(마이너 한 단계씩)와 버전 차이 정책을 함께 보여 주는 정적 그림.
//   위: 1.35 -> 1.36 -> 1.37은 되고, 1.35 -> 1.37 건너뛰기는 안 됨
//   아래: kube-apiserver가 1.37일 때 구성 요소별 허용 버전 표 (2026년 12월 기준 version skew policy)
// 색: 허용 초록(--vok), 기준 파랑(--va), 불가 빨강(--vbad), 범위 밖 회색.
// 좌표: viewBox 460 x 300. 위 경로 y 8~100, 아래 표 y 118~292.

const W = 460;
const H = 300;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--va)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const PATH_Y = 74;
const PATH_X = [90, 230, 370];
const PATH_V = ['1.35', '1.36', '1.37'];

const COLS = ['1.34', '1.35', '1.36', '1.37', '1.38'];
const COL_X0 = 200;
const COL_W = 50;
const colMid = (i) => COL_X0 + i * COL_W + COL_W / 2;
const ROW_Y0 = 156;
const ROW_H = 28;
const ROW_GAP = 34;

const ROWS = [
  {label: '다른 API 서버 (HA)', ok: ['1.36', '1.37'], tip: '컨트롤 플레인이 여러 대면 API 서버끼리는 가장 새것과 가장 옛것이 한 단계 이내여야 합니다. 그래서 컨트롤 플레인은 한 대씩 차례로 올리되, 다음 업그레이드 전에 모두 맞춰 둡니다.'},
  {label: '컨트롤러 매니저·스케줄러', ok: ['1.36', '1.37'], tip: 'API 서버보다 새것이면 안 되고 한 단계까지 뒤처질 수 있습니다. kubeadm upgrade apply가 API 서버와 함께 올리므로 보통 신경 쓸 일이 없습니다.'},
  {label: 'kubelet·kube-proxy', ok: ['1.34', '1.35', '1.36', '1.37'], tip: 'API 서버보다 새것이면 안 되고 세 단계까지 뒤처질 수 있습니다. 그래서 워커는 컨트롤 플레인을 올린 뒤 노드를 하나씩 비우며 천천히 올려도 됩니다. 1.38로 가기 전에는 1.34 kubelet을 먼저 올려야 합니다.'},
  {label: 'kubectl', ok: ['1.36', '1.37', '1.38'], tip: 'kubectl은 API 서버보다 한 단계 새것이거나 한 단계 옛것까지 지원됩니다. 노트북의 kubectl이 1.35라면 API 서버 1.37과는 지원 범위 밖입니다.'},
];

export default function KubeadmUpgradeSkew() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="업그레이드는 한 단계씩, 구성 요소마다 허용되는 버전 차이가 다르다"
      caption="위는 마이너 버전 업그레이드 경로, 아래는 kube-apiserver가 1.37일 때 각 구성 요소에 허용되는 버전입니다(2026년 12월 기준 버전 차이 정책). 초록 칸이 지원되는 조합이고, 표의 행에 마우스를 올리면 규칙이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="업그레이드 경로: 1.35에서 1.36, 1.36에서 1.37로 한 단계씩 올린다. 1.35에서 1.37로 건너뛰는 것은 지원되지 않는다. API 서버가 1.37일 때 다른 API 서버와 컨트롤러 매니저, 스케줄러는 1.36과 1.37, kubelet과 kube-proxy는 1.34부터 1.37까지, kubectl은 1.36부터 1.38까지 허용된다."
        >
          <defs>
            <marker id="kusArrowOk" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={OK} />
            </marker>
            <marker id="kusArrowBad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={BAD} />
            </marker>
          </defs>

          {/* 건너뛰기: 위로 도는 빨간 점선 */}
          <g {...tipProps('마이너 버전을 건너뛰는 업그레이드는 컨트롤 플레인이 한 대뿐이어도 지원되지 않습니다. kubeadm upgrade plan도 다음 마이너까지만 보여 줍니다. 1.35에서 1.37로 가려면 upgrade apply를 두 번 합니다.')}>
            <path d={`M${PATH_X[0] + 8} ${PATH_Y - 22} Q${PATH_X[1]} ${PATH_Y - 78} ${PATH_X[2] - 8} ${PATH_Y - 22}`} fill="none" stroke={BAD} strokeWidth={1.6} strokeDasharray="5 3" markerEnd="url(#kusArrowBad)" />
            <path d={`M${PATH_X[0] + 8} ${PATH_Y - 22} Q${PATH_X[1]} ${PATH_Y - 78} ${PATH_X[2] - 8} ${PATH_Y - 22}`} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <rect x={PATH_X[1] - 60} y={10} width={120} height={22} rx={5} fill={SURF} stroke="none" pointerEvents="all" />
            <text x={PATH_X[1]} y={26} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 700}}>
              건너뛰기 불가
            </text>
          </g>

          {/* 한 단계씩 */}
          {[0, 1].map((i) => (
            <g key={i} {...tipProps(i === 0 ? '첫 번째 업그레이드: 저장소 주소를 v1.36으로 바꾸고 kubeadm upgrade apply v1.36.x, 이어서 노드마다 kubelet을 올립니다.' : '두 번째 업그레이드: 저장소 주소를 v1.37로 바꾸고 같은 순서를 되풀이합니다.')}>
              <line x1={PATH_X[i] + 24} y1={PATH_Y} x2={PATH_X[i + 1] - 26} y2={PATH_Y} stroke={OK} strokeWidth={2} markerEnd="url(#kusArrowOk)" />
              <line x1={PATH_X[i] + 24} y1={PATH_Y} x2={PATH_X[i + 1] - 26} y2={PATH_Y} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
              <text x={(PATH_X[i] + PATH_X[i + 1]) / 2} y={PATH_Y - 8} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                upgrade apply
              </text>
            </g>
          ))}
          {PATH_V.map((v, i) => (
            <g key={v}>
              <circle cx={PATH_X[i]} cy={PATH_Y} r={22} fill={i === 2 ? tint(BASE, 18) : tint(MUTED, 6)} stroke={i === 2 ? BASE : MUTED} strokeWidth={i === 2 ? 2 : 1.3} />
              <text x={PATH_X[i]} y={PATH_Y + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 13}}>
                {v}
              </text>
            </g>
          ))}

          {/* 표 */}
          <text x={16} y={128} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            kube-apiserver가 1.37일 때 허용되는 버전
          </text>
          {COLS.map((c, i) => (
            <text key={c} x={colMid(i)} y={146} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: c === '1.37' ? BASE : undefined}}>
              {c}
            </text>
          ))}
          {ROWS.map((r, ri) => {
            const y = ROW_Y0 + ri * ROW_GAP;
            return (
              <g key={r.label} {...tipProps(r.tip)}>
                <rect x={12} y={y - 3} width={W - 24} height={ROW_H + 6} rx={6} fill="none" stroke="none" pointerEvents="all" />
                <text x={16} y={y + 18} className={s.t} style={{fontSize: 12}}>
                  {r.label}
                </text>
                <TipMark x={16} y={y + 18} text={r.label} size={12} anchor="start" />
                {COLS.map((c, ci) => {
                  const ok = r.ok.includes(c);
                  return (
                    <rect
                      key={c}
                      x={COL_X0 + ci * COL_W + 4}
                      y={y}
                      width={COL_W - 8}
                      height={ROW_H}
                      rx={5}
                      fill={ok ? tint(OK, c === '1.37' ? 34 : 18) : tint(MUTED, 4)}
                      stroke={ok ? OK : MUTED}
                      strokeWidth={ok ? 1.4 : 0.8}
                      strokeDasharray={ok ? undefined : '2 3'}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
