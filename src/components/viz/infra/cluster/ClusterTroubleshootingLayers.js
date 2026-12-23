import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 클러스터가 층으로 쌓여 있고, 층마다 들여다보는 도구가 다르다는 것을 보여 주는 정적 그림.
// 문제 장면: API 서버가 manifest 오타로 뜨지 않아 kubectl이 connection refused. 그 아래층은 crictl, systemctl/journalctl로 본다.
// 색: API 서버(kubectl이 접근하는 곳) 파랑, 컨테이너로 도는 것(crictl로 봄) 주황, systemd 서비스(systemctl로 봄) 보라.
// 좌표: viewBox 460 x 430.

const W = 460;
const H = 430;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const API = 'var(--va)';
const CTR = 'var(--vb)';
const SVC = 'var(--vc)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Layer({x, y, w, h = 32, label, sub, color, tip, broken}) {
  const cx = x + w / 2;
  const ty = sub ? y + 14 : y + h / 2 + 4;
  return (
    <g {...tip}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={6}
        fill={tint(color, broken ? 6 : 14)}
        stroke={broken ? BAD : color}
        strokeWidth={broken ? 2 : 1.4}
        strokeDasharray={broken ? '5 3' : undefined}
        pointerEvents="all"
      />
      <text x={cx} y={ty} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 11.5}}>
        {label}
      </text>
      <TipMark x={cx} y={ty} text={label} size={11.5} bold dy={3} />
      {sub ? (
        <text x={cx} y={y + 27} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Tool({x, y, w, label, sub, color, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={46} rx={7} fill={SURF} stroke={color} strokeWidth={2} pointerEvents="all" />
      <text x={x + w / 2} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 11.5, fill: color}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + 19} text={label} size={11.5} bold dy={3} />
      <text x={x + w / 2} y={y + 36} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
        {sub}
      </text>
    </g>
  );
}

export default function ClusterTroubleshootingLayers() {
  const {tipProps, tipLayer} = useSvgTip();

  const CP = {x: 10, y: 74, w: 214, h: 246};
  const WK = {x: 236, y: 74, w: 214, h: 246};
  const lx = (n) => n.x + 10;
  const lw = 194;

  return (
    <Viz
      title="API 서버가 죽으면 kubectl로는 아래층이 보이지 않는다"
      caption="kubectl은 언제나 API 서버를 거칩니다. API 서버가 뜨지 않으면 그 아래층으로 내려가서, 컨테이너로 도는 것(주황)은 crictl로, 노드의 systemd 서비스(보라)는 systemctl과 journalctl로 봅니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="kubectl이 API 서버 6443 포트에 연결하려다 connection refused를 받는다. 컨트롤 플레인 노드에는 위에서부터 kube-apiserver, etcd와 scheduler와 controller-manager가 static pod로 돌고, 그 아래 kubelet과 containerd가 systemd 서비스로 돈다. 워커 노드에는 ingest-api와 agent-api 파드, kube-proxy와 CNI와 CoreDNS 파드가 돌고, 그 아래 kubelet과 containerd가 있다. 아래에 도구 세 개가 있다. kubectl은 API 서버가 살아 있어야 하고, crictl은 containerd에 직접 묻고, systemctl과 journalctl은 systemd 서비스를 본다."
        >
          <defs>
            <marker id="ctlArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* kubectl */}
          <g {...tipProps('내 터미널의 kubectl: get, describe, logs, exec 모두 API 서버(6443 포트)에 묻는 명령입니다. API 서버가 없으면 전부 멈춥니다.')}>
            <rect x={40} y={8} width={130} height={34} rx={7} fill={tint(API, 14)} stroke={API} strokeWidth={1.5} pointerEvents="all" />
            <text x={105} y={30} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>kubectl</text>
            <TipMark x={105} y={30} text="kubectl" size={12} bold dy={3} />
          </g>
          <line x1={105} y1={42} x2={105} y2={CP.y + 38} stroke={MUTED} strokeWidth={1.6} markerEnd="url(#ctlArrow)" />
          <g {...tipProps('connection refused: kubectl이 API 서버 주소의 6443 포트에 TCP 연결을 시도했지만 받는 프로세스가 없습니다. API 서버가 죽었거나 아직 뜨는 중입니다.')}>
            <text x={113} y={62} className={s.ts} style={{fontSize: 10.5, fill: BAD, fontWeight: 700}}>✕ 6443 connection refused</text>
            <rect x={110} y={50} width={150} height={16} fill="transparent" pointerEvents="all" />
          </g>

          {/* 컨트롤 플레인 노드 */}
          <g {...tipProps('컨트롤 플레인 노드: API 서버와 etcd, 스케줄러, 컨트롤러 매니저가 static pod로 도는 서버입니다. ssh로 들어가 아래층 도구를 씁니다.')}>
            <rect x={CP.x} y={CP.y} width={CP.w} height={CP.h} rx={9} fill="none" stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
            <text x={CP.x + CP.w - 8} y={CP.y + 16} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>컨트롤 플레인 노드</text>
          </g>
          <Layer
            x={lx(CP)}
            y={CP.y + 40}
            w={lw}
            label="kube-apiserver"
            sub="manifest 오타로 뜨지 못함"
            color={CTR}
            broken
            tip={tipProps('kube-apiserver: /etc/kubernetes/manifests/kube-apiserver.yaml을 보고 kubelet이 띄우는 static pod입니다. 파일에 오타가 있으면 컨테이너가 아예 안 생기거나 뜨자마자 죽습니다. crictl ps -a와 crictl logs로 봅니다.')}
          />
          <Layer
            x={lx(CP)}
            y={CP.y + 82}
            w={lw}
            label="etcd · scheduler"
            sub="controller-manager도 static pod"
            color={CTR}
            tip={tipProps('etcd, kube-scheduler, kube-controller-manager: 모두 같은 디렉터리의 manifest로 kubelet이 띄우는 static pod입니다. API 서버가 살아 있으면 kubectl -n kube-system logs로도 볼 수 있습니다.')}
          />
          <text x={CP.x + CP.w / 2} y={CP.y + 136} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
            ↑ /etc/kubernetes/manifests 를 보고 띄움
          </text>
          <Layer
            x={lx(CP)}
            y={CP.y + 146}
            w={lw}
            label="kubelet"
            sub="systemd 서비스"
            color={SVC}
            tip={tipProps('kubelet: 노드마다 systemd 서비스로 돕니다. 파드가 아니라서 kubectl로는 로그를 볼 수 없고 journalctl -u kubelet로 봅니다.')}
          />
          <Layer
            x={lx(CP)}
            y={CP.y + 188}
            w={lw}
            label="containerd"
            sub="systemd 서비스"
            color={SVC}
            tip={tipProps('containerd: 컨테이너 런타임입니다. kubelet이 CRI 규약으로 컨테이너를 만들어 달라고 부탁하는 상대이고, crictl도 같은 규약으로 여기에 직접 묻습니다.')}
          />

          {/* 워커 노드 */}
          <g {...tipProps('워커 노드: 앱 파드가 도는 서버입니다. 여기의 kubelet이 멈추면 노드가 NotReady가 됩니다.')}>
            <rect x={WK.x} y={WK.y} width={WK.w} height={WK.h} rx={9} fill="none" stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
            <text x={WK.x + WK.w - 8} y={WK.y + 16} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>워커 노드 node01</text>
          </g>
          <Layer
            x={lx(WK)}
            y={WK.y + 40}
            w={lw}
            label="ingest-api · agent-api"
            sub="앱 파드"
            color={CTR}
            tip={tipProps('앱 파드: API 서버가 살아 있으면 kubectl logs로, 죽었으면 이 노드에서 crictl logs나 /var/log/pods 아래 파일로 로그를 봅니다.')}
          />
          <Layer
            x={lx(WK)}
            y={WK.y + 82}
            w={lw}
            label="kube-proxy · CNI · CoreDNS"
            sub="kube-system 파드"
            color={CTR}
            tip={tipProps('kube-system 파드: kube-proxy와 CNI는 DaemonSet, CoreDNS는 Deployment입니다. 이들이 죽으면 Service 통신이나 이름 해석이 깨집니다.')}
          />
          <Layer
            x={lx(WK)}
            y={WK.y + 146}
            w={lw}
            label="kubelet"
            sub="systemd 서비스"
            color={SVC}
            tip={tipProps('워커 노드의 kubelet: 주기적으로 노드 상태를 API 서버에 보고합니다. 보고가 50초 끊기면 노드 Ready가 Unknown이 됩니다.')}
          />
          <Layer
            x={lx(WK)}
            y={WK.y + 188}
            w={lw}
            label="containerd"
            sub="systemd 서비스"
            color={SVC}
            tip={tipProps('워커 노드의 containerd: 죽으면 kubelet 로그에 container runtime is down이 남고 노드가 NotReady가 됩니다.')}
          />
          <g {...tipProps('노드 상태 보고: 워커 노드의 kubelet도 API 서버를 통해 상태를 올립니다. API 서버가 죽으면 이 보고도 끊깁니다.')}>
            <line x1={WK.x + 10} y1={WK.y + 162} x2={CP.x + CP.w - 8} y2={CP.y + 58} stroke={MUTED} strokeWidth={1.2} strokeDasharray="4 3" markerEnd="url(#ctlArrow)" />
            <line x1={WK.x + 10} y1={WK.y + 162} x2={CP.x + CP.w - 8} y2={CP.y + 58} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>

          {/* 도구 */}
          <text x={10} y={346} className={s.ts} style={{fontWeight: 700}}>어느 층을 보는 도구인가</text>
          <Tool
            x={10}
            y={356}
            w={140}
            label="kubectl"
            sub="API 서버가 살아 있어야 함"
            color={API}
            tip={tipProps('kubectl get, describe, logs, events: 모든 정보를 API 서버에서 받아 옵니다. 노드에 ssh할 필요가 없지만 API 서버가 없으면 쓸 수 없습니다.')}
          />
          <Tool
            x={160}
            y={356}
            w={140}
            label="crictl ps · logs"
            sub="containerd에 직접 묻기"
            color={CTR}
            tip={tipProps('crictl: 노드 안에서 containerd에 직접 묻습니다. API 서버 없이도 static pod 컨테이너가 떠 있는지(ps -a), 왜 죽었는지(logs) 볼 수 있습니다. 그 노드의 컨테이너만 보입니다.')}
          />
          <Tool
            x={310}
            y={356}
            w={140}
            label="systemctl · journalctl"
            sub="노드의 서비스와 로그"
            color={SVC}
            tip={tipProps('systemctl status kubelet은 서비스가 켜져 있는지, journalctl -u kubelet은 kubelet이 남긴 로그를 보여 줍니다. containerd도 같은 방법으로 봅니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
