import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// namespace rag에 enforce·warn=restricted 라벨이 있을 때, 규칙을 어긴 ingest-api Deployment를 apply하면 어디서 무엇이 걸리는지 위에서 아래로 따라가는 정적 그림.
// 왼쪽 열: 요청 흐름 다섯 단계. 오른쪽 열: 각 단계의 결과(경고, 저장, 거부).
// 색: 흐름 상자 파랑(--va), PodSecurity 검사 보라(--vc), 경고 주황(--vb), 통과 초록(--vok), 거부 빨강(--vbad).
// 좌표: viewBox 460 x 364.

const W = 460;
const H = 364;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const LX = 16;
const LW = 210;
const RX = 252;
const RW = 192;
const BOX_H = 46;
const STEP = 68;
const Y0 = 34;

const STEPS = [
  {
    label: '① kubectl apply',
    sub: 'Deployment ingest-api',
    color: 'var(--va)',
    tip: '사람이나 배포 파이프라인이 Deployment를 apply합니다. 이 Deployment의 파드 template에는 runAsNonRoot, seccompProfile 같은 설정이 빠져 있습니다.',
    out: null,
  },
  {
    label: '② PodSecurity 검사',
    sub: '대상: Deployment',
    color: 'var(--vc)',
    tip: 'PodSecurity admission은 Deployment 같은 워크로드 자원의 파드 template도 검사하지만, 여기에는 warn과 audit만 적용하고 enforce는 적용하지 않습니다.',
    out: {
      label: '경고만 내고 저장',
      sub: 'Warning: would violate ...',
      color: 'var(--vb)',
      tip: 'warn 라벨이 있으므로 kubectl 화면에 Warning 줄이 찍힙니다. 그래도 Deployment는 저장되고 apply는 성공으로 끝납니다. warn 라벨이 없으면 이 경고조차 나오지 않습니다.',
    },
  },
  {
    label: '③ ReplicaSet 컨트롤러',
    sub: '파드 생성 요청',
    color: 'var(--va)',
    tip: 'Deployment 컨트롤러가 ReplicaSet을 만들고, ReplicaSet 컨트롤러가 template대로 파드를 만들어 달라고 API 서버에 요청합니다. 이 요청은 사람이 아니라 컨트롤러의 ServiceAccount가 보냅니다.',
    out: null,
  },
  {
    label: '④ PodSecurity 검사',
    sub: '대상: Pod',
    color: 'var(--vc)',
    tip: '이번 대상은 파드 오브젝트라 enforce가 적용됩니다. restricted를 어긴 파드는 만들어지지 않습니다.',
    out: {
      label: '거부 (forbidden)',
      sub: 'violates PodSecurity',
      color: 'var(--vbad)',
      tip: 'API 서버가 파드 생성을 거부합니다. 오류는 apply한 사람이 아니라 ReplicaSet 컨트롤러가 받으므로 kubectl 화면에는 나오지 않고, ReplicaSet의 이벤트에 FailedCreate로 남습니다.',
    },
  },
  {
    label: '⑤ 사람이 보는 결과',
    sub: 'READY 0/1, 파드 없음',
    color: 'var(--vbad)',
    tip: 'kubectl get pods에는 아무것도 없고 Deployment는 0/1에 머뭅니다. 원인은 kubectl describe rs 또는 kubectl get events에서 FailedCreate 이벤트를 봐야 알 수 있습니다.',
    out: {
      label: '원인은 이벤트에',
      sub: 'kubectl describe rs',
      color: MUTED,
      tip: 'kubectl -n rag describe rs -l app=ingest-api의 Events 칸에 Error creating: pods ... is forbidden: violates PodSecurity 줄이 남습니다.',
    },
  },
];

function Box({x, y, w, label, sub, color, tip, bold = true}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={BOX_H} rx={7} fill={tint(color, 14)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + w / 2} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 600, fontSize: 12}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + 19} text={label} size={12} bold={bold} dy={3} />
      <text x={x + w / 2} y={y + 36} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
        {sub}
      </text>
    </g>
  );
}

export default function PodSecurityAdmissionFlow() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="restricted를 어긴 Deployment를 apply했을 때"
      caption="namespace rag에 enforce와 warn 라벨을 모두 restricted로 달았다고 합시다. apply는 경고 한 줄과 함께 성공하고, 실제 거부는 컨트롤러가 파드를 만들 때 일어납니다. 그래서 사람 눈에는 파드가 안 뜨는 것으로만 보입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위에서 아래로 다섯 단계다. 1 kubectl apply로 Deployment를 보낸다. 2 PodSecurity가 Deployment를 검사하고 오른쪽에 경고만 내고 저장한다고 적혀 있다. 3 ReplicaSet 컨트롤러가 파드 생성을 요청한다. 4 PodSecurity가 파드를 검사하고 오른쪽에 거부라고 빨갛게 적혀 있다. 5 사람이 보는 결과는 READY 0/1, 파드 없음이고 원인은 ReplicaSet 이벤트에 남는다."
        >
          <text x={LX + LW / 2} y={20} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            요청 흐름
          </text>
          <text x={RX + RW / 2} y={20} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            결과
          </text>

          {STEPS.map((st, i) => {
            const y = Y0 + i * STEP;
            const next = i < STEPS.length - 1;
            return (
              <g key={st.label}>
                {next ? (
                  <g pointerEvents="none">
                    <line x1={LX + LW / 2} y1={y + BOX_H} x2={LX + LW / 2} y2={y + STEP - 7} stroke={MUTED} strokeWidth={1.4} />
                    <polygon points={`${LX + LW / 2},${y + STEP} ${LX + LW / 2 - 4},${y + STEP - 7} ${LX + LW / 2 + 4},${y + STEP - 7}`} fill={MUTED} />
                  </g>
                ) : null}
                <Box x={LX} y={y} w={LW} label={st.label} sub={st.sub} color={st.color} tip={tipProps(st.tip)} />
                {st.out ? (
                  <g>
                    <line x1={LX + LW} y1={y + BOX_H / 2} x2={RX - 7} y2={y + BOX_H / 2} stroke={st.out.color} strokeWidth={1.4} pointerEvents="none" />
                    <polygon points={`${RX},${y + BOX_H / 2} ${RX - 7},${y + BOX_H / 2 - 4} ${RX - 7},${y + BOX_H / 2 + 4}`} fill={st.out.color} pointerEvents="none" />
                    <Box x={RX} y={y} w={RW} label={st.out.label} sub={st.out.sub} color={st.out.color} tip={tipProps(st.out.tip)} />
                  </g>
                ) : null}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
