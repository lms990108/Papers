import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// GitOps 저장소에 Secret만 빠져 있을 때, 새 클러스터에 동기화하면 파드가 뜨지 못하는 상황을 보여 주는 정적 그림.
// 왼쪽 git 저장소의 파일 목록, 가운데 동기화 화살표, 오른쪽 새 클러스터의 오브젝트, 아래는 Secret을 그냥 커밋했을 때의 문제.
// 색: 있음은 초록(--vok), 빠짐·오류는 빨강(--vbad), git과 클러스터 틀은 파랑(--va).
// 좌표: viewBox 460 x 336. git 상자 x 12~172, 클러스터 상자 x 236~448, 아래 경고 상자 y 270~324.

const W = 460;
const H = 336;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const ACC = 'var(--va)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const GIT = {x: 12, y: 40, w: 160, h: 212};
const CL = {x: 236, y: 40, w: 212, h: 212};
const ROW_H = 36;
const ROW_GAP = 8;

const FILES = [
  {name: 'deployment.yaml', ok: true, state: '있음', tip: 'Deployment ingest-api 매니페스트입니다. git에 있으므로 어느 클러스터에 동기화해도 똑같이 만들어집니다.'},
  {name: 'service.yaml', ok: true, state: '있음', tip: 'Service ingest-api 매니페스트입니다. git에 있습니다.'},
  {name: 'configmap.yaml', ok: true, state: '있음', tip: 'ConfigMap ingest-api-config 매니페스트입니다. 감출 값이 없으니 git에 그대로 둡니다.'},
  {name: 'secret.yaml', ok: false, state: '빠짐', tip: 'Secret ingest-api-auth는 비밀번호가 들어 있어 git에 넣지 않았습니다. 운영 클러스터에서는 누군가 예전에 kubectl create secret으로 손으로 만들어 두었습니다.'},
];

const OBJS = [
  {name: 'Deployment ingest-api', ok: true, state: '생김', tip: 'git의 deployment.yaml로 만들어졌습니다.'},
  {name: 'Service · ConfigMap', ok: true, state: '생김', tip: 'git의 service.yaml, configmap.yaml로 만들어졌습니다.'},
  {name: 'Secret ingest-api-auth', ok: false, state: '없음', tip: 'git에 없으니 새 클러스터에는 만들어지지 않습니다. 누군가 기억해서 손으로 만들기 전까지 비어 있습니다.'},
  {name: 'Pod ingest-api', sub: 'CreateContainerConfigError', ok: false, state: '못 뜸', tip: 'envFrom.secretRef가 가리키는 Secret이 없으면 kubelet이 컨테이너를 시작하지 않습니다. 파드는 이 상태에 머뭅니다.'},
];

function Row({x, y, w, label, sub, state, ok, tip, tipProps}) {
  const c = ok ? OK : BAD;
  return (
    <g {...tipProps(tip)}>
      <rect
        x={x}
        y={y}
        width={w}
        height={ROW_H}
        rx={6}
        fill={tint(c, 9)}
        stroke={c}
        strokeWidth={1.3}
        strokeDasharray={ok ? undefined : '5 3'}
        pointerEvents="all"
      />
      <text x={x + 10} y={sub ? y + 15 : y + ROW_H / 2 + 4} className={s.ts} style={{fontSize: 11.5}}>
        {label}
      </text>
      {sub ? (
        <text x={x + 10} y={y + 29} className={s.ts} style={{fontSize: 10.5, fill: c, fontWeight: 700}}>
          {sub}
        </text>
      ) : null}
      <text x={x + w - 10} y={y + ROW_H / 2 + 4} textAnchor="end" className={s.t} style={{fill: c, fontWeight: 700}}>
        {state}
      </text>
    </g>
  );
}

export default function SecretsManagementGitGap() {
  const {tipProps, tipLayer} = useSvgTip();
  const rowY = (i) => GIT.y + 30 + i * (ROW_H + ROW_GAP);
  return (
    <Viz
      title="git에 Secret만 빠진 저장소를 새 클러스터에 동기화하면"
      caption="Deployment, Service, ConfigMap은 git에서 그대로 만들어지지만 git에 없는 Secret은 새 클러스터에 생기지 않습니다. 파드는 Secret을 기다리며 뜨지 못합니다. 아래처럼 Secret을 그대로 커밋하면 이번에는 비밀번호가 저장소에 남습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 git 저장소에는 deployment.yaml, service.yaml, configmap.yaml이 있고 secret.yaml은 없다. 가운데 Argo CD 동기화 화살표를 지나 오른쪽 새 클러스터에는 Deployment, Service, ConfigMap은 만들어졌지만 Secret ingest-api-auth가 없고 파드가 CreateContainerConfigError 상태다. 아래 상자는 Secret을 그대로 커밋하면 base64 값이 저장소 기록에 영구히 남는다는 경고다."
        >
          <defs>
            <marker id="smgArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <text x={GIT.x + GIT.w / 2} y={24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            git 저장소 deploy/rag/
          </text>
          <text x={CL.x + CL.w / 2} y={24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            새 클러스터의 rag
          </text>

          <rect x={GIT.x} y={GIT.y} width={GIT.w} height={GIT.h} rx={9} fill={tint(ACC, 5)} stroke={ACC} strokeWidth={1.4} />
          <rect x={CL.x} y={CL.y} width={CL.w} height={CL.h} rx={9} fill={tint(ACC, 5)} stroke={ACC} strokeWidth={1.4} />
          <text x={GIT.x + 10} y={GIT.y + 19} className={s.ts} style={{fontSize: 10.5}}>
            커밋된 매니페스트
          </text>
          <text x={CL.x + 10} y={CL.y + 19} className={s.ts} style={{fontSize: 10.5}}>
            동기화 뒤 실제로 생긴 것
          </text>

          {FILES.map((f, i) => (
            <Row key={f.name} x={GIT.x + 8} y={rowY(i)} w={GIT.w - 16} label={f.name} state={f.state} ok={f.ok} tip={f.tip} tipProps={tipProps} />
          ))}
          {OBJS.map((o, i) => (
            <Row key={o.name} x={CL.x + 8} y={rowY(i)} w={CL.w - 16} label={o.name} sub={o.sub} state={o.state} ok={o.ok} tip={o.tip} tipProps={tipProps} />
          ))}

          <g {...tipProps('Argo CD 같은 GitOps 도구는 git에 있는 것만 클러스터에 만듭니다. git에 없는 것은 알지 못합니다.')}>
            <line x1={GIT.x + GIT.w + 4} y1={GIT.y + GIT.h / 2} x2={CL.x - 4} y2={GIT.y + GIT.h / 2} stroke={MUTED} strokeWidth={1.6} markerEnd="url(#smgArrow)" />
            <line x1={GIT.x + GIT.w + 4} y1={GIT.y + GIT.h / 2} x2={CL.x - 4} y2={GIT.y + GIT.h / 2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={(GIT.x + GIT.w + CL.x) / 2} y={GIT.y + GIT.h / 2 - 10} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              Argo CD
            </text>
            <text x={(GIT.x + GIT.w + CL.x) / 2} y={GIT.y + GIT.h / 2 + 18} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              동기화
            </text>
          </g>

          <g {...tipProps('Secret 매니페스트의 data 값은 base64로 옮겨 적은 것일 뿐이라 echo 값 | base64 -d 한 줄이면 평문이 나옵니다. git은 파일을 지워도 옛 커밋에 내용이 남으므로, 한 번 커밋한 비밀번호는 저장소 사본마다 남습니다.')}>
            <rect x={12} y={270} width={436} height={54} rx={8} fill={tint(BAD, 8)} stroke={BAD} strokeWidth={1.4} pointerEvents="all" />
            <text x={W / 2} y={292} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              그렇다고 secret.yaml을 그대로 커밋하면
            </text>
            <TipMark x={W / 2} y={292} text="그렇다고 secret.yaml을 그대로 커밋하면" bold dy={3} />
            <text x={W / 2} y={312} textAnchor="middle" className={s.ts}>
              data 값은 base64라 바로 풀리고, git 기록에 영원히 남음
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
