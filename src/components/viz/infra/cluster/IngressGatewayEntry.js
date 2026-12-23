import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 클러스터 밖에서 HTTP로 들어오는 길 두 가지를 비교하는 정적 그림.
// 위: Service마다 type: LoadBalancer → 외부 IP·로드밸런서·인증서가 Service 수만큼.
// 아래: 로드밸런서 하나 → Ingress(또는 Gateway) 컨트롤러 파드 → Host·경로를 보고 Service 고름 → 파드.
// 색: 바깥 클라이언트 파랑(--va), 로드밸런서·컨트롤러 주황(--vb), Service 보라(--vc).

const W = 460;
const H = 316;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, lines, color, tip}) {
  const cx = x + w / 2;
  const y0 = y + h / 2 - ((lines.length - 1) * 14) / 2 + 4;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 14)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      {lines.map((ln, i) =>
        i === 0 ? (
          <g key={i}>
            <text x={cx} y={y0} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 11.5}}>
              {ln}
            </text>
            <TipMark x={cx} y={y0} text={ln} size={11.5} bold dy={3} />
          </g>
        ) : (
          <text key={i} x={cx} y={y0 + i * 14} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            {ln}
          </text>
        )
      )}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const p1 = `${hx - 4 * Math.sin(a)},${hy + 4 * Math.cos(a)}`;
  const p2 = `${hx + 4 * Math.sin(a)},${hy - 4 * Math.cos(a)}`;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.6} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={color} />
    </g>
  );
}

export default function IngressGatewayEntry() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="Service마다 로드밸런서 vs 입구 하나"
      caption="위: ingest-api와 agent-api를 각각 type: LoadBalancer로 열면 외부 IP, 로드밸런서, 인증서가 Service 수만큼 생깁니다. 아래: 로드밸런서 하나 뒤에 컨트롤러 파드(HTTP 프록시)를 두면, 컨트롤러가 TLS를 풀고 Host 헤더와 경로를 보고 어느 Service로 보낼지 고릅니다. 이 '고르는 규칙'을 적는 API가 Ingress와 Gateway API입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 줄: EAI 서버가 로드밸런서 203.0.113.10을 거쳐 Service ingest-api로, 운영자가 로드밸런서 203.0.113.11을 거쳐 Service agent-api로 간다. 아래 줄: EAI 서버와 운영자가 모두 로드밸런서 203.0.113.20의 443 포트로 들어와 컨트롤러 파드로 가고, 컨트롤러가 Host와 경로를 보고 Service ingest-api 18083 또는 Service agent-api 18081로 보낸다."
        >
          <text x={8} y={16} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            Service마다 type: LoadBalancer
          </text>
          <Box x={8} y={26} w={84} h={36} lines={['EAI 서버']} color="var(--va)" tip={tipProps('클러스터 밖의 외부 시스템(EAI)입니다. ingest-api에 문서를 보냅니다.')} />
          <Box x={8} y={74} w={84} h={36} lines={['운영자']} color="var(--va)" tip={tipProps('사내망의 운영자입니다. agent-api의 상태를 확인합니다.')} />
          <Box
            x={128}
            y={22}
            w={140}
            h={44}
            lines={['LB 203.0.113.10', '인증서·비용 따로']}
            color="var(--vb)"
            tip={tipProps('ingest-api 전용 로드밸런서입니다. 클라우드라면 로드밸런서 하나마다 요금이 붙고, HTTPS를 하려면 인증서도 여기에 따로 붙이거나 앱이 직접 처리해야 합니다.')}
          />
          <Box
            x={128}
            y={70}
            w={140}
            h={44}
            lines={['LB 203.0.113.11', '인증서·비용 따로']}
            color="var(--vb)"
            tip={tipProps('agent-api 전용 로드밸런서입니다. 밖에 여는 Service가 늘 때마다 외부 IP와 로드밸런서가 하나씩 늘어납니다.')}
          />
          <Box x={304} y={26} w={148} h={36} lines={['Service ingest-api']} color="var(--vc)" tip={tipProps('type: LoadBalancer인 ingest-api Service입니다. 로드밸런서는 L4(TCP)로만 넘기므로 Host나 경로를 보고 나누지 못합니다.')} />
          <Box x={304} y={74} w={148} h={36} lines={['Service agent-api']} color="var(--vc)" tip={tipProps('type: LoadBalancer인 agent-api Service입니다.')} />
          <Arrow x1={92} y1={44} x2={128} y2={44} />
          <Arrow x1={92} y1={92} x2={128} y2={92} />
          <Arrow x1={268} y1={44} x2={304} y2={44} />
          <Arrow x1={268} y1={92} x2={304} y2={92} />

          <line x1={8} y1={130} x2={452} y2={130} stroke="var(--ifm-color-emphasis-300)" pointerEvents="none" />

          <text x={8} y={150} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            입구 하나: LB → 컨트롤러 → Service → 파드
          </text>
          <Box x={8} y={166} w={84} h={36} lines={['EAI 서버']} color="var(--va)" tip={tipProps('EAI 서버는 https://ingest.example.com/... 으로 보냅니다. DNS가 이 이름을 로드밸런서 IP 203.0.113.20으로 돌려줍니다.')} />
          <Box x={8} y={222} w={84} h={36} lines={['운영자']} color="var(--va)" tip={tipProps('운영자는 https://ops.example.com/agent/... 로 접속합니다. 이름은 달라도 같은 IP 203.0.113.20으로 들어옵니다.')} />
          <Box
            x={112}
            y={186}
            w={92}
            h={52}
            lines={['LB', '203.0.113.20', ':443']}
            color="var(--vb)"
            tip={tipProps('로드밸런서 하나입니다. 컨트롤러의 Service(type: LoadBalancer)가 받은 외부 IP로, 들어온 TCP 연결을 노드를 거쳐 컨트롤러 파드로 넘깁니다. 클라우드가 없으면 MetalLB 같은 구현이나 NodePort가 이 자리를 맡습니다.')}
          />
          <Box
            x={222}
            y={170}
            w={104}
            h={84}
            lines={['컨트롤러 파드', 'TLS 해제', 'Host·경로 보고', 'Service 고름']}
            color="var(--vb)"
            tip={tipProps('Ingress 컨트롤러 또는 Gateway 구현의 프록시 파드입니다(Envoy, NGINX, Traefik, HAProxy 등). 인증서로 TLS를 풀고, Host 헤더가 ingest.example.com이면 ingest-api로, ops.example.com의 /agent로 시작하면 agent-api로 보냅니다. 대부분의 구현은 Service의 EndpointSlice를 읽어 파드 IP로 바로 보냅니다.')}
          />
          <Box x={344} y={166} w={108} h={40} lines={['ingest-api', 'Service :18083']} color="var(--vc)" tip={tipProps('ingest-api Service입니다. 이제 type은 ClusterIP 그대로 둡니다. 컨트롤러에서 파드까지는 평문 HTTP입니다.')} />
          <Box x={344} y={218} w={108} h={40} lines={['agent-api', 'Service :18081']} color="var(--vc)" tip={tipProps('agent-api Service입니다. 역시 ClusterIP로 두고, 바깥에서는 컨트롤러를 거쳐서만 접근할 수 있습니다.')} />
          <Arrow x1={92} y1={184} x2={112} y2={204} />
          <Arrow x1={92} y1={240} x2={112} y2={222} />
          <Arrow x1={204} y1={212} x2={222} y2={212} />
          <Arrow x1={326} y1={196} x2={344} y2={186} color="var(--vb)" />
          <Arrow x1={326} y1={228} x2={344} y2={238} color="var(--vb)" />

          <g {...tipProps('컨트롤러가 따르는 규칙입니다. Ingress라면 rules의 host와 path, Gateway API라면 HTTPRoute의 hostnames와 matches에 적습니다.')}>
            <rect x={8} y={272} width={444} height={36} rx={7} fill={tint('var(--ifm-color-emphasis-500)', 8)} stroke="var(--ifm-color-emphasis-400)" pointerEvents="all" />
            <text x={230} y={287} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              규칙: ingest.example.com/ → ingest-api:18083
            </text>
            <TipMark x={230} y={287} text="규칙: ingest.example.com/ → ingest-api:18083" size={11.5} bold dy={3} />
            <text x={230} y={302} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              ops.example.com/agent → agent-api:18081
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
