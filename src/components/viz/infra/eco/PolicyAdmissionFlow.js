import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// API 서버가 생성 요청을 받아 etcd에 저장하기까지의 단계(인증 → 인가 → mutating admission → 스키마 검사 → validating admission → 저장)를
// 위에서 아래로 보여 주고, 오른쪽에 각 admission 단계에서 실행되는 것(API 서버 안 CEL 정책, 밖의 웹훅)을 붙인 정적 그림.
// 색: 일반 단계 회색, admission 단계 보라(--vc), API 서버 안에서 도는 것 파랑(--va), 웹훅 주황(--vb), 거절 빨강(--vbad), 저장 초록(--vok).
// 좌표: viewBox 460 x 382. 왼쪽 단계 상자 x 12~196, 오른쪽 설명 상자 x 226~448.

const W = 460;
const H = 382;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-500)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const ACC = 'var(--va)';
const ORG = 'var(--vb)';
const PURP = 'var(--vc)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SX = 12;
const SW = 184;
const SH = 34;
const GAP = 12;
const Y0 = 30;
const yOf = (i) => Y0 + i * (SH + GAP);

const STEPS = [
  {label: 'kubectl apply (Deployment)', color: LINE, tip: 'ingest-api Deployment를 만들거나 고치는 요청이 API 서버에 도착합니다. Helm이나 Argo CD가 보낸 요청도 같은 길을 지납니다.'},
  {label: '① 인증', color: LINE, tip: '요청을 보낸 주체가 누구인지 확인합니다. 인증서, 토큰, ServiceAccount 등으로 확인합니다.'},
  {label: '② 인가 (RBAC)', color: LINE, tip: '그 주체가 rag namespace에 Deployment를 만들 권한이 있는지 봅니다. 권한만 보고, 만들려는 Deployment의 내용은 보지 않습니다.'},
  {label: '③ mutating admission', color: PURP, tip: '요청 내용을 고치는 단계입니다. 기본값 채우기, label 붙이기 같은 일이 여기서 일어납니다. 여러 개면 차례로 실행됩니다.'},
  {label: '④ 스키마 검사', color: LINE, tip: '고친 결과가 Deployment API 스키마에 맞는지 검사합니다. 필드 이름 오타나 잘못된 타입이 여기서 걸립니다.'},
  {label: '⑤ validating admission', color: PURP, tip: '최종 내용을 보고 받아들일지 거절할지 정합니다. 내용을 바꾸지는 않습니다. 하나라도 거절하면 요청 전체가 거절됩니다.'},
  {label: 'etcd에 저장', color: OK, tip: '모든 단계를 통과한 오브젝트만 etcd에 저장됩니다. 그 뒤에 Deployment 컨트롤러가 ReplicaSet과 파드를 만듭니다.'},
];

const NOTES = [
  {
    step: 3,
    y: yOf(3) - 22,
    h: 70,
    lines: [
      {t: 'API 서버 안: LimitRange 기본값,', c: ACC},
      {t: 'MutatingAdmissionPolicy (CEL)', c: ACC},
      {t: '웹훅: Kyverno MutatingPolicy,', c: ORG},
      {t: 'Gatekeeper Assign', c: ORG},
    ],
    tip: 'API 서버 안에서 도는 내장 기능(LimitRange, MutatingAdmissionPolicy)과, 밖의 정책 서버에 HTTPS로 물어보는 웹훅(Kyverno, Gatekeeper)이 모두 이 단계에서 실행됩니다.',
  },
  {
    step: 5,
    y: yOf(5) - 22,
    h: 70,
    lines: [
      {t: 'API 서버 안: ValidatingAdmission', c: ACC},
      {t: 'Policy (CEL), ResourceQuota', c: ACC},
      {t: '웹훅: Kyverno ValidatingPolicy,', c: ORG},
      {t: 'Gatekeeper Constraint', c: ORG},
    ],
    tip: 'R1~R3 같은 팀 규칙은 이 단계에서 검사합니다. API 서버 안에서 도는 VAP는 별도 서버가 없고, 웹훅은 정책 서버가 응답하지 않을 때의 동작을 failurePolicy로 정해야 합니다.',
  },
];

export default function PolicyAdmissionFlow() {
  const {tipProps, tipLayer} = useSvgTip();
  const lastY = yOf(STEPS.length - 1);
  return (
    <Viz
      title="API 서버가 요청을 저장하기까지"
      caption="요청은 인증과 인가를 지난 뒤 admission 단계를 거칩니다. 고치는 단계(③)가 검사하는 단계(⑤)보다 앞이라, 검사는 기본값까지 채워진 최종 모습을 봅니다. 팀 규칙은 ⑤에 둡니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위에서 아래로 kubectl apply 요청, 1 인증, 2 인가 RBAC, 3 mutating admission, 4 스키마 검사, 5 validating admission, etcd에 저장 순서로 상자가 이어진다. 3 옆에는 LimitRange, MutatingAdmissionPolicy, Kyverno MutatingPolicy 웹훅, Gatekeeper Assign이 적혀 있고, 5 옆에는 ValidatingAdmissionPolicy, ResourceQuota, Kyverno ValidatingPolicy 웹훅, Gatekeeper Constraint가 적혀 있다. 5에서 오른쪽 아래로 거절 화살표가 나간다."
        >
          <defs>
            <marker id="pafArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
            <marker id="pafArrowBad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={BAD} />
            </marker>
          </defs>

          <text x={SX + SW / 2} y={18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            API 서버 안의 단계
          </text>
          <text x={337} y={18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            그 단계에서 실행되는 것
          </text>

          {STEPS.map((st, i) => {
            const y = yOf(i);
            const strong = st.color !== LINE;
            return (
              <g key={st.label} {...tipProps(st.tip)}>
                <rect
                  x={SX}
                  y={y}
                  width={SW}
                  height={SH}
                  rx={7}
                  fill={strong ? tint(st.color, 10) : tint(LINE, 8)}
                  stroke={strong ? st.color : LINE}
                  strokeWidth={strong ? 1.6 : 1.2}
                  pointerEvents="all"
                />
                <text x={SX + SW / 2} y={y + SH / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: strong ? 700 : 400, fontSize: 12.5}}>
                  {st.label}
                </text>
                {i < STEPS.length - 1 ? (
                  <line x1={SX + SW / 2} y1={y + SH + 1} x2={SX + SW / 2} y2={yOf(i + 1) - 2} stroke={MUTED} strokeWidth={1.4} markerEnd="url(#pafArrow)" />
                ) : null}
              </g>
            );
          })}

          {NOTES.map((n) => (
            <g key={n.step} {...tipProps(n.tip)}>
              <line x1={SX + SW + 2} y1={yOf(n.step) + SH / 2} x2={224} y2={yOf(n.step) + SH / 2} stroke={PURP} strokeWidth={1.2} strokeDasharray="3 3" />
              <rect x={226} y={n.y} width={222} height={n.h} rx={7} fill={tint(PURP, 5)} stroke={PURP} strokeWidth={1.1} pointerEvents="all" />
              {n.lines.map((l, j) => (
                <text key={j} x={236} y={n.y + 17 + j * 15} className={s.ts} style={{fontSize: 10.8, fill: l.c}}>
                  {l.t}
                </text>
              ))}
            </g>
          ))}

          <g {...tipProps('validating 단계에서 하나라도 거절하면 요청은 저장되지 않습니다. kubectl에는 "admission webhook ... denied the request"나 "ValidatingAdmissionPolicy ... denied request"와 정책 메시지가 나옵니다.')}>
            <line x1={SX + SW + 2} y1={yOf(5) + SH - 4} x2={300} y2={lastY + 22} stroke={BAD} strokeWidth={1.6} markerEnd="url(#pafArrowBad)" />
            <rect x={302} y={lastY + 8} width={146} height={30} rx={7} fill={tint(BAD, 9)} stroke={BAD} strokeWidth={1.4} pointerEvents="all" />
            <text x={375} y={lastY + 28} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12, fill: BAD}}>
              거절 + 정책 메시지
            </text>
            <TipMark x={375} y={lastY + 28} text="거절 + 정책 메시지" bold dy={3} />
          </g>

          <g>
            <rect x={12} y={H - 24} width={12} height={12} rx={2} fill={ACC} />
            <text x={30} y={H - 14} className={s.ts} style={{fontSize: 10.5}}>
              API 서버 안에서 평가
            </text>
            <rect x={170} y={H - 24} width={12} height={12} rx={2} fill={ORG} />
            <text x={188} y={H - 14} className={s.ts} style={{fontSize: 10.5}}>
              웹훅: 밖의 정책 서버에 물어봄
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
