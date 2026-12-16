import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 파드가 kubectl apply 뒤에 거치는 여섯 단계를 위에서 아래로 놓고, 단계마다 멈췄을 때 보이는 상태 이름과 먼저 볼 곳을 오른쪽에 붙인 정적 그림.
// 왼쪽 괄호는 파드 phase(Pending, Running)다.
// 색: 단계 상자는 파랑(--va), 멈춘 상태는 빨강(--vbad).
// 좌표: viewBox 460 x 452.

const W = 460;
const H = 452;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROW0 = 64;
const STEP = 64;
const BOX_H = 46;
const ST_X = 40;
const ST_W = 164;
const FA_X = 240;
const FA_W = 212;
const cyOf = (i) => ROW0 + i * STEP;

const STAGES = [
  {
    label: '1. 노드 배정',
    sub: '스케줄러가 자리를 찾음',
    tip: '스케줄러가 파드를 올릴 노드를 고릅니다. 노드마다 남은 CPU·메모리가 파드의 요청량보다 커야 하고, 파드가 쓰는 PVC가 볼륨에 묶여(Bound) 있어야 합니다.',
  },
  {
    label: '2. 이미지 받기',
    sub: '노드가 레지스트리에서 pull',
    tip: '배정된 노드의 kubelet이 image 필드의 주소로 이미지를 받습니다. 비공개 레지스트리면 imagePullSecrets의 계정(registry-auth)을 씁니다. imagePullPolicy가 IfNotPresent이고 노드에 같은 tag가 있으면 받지 않습니다.',
  },
  {
    label: '3. 컨테이너 만들기',
    sub: 'env·볼륨을 채워 넣음',
    tip: 'envFrom이 가리키는 ConfigMap(ingest-api-config)과 Secret(ingest-api-auth)을 읽어 환경 변수를 만들고, 볼륨을 붙입니다. 여기까지가 앱 코드가 돌기 전입니다.',
  },
  {
    label: '4. 프로세스 시작',
    sub: 'gunicorn과 앱이 뜸',
    tip: '컨테이너의 명령(gunicorn)이 실행되고 앱이 설정을 읽습니다. 여기서부터는 앱 코드의 일이라 원인이 앱 로그에 남습니다.',
  },
  {
    label: '5. 실행 중',
    sub: '요청 처리, 덤프 파일 쓰기',
    tip: '요청을 받아 공유 볼륨에 JSON 덤프를 쓰고 agent-api를 부릅니다. 메모리 한도를 넘거나 파일을 쓰지 못하는 일이 여기서 생깁니다.',
  },
  {
    label: '6. 요청 받기',
    sub: 'Ready → Service에 연결',
    tip: 'readinessProbe가 성공하면 파드가 Ready가 되고, Service의 selector에 맞는 label이 붙어 있으면 Service가 이 파드로 요청을 보냅니다.',
  },
];

const FAILS = [
  {
    label: 'Pending',
    sub: 'describe pod → Events',
    tip: 'Pending: 노드에 배정되지 못했습니다. describe의 Events에 스케줄러가 남긴 이유(FailedScheduling)가 나옵니다. 흔한 원인은 노드의 CPU·메모리 부족, PVC가 Pending이라 Bound가 안 된 경우입니다.',
  },
  {
    label: 'ErrImagePull → ImagePullBackOff',
    sub: 'describe pod → Events',
    size: 11.5,
    tip: 'ErrImagePull: 이미지 받기에 실패했습니다. 실패가 반복되면 다음 시도까지 기다리는 ImagePullBackOff로 바뀝니다. Events에 not found면 tag 오타, unauthorized면 imagePullSecrets 누락이나 레지스트리 권한 문제입니다.',
  },
  {
    label: 'CreateContainerConfigError',
    sub: 'describe pod → Events',
    size: 12,
    tip: 'CreateContainerConfigError: 컨테이너를 만들 설정이 없습니다. 참조한 ConfigMap이나 Secret이 이 namespace에 없거나, secretKeyRef로 지정한 키가 없을 때 생깁니다. Events에 "secret ... not found"처럼 나옵니다.',
  },
  {
    label: 'CrashLoopBackOff',
    sub: 'logs --previous',
    tip: 'CrashLoopBackOff: 프로세스가 뜨자마자 종료하기를 반복해서, kubelet이 다음 재시작까지 기다리는 중입니다. 기다림은 10초에서 시작해 두 배씩 늘고 5분에서 멈춥니다. 종료 직전의 로그를 logs --previous로 봅니다.',
  },
  {
    label: 'OOMKilled · 쓰기 오류',
    sub: 'describe의 Last State, logs',
    tip: 'OOMKilled: 메모리 limits를 넘어 커널이 프로세스를 죽였습니다. describe의 Last State에 Reason OOMKilled, Exit Code 137이 남습니다. 쓰기 오류(PermissionError, FileNotFoundError)는 상태 이름 없이 앱 로그에만 나옵니다.',
  },
  {
    label: 'Running인데 요청이 안 옴',
    sub: 'READY 열, endpointslices',
    tip: 'STATUS는 Running인데 요청이 오지 않습니다. READY가 0/1이면 readinessProbe 실패, 1/1인데도 안 오면 Service의 selector와 파드 label이 다르거나 targetPort가 틀린 경우입니다. EndpointSlice에 파드 IP가 있는지 봅니다.',
  },
];

function Bracket({i0, i1, label, tip, tipProps}) {
  const y0 = cyOf(i0) - BOX_H / 2;
  const y1 = cyOf(i1) + BOX_H / 2;
  const mid = (y0 + y1) / 2;
  const bx = 26;
  return (
    <g {...tipProps(tip)}>
      <rect x={4} y={y0} width={30} height={y1 - y0} fill="none" pointerEvents="all" />
      <path d={`M${bx + 6},${y0} L${bx},${y0} L${bx},${y1} L${bx + 6},${y1}`} fill="none" stroke={MUTED} strokeWidth={1.3} />
      <text x={14} y={mid} textAnchor="middle" transform={`rotate(-90 14 ${mid})`} className={s.ts} style={{fontWeight: 600}}>
        {label}
      </text>
    </g>
  );
}

export default function TroublePodLifecycle() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="파드가 거치는 단계와 단계마다 멈추면 보이는 상태"
      caption="왼쪽은 kubectl apply 뒤에 파드가 위에서 아래로 거치는 단계이고, 오른쪽은 그 단계에서 멈췄을 때 kubectl get pods의 STATUS 열에 보이는 이름과 먼저 볼 곳입니다. 맨 왼쪽 괄호는 파드의 phase입니다. 이미지 받기와 컨테이너 만들기에서 멈춘 파드도 phase는 Pending입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="파드가 거치는 여섯 단계가 위에서 아래로 놓여 있다. 노드 배정에서 멈추면 Pending, 이미지 받기에서 멈추면 ErrImagePull과 ImagePullBackOff, 컨테이너 만들기에서 멈추면 CreateContainerConfigError, 프로세스 시작에서 멈추면 CrashLoopBackOff, 실행 중에는 OOMKilled나 쓰기 오류, 요청 받기 단계에서는 Running인데 요청이 오지 않는 상태가 된다. 앞의 세 단계는 파드 phase가 Pending이고 뒤의 세 단계는 Running이다."
        >
          <defs>
            <marker id="trouble-flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--va)" />
            </marker>
          </defs>

          <text x={ST_X + ST_W / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            파드가 거치는 단계
          </text>
          <text x={FA_X + FA_W / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            멈추면 보이는 상태 · 먼저 볼 곳
          </text>

          <Bracket
            i0={0}
            i1={2}
            label="phase: Pending"
            tipProps={tipProps}
            tip="phase Pending: 클러스터가 파드를 받았지만 컨테이너가 아직 하나도 준비되지 않은 단계입니다. 노드 배정을 기다리는 시간과 이미지를 받는 시간이 모두 여기에 들어갑니다."
          />
          <Bracket
            i0={3}
            i1={5}
            label="phase: Running"
            tipProps={tipProps}
            tip="phase Running: 노드에 배정되고 컨테이너가 만들어졌습니다. 컨테이너가 재시작을 반복하는 CrashLoopBackOff도 phase는 Running이라, Running이라고 정상인 것은 아닙니다."
          />

          {STAGES.map((st, i) => {
            const cy = cyOf(i);
            return (
              <g key={st.label}>
                {i < STAGES.length - 1 ? (
                  <line x1={ST_X + ST_W / 2} y1={cy + BOX_H / 2} x2={ST_X + ST_W / 2} y2={cyOf(i + 1) - BOX_H / 2 - 2} stroke="var(--va)" strokeWidth={1.5} markerEnd="url(#trouble-flow-arrow)" />
                ) : null}
                <g {...tipProps(st.tip)}>
                  <rect x={ST_X} y={cy - BOX_H / 2} width={ST_W} height={BOX_H} rx={7} fill={tint('var(--va)', 12)} stroke="var(--va)" strokeWidth={1.4} pointerEvents="all" />
                  <text x={ST_X + 10} y={cy - 4} className={s.t} style={{fontWeight: 600}}>
                    {st.label}
                  </text>
                  <TipMark x={ST_X + 10} y={cy - 4} text={st.label} bold anchor="start" dy={3} />
                  <text x={ST_X + 10} y={cy + 14} className={s.ts} style={{fontSize: 10.5}}>
                    {st.sub}
                  </text>
                </g>
                <line x1={ST_X + ST_W} y1={cy} x2={FA_X} y2={cy} stroke="var(--vbad)" strokeWidth={1.2} strokeDasharray="4 3" />
              </g>
            );
          })}

          {FAILS.map((f, i) => {
            const cy = cyOf(i);
            const size = f.size || 12.5;
            return (
              <g key={f.label} {...tipProps(f.tip)}>
                <rect x={FA_X} y={cy - BOX_H / 2} width={FA_W} height={BOX_H} rx={7} fill={tint('var(--vbad)', 9)} stroke="var(--vbad)" strokeWidth={1.3} pointerEvents="all" />
                <text x={FA_X + 10} y={cy - 4} className={s.t} style={{fontWeight: 700, fontSize: size}}>
                  {f.label}
                </text>
                <TipMark x={FA_X + 10} y={cy - 4} text={f.label} size={size} bold anchor="start" dy={3} />
                <text x={FA_X + 10} y={cy + 14} className={s.ts} style={{fontSize: 10.5, fontFamily: 'var(--ifm-font-family-monospace)'}}>
                  {f.sub}
                </text>
              </g>
            );
          })}

          <text x={W / 2} y={H - 8} textAnchor="middle" className={s.ts}>
            처음 볼 곳은 어느 단계든 kubectl get pods의 STATUS·READY·RESTARTS 열
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
