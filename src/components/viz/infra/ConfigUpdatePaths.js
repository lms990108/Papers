import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// ConfigMap 값을 바꿨을 때 세 가지 전달 경로(환경변수, 디렉터리 볼륨 마운트, subPath 파일 마운트) 중 어디에 반영되는지 보여 주는 정적 그림.
// 색: 반영 안 됨은 빨강(--vbad), 시간이 지나 반영되면 초록(--vok). rollout restart 상자는 파랑(--va).
// 좌표: viewBox 460 x 372. 왼쪽 ConfigMap 상자 x 12~132, 오른쪽 경로 상자 x 160~448.

const W = 460;
const H = 372;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const ACC = 'var(--va)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CM = {x: 12, y: 40, w: 120, h: 236};
const RX = 160;
const RW = 288;
const RH = 64;
const ROWS = [
  {
    y: 40,
    head: '① 환경변수 (envFrom)',
    body: '프로세스의 API_TIMEOUT = 1200',
    state: '그대로. 파드를 새로 띄워야 1800',
    color: BAD,
    tip: '환경변수는 컨테이너가 시작할 때 한 번 정해집니다. ConfigMap을 고쳐도 이미 떠 있는 프로세스의 os.environ은 바뀌지 않습니다.',
  },
  {
    y: 126,
    head: '② 디렉터리 볼륨 마운트',
    body: '/etc/ingest/API_TIMEOUT 파일 내용',
    state: '얼마 뒤 kubelet이 1800으로 바꿈',
    color: OK,
    tip: 'ConfigMap 전체를 디렉터리로 붙이면 kubelet이 주기적으로 확인해 파일 내용을 새 값으로 바꿉니다. 걸리는 시간은 kubelet 동기화 주기와 캐시 지연을 더한 만큼입니다. 앱이 파일을 다시 읽어야 새 값을 씁니다.',
  },
  {
    y: 212,
    head: '③ subPath 파일 마운트',
    body: '/app/config/config.xml',
    state: '그대로. 갱신되지 않음',
    color: BAD,
    tip: 'subPath로 파일 하나만 붙이면 kubelet의 자동 갱신 대상에서 빠집니다. 파드를 새로 띄우기 전까지 처음 받은 내용 그대로입니다.',
  },
];
const RS = {x: 12, y: 300, w: 436, h: 56};

export default function ConfigUpdatePaths() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="ConfigMap 값을 바꾸면 어디에 반영되나"
      caption="ConfigMap의 API_TIMEOUT을 1200에서 1800으로 고친 직후입니다. 디렉터리로 붙인 파일만 시간이 지나 바뀌고, 환경변수와 subPath 파일은 그대로입니다. 세 경로 모두에 새 값을 넣는 방법은 파드를 새로 띄우는 것입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 ConfigMap의 API_TIMEOUT이 1200에서 1800으로 바뀌었다. 오른쪽 세 경로 중 환경변수와 subPath 파일은 그대로 1200이고, 디렉터리 볼륨 마운트 파일만 얼마 뒤 1800으로 바뀐다. 아래 상자는 kubectl rollout restart로 새 파드를 띄우면 세 경로 모두 1800이 된다는 내용이다."
        >
          <defs>
            <marker id="cupArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <text x={W / 2} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            값을 고친 직후, 떠 있는 파드 안
          </text>

          <g {...tipProps('kubectl edit나 kubectl apply로 ConfigMap의 API_TIMEOUT을 1200에서 1800으로 바꿨습니다. 쿠버네티스에 저장된 값은 바로 바뀌지만, 이미 떠 있는 파드가 그 값을 언제 보는지는 전달 경로마다 다릅니다.')}>
            <rect x={CM.x} y={CM.y} width={CM.w} height={CM.h} rx={8} fill={tint(ACC, 10)} stroke={ACC} strokeWidth={1.5} pointerEvents="all" />
            <text x={CM.x + CM.w / 2} y={CM.y + 26} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              ConfigMap
            </text>
            <TipMark x={CM.x + CM.w / 2} y={CM.y + 26} text="ConfigMap" bold dy={3} />
            <text x={CM.x + CM.w / 2} y={CM.y + 44} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              ingest-api-config
            </text>
            <text x={CM.x + CM.w / 2} y={CM.y + 108} textAnchor="middle" className={s.ts}>
              API_TIMEOUT
            </text>
            <text x={CM.x + CM.w / 2} y={CM.y + 130} textAnchor="middle" className={s.t} style={{textDecoration: 'line-through', fill: MUTED}}>
              1200
            </text>
            <text x={CM.x + CM.w / 2} y={CM.y + 152} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: ACC}}>
              1800
            </text>
            <text x={CM.x + CM.w / 2} y={CM.y + 210} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              방금 고침
            </text>
          </g>

          {ROWS.map((r) => (
            <g key={r.head} {...tipProps(r.tip)}>
              <line x1={CM.x + CM.w} y1={r.y + RH / 2} x2={RX - 2} y2={r.y + RH / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#cupArrow)" />
              <rect x={RX} y={r.y} width={RW} height={RH} rx={7} fill={tint(r.color, 10)} stroke={r.color} strokeWidth={1.5} pointerEvents="all" />
              <text x={RX + 12} y={r.y + 19} className={s.t} style={{fontWeight: 700}}>
                {r.head}
              </text>
              <TipMark x={RX + 12} y={r.y + 19} text={r.head} bold anchor="start" dy={3} />
              <text x={RX + 12} y={r.y + 37} className={s.ts} style={{fontSize: 11}}>
                {r.body}
              </text>
              <text x={RX + 12} y={r.y + 55} className={s.ts} style={{fontSize: 11, fill: r.color, fontWeight: 700}}>
                {r.state}
              </text>
            </g>
          ))}

          <g {...tipProps('kubectl rollout restart deployment/ingest-api는 Deployment의 파드 템플릿에 재시작 시각 주석을 달아 새 파드를 차례로 띄웁니다. 새 파드는 시작할 때 ConfigMap을 새로 읽으므로 세 경로 모두 1800을 받습니다.')}>
            <rect x={RS.x} y={RS.y} width={RS.w} height={RS.h} rx={8} fill={tint(ACC, 8)} stroke={ACC} strokeWidth={1.5} strokeDasharray="5 3" pointerEvents="all" />
            <text x={RS.x + RS.w / 2} y={RS.y + 23} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              kubectl rollout restart deployment/ingest-api
            </text>
            <TipMark x={RS.x + RS.w / 2} y={RS.y + 23} text="kubectl rollout restart deployment/ingest-api" bold dy={3} />
            <text x={RS.x + RS.w / 2} y={RS.y + 43} textAnchor="middle" className={s.ts}>
              새 파드는 시작할 때 다시 읽으므로 ①②③ 모두 1800
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
