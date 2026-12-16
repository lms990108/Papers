import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// Argo CD 구성 요소와 sync 한 바퀴의 흐름을 보여 주는 정적 그림.
// git → repo-server(렌더링) → application-controller(비교·적용) → 쿠버네티스 API → namespace rag.
// 사람·CI는 api-server 로 들어오고, applicationset-controller 는 Application 을 찍어 낸다.
// 좌표: viewBox 460 x 380.

const W = 460;
const H = 380;
const SURF = 'var(--ifm-background-surface-color)';
const BASE = 'var(--ifm-font-color-base)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const LX = 24;
const RX = 246;
const BW = 190;
const MARK = 'argocd-sync-loop-arrow';

function Box({x, y, w = BW, h, label, sub, color, tip}) {
  const cx = x + w / 2;
  const ty = sub ? y + h / 2 - 3 : y + h / 2 + 5;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={tint(color, 16)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={cx} y={ty} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
        {label}
      </text>
      <TipMark x={cx} y={ty} text={label} size={12.5} bold dy={3} />
      {sub ? (
        <text x={cx} y={ty + 16} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, label, lx, ly, anchor = 'start', tip, color = BASE}) {
  return (
    <g {...tip}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} markerEnd={`url(#${MARK})`} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
      {label ? (
        <text x={lx} y={ly} textAnchor={anchor} className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
          {label}
        </text>
      ) : null}
    </g>
  );
}

export default function ArgocdSyncLoop() {
  const {tipProps, tipLayer} = useSvgTip();
  const lc = LX + BW / 2;
  const rc = RX + BW / 2;
  return (
    <Viz
      title="Argo CD가 git과 클러스터를 맞추는 한 바퀴"
      caption="repo-server가 git에서 매니페스트를 꺼내 렌더링하고(①), application-controller가 그 목표 상태(②)와 클러스터의 실제 상태(③)를 비교해 다른 것만 적용합니다(④). 사람과 CI는 api-server로 들어오고, applicationset-controller는 Application을 여러 개 찍어 냅니다. 상자에 마우스를 올리면 설명이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="git 저장소에서 repo-server로, repo-server에서 application-controller로, application-controller와 쿠버네티스 API 서버 사이를 오가는 화살표가 있고, API 서버가 namespace rag의 객체를 바꾼다. 오른쪽에는 사람과 CI가 api-server로 들어오고 applicationset-controller가 Application을 만든다."
        >
          <defs>
            <marker id={MARK} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={BASE} />
            </marker>
          </defs>

          {/* 바깥: git, 사람·CI */}
          <Box
            x={LX}
            y={10}
            h={42}
            label="git 저장소 rag-deploy"
            sub="매니페스트의 원본"
            color="var(--va)"
            tip={tipProps('git 저장소 rag-deploy: 클러스터가 어떤 모습이어야 하는지 적힌 매니페스트가 있는 곳입니다. 배포는 이 저장소에 commit하는 일이 됩니다.')}
          />
          <Box
            x={RX}
            y={10}
            h={42}
            label="사람 · CI"
            sub="웹 UI, argocd CLI, git webhook"
            color={MUTED}
            tip={tipProps('사람과 CI: 웹 UI나 argocd CLI로 상태를 보고 sync를 누릅니다. git 서버의 webhook도 여기로 들어와 "새 commit이 있다"고 알려 줍니다.')}
          />

          {/* Argo CD 테두리 */}
          <g {...tipProps('Argo CD: 클러스터 안 namespace argocd에 설치되는 컨트롤러 묶음입니다. 클러스터 밖에서 kubectl을 쥐고 있는 사람 대신 이 묶음이 클러스터에 변경을 적용합니다.')}>
            <rect x={8} y={74} width={W - 16} height={214} rx={10} fill="none" stroke={BASE} strokeWidth={1.2} strokeDasharray="6 4" pointerEvents="all" />
            <text x={18} y={90} className={s.ts} style={{fontWeight: 700}}>
              Argo CD · namespace argocd
            </text>
            <TipMark x={18} y={90} text="Argo CD · namespace argocd" size={11.5} bold anchor="start" dy={3} />
          </g>

          <Box
            x={LX}
            y={100}
            h={50}
            label="repo-server"
            sub="clone, helm·kustomize 렌더링"
            color="var(--vc)"
            tip={tipProps('repo-server: 저장소 주소, revision, 경로를 받아 git을 clone하고 Helm이나 Kustomize를 돌려 평범한 매니페스트로 만듭니다. 결과는 캐시해 두어 같은 commit을 다시 렌더링하지 않습니다.')}
          />
          <Box
            x={RX}
            y={100}
            h={50}
            label="api-server"
            sub="UI·CLI·webhook 창구, RBAC"
            color="var(--vc)"
            tip={tipProps('api-server: 웹 UI와 CLI가 붙는 gRPC/REST 서버입니다. 로그인과 권한(RBAC)을 확인하고, sync나 rollback 요청을 받고, git webhook을 받아 새로 비교하게 합니다.')}
          />
          <Box
            x={LX}
            y={212}
            h={56}
            label="application-controller"
            sub="목표와 실제를 비교, 다르면 적용"
            color="var(--vb)"
            tip={tipProps('application-controller: Argo CD의 핵심입니다. Application마다 목표 상태(git)와 실제 상태(클러스터)를 계속 비교해 Synced/OutOfSync와 Healthy/Degraded 같은 상태를 적고, sync할 때 차이를 적용하고 hook을 실행합니다.')}
          />
          <Box
            x={RX}
            y={212}
            h={56}
            label="applicationset-controller"
            sub="Application을 여러 개 찍어 냄"
            color="var(--vc)"
            tip={tipProps('applicationset-controller: ApplicationSet 한 장에서 환경이나 클러스터 목록만큼 Application을 만들어 냅니다. 만들어진 Application은 application-controller가 똑같이 처리합니다.')}
          />

          {/* 클러스터 */}
          <Box
            x={LX}
            y={318}
            h={50}
            label="쿠버네티스 API 서버"
            sub="모든 변경이 지나는 문"
            color={MUTED}
            tip={tipProps('쿠버네티스 API 서버: Argo CD도 결국 이 API로 객체를 읽고 씁니다. kubectl apply와 같은 길입니다.')}
          />
          <Box
            x={RX}
            y={318}
            h={50}
            label="namespace rag"
            sub="ingest-api, agent-api, dump-storage"
            color="var(--va)"
            tip={tipProps('namespace rag: 우리 예제의 Deployment, Service, ConfigMap, PVC가 있는 곳입니다. Argo CD가 맞춰 주는 대상입니다.')}
          />

          {/* 화살표 */}
          <Arrow
            x1={lc}
            y1={52}
            x2={lc}
            y2={98}
            label="① clone·렌더링"
            lx={lc + 8}
            ly={67}
            tip={tipProps('① repo-server가 git에서 targetRevision(예: main)의 commit을 가져옵니다. 기본으로 120초마다, 그리고 최대 60초의 jitter를 더해 3분 안에 한 번씩 새 commit을 확인합니다. webhook을 걸면 바로 확인합니다.')}
          />
          <Arrow
            x1={lc}
            y1={150}
            x2={lc}
            y2={210}
            label="② 목표 매니페스트"
            lx={lc + 8}
            ly={184}
            tip={tipProps('② 렌더링된 매니페스트가 목표 상태입니다. application-controller는 이것을 받아 실제 상태와 비교합니다.')}
          />
          <Arrow
            x1={lc + 34}
            y1={316}
            x2={lc + 34}
            y2={270}
            label="③ 실제 상태 watch"
            lx={lc + 40}
            ly={300}
            color="var(--va)"
            tip={tipProps('③ controller는 클러스터 객체를 watch해 캐시에 들고 있습니다. 누가 kubectl edit로 값을 바꾸면 몇 초 안에 OutOfSync로 바뀝니다.')}
          />
          <Arrow
            x1={lc - 34}
            y1={270}
            x2={lc - 34}
            y2={316}
            label="④ 차이 apply"
            lx={lc - 40}
            ly={300}
            anchor="end"
            color="var(--vb)"
            tip={tipProps('④ sync: 다른 객체만 apply합니다. prune을 켰으면 git에서 사라진 객체를 지우고, sync wave와 hook 순서도 이때 지킵니다.')}
          />
          <Arrow
            x1={LX + BW}
            y1={343}
            x2={RX - 2}
            y2={343}
            tip={tipProps('API 서버를 거쳐 namespace rag의 객체가 바뀝니다. 그 뒤 Deployment 컨트롤러가 롤링 업데이트를 하는 것은 손으로 apply했을 때와 같습니다.')}
          />
          <Arrow
            x1={rc}
            y1={52}
            x2={rc}
            y2={98}
            label="로그인·sync 요청"
            lx={rc + 8}
            ly={67}
            color={MUTED}
            tip={tipProps('사람은 UI나 CLI로, git 서버는 webhook으로 api-server에 요청합니다. 클러스터 자격 증명을 사람이나 CI가 직접 쥘 필요가 없습니다.')}
          />
          <Arrow
            x1={RX}
            y1={240}
            x2={LX + BW + 2}
            y2={240}
            color="var(--vc)"
            tip={tipProps('applicationset-controller가 만든 Application도 application-controller가 같은 방식으로 처리합니다.')}
          />
          <Arrow
            x1={rc}
            y1={150}
            x2={LX + BW + 6}
            y2={222}
            color={MUTED}
            tip={tipProps('api-server는 sync 요청을 받으면 Application에 작업을 적어 두고, application-controller가 그것을 집어 실행합니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
