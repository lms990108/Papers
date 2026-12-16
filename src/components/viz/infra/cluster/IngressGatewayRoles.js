import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// Ingress와 Gateway API가 설정을 나누는 방식을 비교하는 정적 그림.
// 왼쪽: Ingress는 객체 하나에 컨트롤러 선택, 규칙, TLS, 컨트롤러별 annotation이 모두 들어간다.
// 오른쪽: Gateway API는 GatewayClass(인프라 제공자) → Gateway(클러스터 운영자) ← HTTPRoute(앱 개발자)로 나뉘고,
//         HTTPRoute는 parentRefs로 Gateway를 가리키며 Gateway는 allowedRoutes로 받아 줄 Route의 범위를 정한다.
// 색: 인프라 제공자 파랑(--va), 클러스터 운영자 주황(--vb), 앱 개발자 초록(--vok).

const W = 460;
const H = 300;

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Card({x, y, w, h, title, role, lines, color, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={tint(color, 12)} stroke={color} strokeWidth={1.6} pointerEvents="all" />
      <text x={x + 10} y={y + 18} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
        {title}
      </text>
      <TipMark x={x + 10} y={y + 18} text={title} size={12.5} bold anchor="start" dy={3} />
      {role ? (
        <text x={x + w - 10} y={y + 18} textAnchor="end" className={s.ts} style={{fill: color, fontWeight: 700, fontSize: 11}}>
          {role}
        </text>
      ) : null}
      {lines.map((ln, i) => (
        <text key={i} x={x + 10} y={y + 36 + i * 15} className={s.ts} style={{fontSize: 11}}>
          {ln}
        </text>
      ))}
    </g>
  );
}

function UpArrow({x, y1, y2, label, dashed = false, color = 'var(--ifm-color-emphasis-600)', down = false, tip}) {
  const tipY = down ? y2 : y2;
  const head = down ? `${x},${tipY} ${x - 4},${tipY - 7} ${x + 4},${tipY - 7}` : `${x},${tipY} ${x - 4},${tipY + 7} ${x + 4},${tipY + 7}`;
  return (
    <g {...tip}>
      <line x1={x} y1={y1} x2={x} y2={y2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
      <line x1={x} y1={y1} x2={x} y2={down ? y2 - 6 : y2 + 6} stroke={color} strokeWidth={1.6} strokeDasharray={dashed ? '4 3' : undefined} pointerEvents="none" />
      <polygon points={head} fill={color} pointerEvents="none" />
      <text x={x + 7} y={(y1 + y2) / 2 + 4} className={s.ts} style={{fontSize: 10.5, fontFamily: 'var(--ifm-font-family-monospace)', fill: color}}>
        {label}
      </text>
    </g>
  );
}

export default function IngressGatewayRoles() {
  const {tipProps, tipLayer} = useSvgTip();
  const rx = 194;
  const rw = 258;

  return (
    <Viz
      title="객체 하나 vs 역할마다 객체"
      caption="Ingress는 컨트롤러 선택, 호스트와 경로 규칙, TLS, 컨트롤러별 annotation을 한 객체에 적습니다. 앱 팀이 경로 하나를 고치려 해도 인증서와 컨트롤러 설정이 들어 있는 같은 객체를 만져야 합니다. Gateway API는 같은 내용을 역할별로 나눕니다. 운영자가 Gateway(입구, 리스너, 인증서)를 만들고 받을 namespace를 정하면, 앱 팀은 자기 namespace에 HTTPRoute만 만들어 그 입구에 붙습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 Ingress 상자 하나에 ingressClassName, host와 path 규칙, TLS secret, 컨트롤러별 annotation이 모두 들어 있다. 오른쪽은 위에서부터 GatewayClass(인프라 제공자), Gateway(클러스터 운영자, namespace gateway-infra), HTTPRoute(앱 개발자, namespace rag)가 있다. HTTPRoute에서 Gateway로 parentRefs 화살표, Gateway에서 GatewayClass로 gatewayClassName 화살표가 있고, Gateway에서 HTTPRoute로 allowedRoutes 점선이 있다."
        >
          <Card
            x={8}
            y={8}
            w={170}
            h={196}
            title="Ingress"
            lines={['ingressClassName', 'rules: host · path', 'tls: secretName', 'annotations:', '  컨트롤러마다 다른', '  rewrite·timeout·CORS…', '', '앱 팀과 운영 팀이', '한 객체를 같이 고침']}
            color="var(--vc)"
            tip={tipProps('Ingress 하나에 모든 것이 들어갑니다. 경로를 바꾸는 일(앱 팀)과 인증서·컨트롤러 설정(운영 팀)이 같은 객체에 섞이고, 표준에 없는 기능은 컨트롤러별 annotation으로 적어 컨트롤러를 바꾸면 다시 써야 합니다. Ingress API는 동결되어 더 이상 기능이 늘지 않습니다.')}
          />
          <g {...tipProps('Ingress도 IngressClass라는 객체로 어떤 컨트롤러가 처리할지 고릅니다. 다만 역할을 나누는 장치는 이것 하나뿐입니다.')}>
            <rect x={8} y={216} width={170} height={40} rx={8} fill="none" stroke="var(--vc)" strokeDasharray="4 3" pointerEvents="all" />
            <text x={93} y={234} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              IngressClass
            </text>
            <TipMark x={93} y={234} text="IngressClass" size={11.5} bold dy={3} />
            <text x={93} y={249} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              어느 컨트롤러가 맡나
            </text>
          </g>
          <line x1={93} y1={204} x2={93} y2={216} stroke="var(--vc)" strokeWidth={1.4} pointerEvents="none" />

          <Card
            x={rx}
            y={8}
            w={rw}
            h={56}
            title="GatewayClass"
            role="인프라 제공자"
            lines={['클러스터 전체 · 어느 컨트롤러가 맡나']}
            color="var(--va)"
            tip={tipProps('GatewayClass: 어떤 구현(컨트롤러)이 Gateway를 만들지 정합니다. 클러스터 전체에 하나씩 두는 객체로, 보통 구현을 설치할 때 함께 생깁니다. IngressClass에 해당합니다.')}
          />
          <Card
            x={rx}
            y={100}
            w={rw}
            h={72}
            title="Gateway"
            role="클러스터 운영자"
            lines={['ns gateway-infra · 리스너 :443', '인증서 · 받을 Route의 namespace']}
            color="var(--vb)"
            tip={tipProps('Gateway: 실제 입구 하나입니다(외부 IP, 리스너 포트와 프로토콜, TLS 인증서). allowedRoutes로 어느 namespace의 Route를 받을지 정합니다. 기본값은 같은 namespace만 받습니다.')}
          />
          <Card
            x={rx}
            y={208}
            w={rw}
            h={72}
            title="HTTPRoute"
            role="앱 개발자"
            lines={['ns rag · hostnames · 경로', 'backendRefs: ingest-api 90, v2 10']}
            color="var(--vok)"
            tip={tipProps('HTTPRoute: 앱 팀이 자기 namespace에 만드는 라우팅 규칙입니다. parentRefs로 붙을 Gateway를 가리키고, 호스트·경로·헤더로 요청을 고른 뒤 backendRefs의 Service로 보냅니다. weight로 나눠 보낼 수 있습니다.')}
          />

          <UpArrow x={rx + 60} y1={100} y2={64} label="gatewayClassName" tip={tipProps('Gateway의 spec.gatewayClassName이 GatewayClass를 가리킵니다.')} />
          <UpArrow x={rx + 60} y1={208} y2={172} label="parentRefs" tip={tipProps('HTTPRoute의 parentRefs가 Gateway를 가리킵니다. 다른 namespace의 Gateway라면 namespace도 적습니다.')} />
          <UpArrow
            x={rx + 150}
            y1={172}
            y2={208}
            down
            dashed
            color="var(--vb)"
            label="allowedRoutes"
            tip={tipProps('Gateway가 받아 주는 쪽입니다. HTTPRoute가 붙겠다고 해도 Gateway의 allowedRoutes가 그 namespace를 받지 않으면 붙지 않습니다. 양쪽이 서로 동의해야 연결됩니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
