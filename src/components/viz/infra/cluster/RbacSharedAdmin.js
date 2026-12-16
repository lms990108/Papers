import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 개발자 둘과 배포 파이프라인이 kubeadm이 만든 admin.conf 하나를 함께 쓰는 상황을 보여 주는 정적 그림.
// 위: 세 호출자 → API 서버(모두 같은 사용자로 보임) → 할 수 있는 일(전부). 아래: 파이프라인에 필요한 권한과 실제로 가진 권한의 크기 비교.
// 색: 호출자 파랑(--va), API 서버 보라(--vc), 지나친 권한 빨강(--vbad), 필요한 권한 초록(--vok).
// 좌표: viewBox 460 x 348.

const W = 460;
const H = 348;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CALLERS = [
  {name: '개발자 A', sub: 'admin.conf', tip: '개발자 A: 서버에서 복사해 온 admin.conf로 kubectl을 씁니다. 인증서 하나를 여럿이 나눠 쓰므로 API 서버는 이 사람을 따로 알아보지 못합니다.'},
  {name: '개발자 B', sub: 'admin.conf', tip: '개발자 B: A와 같은 admin.conf 파일을 씁니다. 감사 로그에는 A와 B가 한 사람(kubernetes-admin)으로 남습니다.'},
  {name: '배포 파이프라인', sub: 'admin.conf', tip: '배포 파이프라인: CI의 비밀값 저장소에 admin.conf를 넣어 두고 이미지 tag를 바꿉니다. 이 파일이 새면 클러스터 전체가 넘어갑니다.'},
];

const CAN = [
  {name: 'rag의 모든 오브젝트', sub: 'Secret 읽기·삭제 포함', tip: 'rag namespace의 Deployment, Secret, PVC를 모두 읽고 고치고 지울 수 있습니다. ingest-api-auth Secret의 계정도 그대로 보입니다.'},
  {name: '다른 namespace 전부', sub: 'kube-system 포함', tip: 'kube-system처럼 클러스터를 돌리는 namespace의 Secret과 파드까지 손댈 수 있습니다. 파이프라인에는 전혀 필요 없는 권한입니다.'},
  {name: '노드·namespace 삭제', sub: '클러스터 범위 자원', tip: '노드, namespace, CRD, ClusterRole 같은 클러스터 범위 자원도 지우거나 바꿀 수 있습니다.'},
];

const BOX_H = 40;
const LX = 16;
const LW = 118;
const AX = 168;
const AW = 124;
const RX = 324;
const RW = 120;
const ROW_Y = [46, 100, 154]; // 상자 위쪽

const API_Y = 62;
const API_H = 116;

const DIV_Y = 222;
const BAR_X = 108;
const BAR_W = 336;

function Box({x, y, w, h = BOX_H, label, sub, color, tip, bold = false}) {
  const ty = sub ? y + 17 : y + h / 2 + 4.5;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 14)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + w / 2} y={ty} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 600, fontSize: 12}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={ty} text={label} size={12} bold dy={3} />
      {sub ? (
        <text x={x + w / 2} y={y + 32} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, y1, x2, y2}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const px = 4 * Math.sin(a);
  const py = -4 * Math.cos(a);
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={MUTED} strokeWidth={1.4} />
      <polygon points={`${x2},${y2} ${hx + px},${hy + py} ${hx - px},${hy - py}`} fill={MUTED} />
    </g>
  );
}

export default function RbacSharedAdmin() {
  const {tipProps, tipLayer} = useSvgTip();
  const apiMid = API_Y + API_H / 2;
  const needW = 56; // 필요한 권한 막대(가진 권한의 일부로 그림)

  return (
    <Viz
      title="관리자 kubeconfig 하나를 여럿이 함께 쓸 때"
      caption="개발자 둘과 배포 파이프라인이 kubeadm이 만든 admin.conf를 나눠 씁니다. API 서버에는 셋 모두 같은 사용자로 보이고, 셋 모두 클러스터의 모든 일을 할 수 있습니다. 파이프라인에 필요한 것은 아래 초록 막대만큼입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽의 개발자 A, 개발자 B, 배포 파이프라인이 모두 admin.conf를 들고 가운데 API 서버로 요청을 보낸다. API 서버는 셋을 모두 kubernetes-admin 한 사용자로 본다. 오른쪽에는 그 사용자가 할 수 있는 일로 rag의 모든 오브젝트, 다른 namespace 전부, 노드와 namespace 삭제가 빨간 상자로 놓여 있다. 아래 막대는 파이프라인에 필요한 권한이 rag의 deployments patch 하나뿐인데 가진 권한은 클러스터 전체라는 차이를 보여 준다."
        >
          <text x={LX + LW / 2} y={30} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            호출하는 쪽
          </text>
          <text x={AX + AW / 2} y={30} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            API 서버가 보는 것
          </text>
          <text x={RX + RW / 2} y={30} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            할 수 있는 일
          </text>

          {CALLERS.map((c, i) => (
            <Arrow key={`ca-${i}`} x1={LX + LW} y1={ROW_Y[i] + BOX_H / 2} x2={AX - 2} y2={apiMid - 26 + i * 26} />
          ))}
          {CAN.map((c, i) => (
            <Arrow key={`cn-${i}`} x1={AX + AW} y1={apiMid} x2={RX - 2} y2={ROW_Y[i] + BOX_H / 2} />
          ))}

          {CALLERS.map((c, i) => (
            <Box key={c.name} x={LX} y={ROW_Y[i]} w={LW} label={c.name} sub={c.sub} color="var(--va)" tip={tipProps(c.tip)} />
          ))}

          <g
            {...tipProps(
              'admin.conf의 클라이언트 인증서는 CN이 kubernetes-admin, O가 kubeadm:cluster-admins입니다. API 서버는 CN을 사용자 이름, O를 그룹으로 읽으므로 누가 들고 왔든 같은 사용자입니다. 이 그룹은 cluster-admin ClusterRole에 묶여 있습니다.'
            )}
          >
            <rect x={AX} y={API_Y} width={AW} height={API_H} rx={9} fill={tint('var(--vc)', 12)} stroke="var(--vc)" strokeWidth={1.5} pointerEvents="all" />
            <text x={AX + AW / 2} y={API_Y + 24} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              사용자
            </text>
            <TipMark x={AX + AW / 2} y={API_Y + 24} text="사용자" size={12.5} bold dy={3} />
            <text x={AX + AW / 2} y={API_Y + 44} textAnchor="middle" className={s.t} style={{fontSize: 11.5}}>
              kubernetes-admin
            </text>
            <text x={AX + AW / 2} y={API_Y + 70} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              그룹
            </text>
            <text x={AX + AW / 2} y={API_Y + 86} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              kubeadm:cluster-admins
            </text>
            <text x={AX + AW / 2} y={API_Y + 104} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              → cluster-admin
            </text>
          </g>

          {CAN.map((c, i) => (
            <Box key={c.name} x={RX} y={ROW_Y[i]} w={RW} label={c.name} sub={c.sub} color="var(--vbad)" tip={tipProps(c.tip)} />
          ))}

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <text x={W / 2} y={DIV_Y + 24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            배포 파이프라인의 권한
          </text>

          {/* 필요한 권한 */}
          <g {...tipProps('파이프라인이 하는 일은 rag namespace의 Deployment 두 개(ingest-api, agent-api)의 이미지 tag를 바꾸고 배포가 끝났는지 지켜보는 것뿐입니다. deployments에 대한 get, list, watch, patch면 충분합니다.')}>
            <rect x={16} y={DIV_Y + 40} width={84} height={30} fill="none" pointerEvents="all" />
            <text x={100} y={DIV_Y + 59} textAnchor="end" className={s.t} style={{fontSize: 12}}>
              필요한 것
            </text>
            <TipMark x={100} y={DIV_Y + 59} text="필요한 것" size={12} anchor="end" dy={3} />
            <rect x={BAR_X} y={DIV_Y + 42} width={needW} height={26} rx={5} fill={tint('var(--vok)', 30)} stroke="var(--vok)" strokeWidth={1.5} />
            <text x={BAR_X + needW + 8} y={DIV_Y + 59} className={s.ts}>
              rag · deployments · patch 등
            </text>
          </g>

          {/* 가진 권한 */}
          <g {...tipProps('admin.conf로 받은 권한은 모든 namespace, 모든 자원, 모든 verb입니다. 필요한 권한(왼쪽 초록 부분)을 뺀 나머지가 모두 새면 안 되는 권한입니다.')}>
            <rect x={16} y={DIV_Y + 82} width={84} height={30} fill="none" pointerEvents="all" />
            <text x={100} y={DIV_Y + 101} textAnchor="end" className={s.t} style={{fontSize: 12}}>
              가진 것
            </text>
            <TipMark x={100} y={DIV_Y + 101} text="가진 것" size={12} anchor="end" dy={3} />
            <rect x={BAR_X} y={DIV_Y + 84} width={BAR_W} height={26} rx={5} fill={tint('var(--vbad)', 22)} stroke="var(--vbad)" strokeWidth={1.5} />
            <rect x={BAR_X} y={DIV_Y + 84} width={needW} height={26} rx={5} fill={tint('var(--vok)', 30)} stroke="var(--vok)" strokeWidth={1.5} />
            <text x={BAR_X + needW + (BAR_W - needW) / 2} y={DIV_Y + 101} textAnchor="middle" className={s.t} style={{fontSize: 11.5}}>
              모든 namespace · 모든 자원 · 모든 verb
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
