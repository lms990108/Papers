import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark, textWidth} from '../SvgTip';

// ingest-api Service의 port를 80, targetPort를 18083으로 둔 경우 요청이 지나는 포트를 따라가는 정적 그림.
// 위: 클러스터 안의 파드가 Service 이름으로 부르면 port 80 → targetPort 18083 → 파드 둘 중 하나.
// 아래: 운영 서버 터미널의 kubectl port-forward는 localhost:18183 → API 서버 → 시작할 때 고른 파드 하나의 18083.
// 색: 부르는 쪽 파랑(--va), Service 보라(--vc), 파드 초록(--vok), port-forward 경로 주황(--vb).

const W = 460;
const H = 296;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const L_X = 8;
const L_W = 104;
const M_X = 160;
const M_W = 126;
const R_X = 340;
const R_W = 112;

function Box({x, y, w, h, lines, color, tip}) {
  const cx = x + w / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 14)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      {lines.map((ln, i) =>
        i === 0 ? (
          <g key={i}>
            <text x={cx} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              {ln}
            </text>
            <TipMark x={cx} y={y + 18} text={ln} size={12} bold dy={3} />
          </g>
        ) : (
          <text key={i} x={cx} y={y + 18 + i * 15} textAnchor="middle" className={s.ts} style={{fontSize: 11}}>
            {ln}
          </text>
        )
      )}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED, dashed = false}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 8 * Math.cos(a);
  const hy = y2 - 8 * Math.sin(a);
  const p1 = `${hx - 4 * Math.sin(a)},${hy + 4 * Math.cos(a)}`;
  const p2 = `${hx + 4 * Math.sin(a)},${hy - 4 * Math.cos(a)}`;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.7} strokeDasharray={dashed ? '5 4' : undefined} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={color} />
    </g>
  );
}

function PortLabel({x, y, text, tip, color = 'var(--ifm-font-color-base)'}) {
  const bw = textWidth(text, 11, true) + 10;
  return (
    <g {...tip}>
      <rect x={x - bw / 2} y={y - 12} width={bw} height={16} rx={4} fill={SURF} pointerEvents="all" />
      <text x={x} y={y} textAnchor="middle" className={s.ts} style={{fill: color, fontWeight: 700, fontSize: 11}}>
        {text}
      </text>
      <TipMark x={x} y={y} text={text} size={11} bold dy={2.5} />
    </g>
  );
}

export default function ServicePortChain() {
  const {tipProps, tipLayer} = useSvgTip();
  const svcY = 34;
  const svcH = 62;
  const podTop = 28;
  const podBot = 126;
  const podH = 60;
  const row2 = 224;
  const boxH = 46;

  return (
    <Viz
      title="port 80 → targetPort 18083 → containerPort 18083"
      caption="위: 클러스터 안의 파드는 Service 이름과 Service의 port(80)로 부르고, Service가 그 요청을 targetPort(18083)로 바꿔 파드 둘 중 하나에 넘깁니다. 파드 안의 gunicorn이 실제로 18083에서 듣고 있어야 연결이 됩니다. 아래: 운영 서버에서 kubectl port-forward svc/ingest-api 18183:80을 쓰면 내 컴퓨터의 18183으로 들어온 연결이 API 서버를 거쳐, 명령을 시작할 때 고른 파드 하나의 18083으로만 갑니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 줄은 다른 파드가 http://ingest-api 로 부른 요청이 Service ingest-api의 port 80으로 들어가 targetPort 18083으로 바뀌어 ingest-api 파드 두 개 중 하나로 가는 모습이다. 아래 줄은 운영 서버 터미널의 localhost:18183 연결이 kubectl과 API 서버를 거쳐 파드 하나의 18083으로만 가는 모습이다."
        >
          <text x={8} y={16} className={s.t} style={{fontWeight: 700}}>
            클러스터 안에서 부를 때
          </text>
          <Box
            x={L_X}
            y={40}
            w={L_W}
            h={boxH}
            lines={['다른 파드', 'http://ingest-api']}
            color="var(--va)"
            tip={tipProps('같은 namespace의 다른 파드입니다. URL에 포트를 적지 않았으므로 HTTP 기본 포트 80으로 Service ingest-api에 연결합니다.')}
          />
          <Box
            x={M_X}
            y={svcY}
            w={M_W}
            h={svcH}
            lines={['Service ingest-api', 'port 80', 'targetPort 18083']}
            color="var(--vc)"
            tip={tipProps('Service ingest-api: port는 부르는 쪽이 쓰는 번호(80), targetPort는 파드에 넘길 때 쓰는 번호(18083)입니다. 두 번호가 같을 필요는 없습니다.')}
          />
          <Box
            x={R_X}
            y={podTop}
            w={R_W}
            h={podH}
            lines={['ingest-api 파드', 'containerPort 18083', 'gunicorn :18083']}
            color="var(--vok)"
            tip={tipProps('ingest-api 파드 하나입니다. containerPort는 이 컨테이너가 쓰는 포트를 적어 두는 칸이고, 실제로 연결을 받는 것은 18083에서 듣고 있는 gunicorn입니다. port-forward 연결은 이 파드로는 가지 않습니다.')}
          />
          <Box
            x={R_X}
            y={podBot}
            w={R_W}
            h={podH}
            lines={['ingest-api 파드', 'containerPort 18083', 'gunicorn :18083']}
            color="var(--vok)"
            tip={tipProps('replicas가 2라면 있는 두 번째 파드입니다. Service는 연결마다 Ready인 파드 중 하나를 고르고, port-forward는 이 파드 하나에 고정됩니다.')}
          />
          <Arrow x1={L_X + L_W} y1={63} x2={M_X - 2} y2={63} />
          <PortLabel x={(L_X + L_W + M_X) / 2} y={56} text="80" tip={tipProps('Service의 port입니다. 부르는 쪽은 ingest-api:80(포트 생략)으로 연결합니다.')} />
          <Arrow x1={M_X + M_W} y1={56} x2={R_X - 2} y2={podTop + podH / 2} color="var(--vc)" />
          <Arrow x1={M_X + M_W} y1={76} x2={R_X - 2} y2={podBot + podH / 2} color="var(--vc)" />
          <PortLabel
            x={313}
            y={118}
            text="18083"
            color="var(--vc)"
            tip={tipProps('targetPort입니다. Service가 고른 파드의 IP와 이 번호로 연결합니다. 파드 안에서 18083을 듣는 프로세스가 없으면 파드가 있어도 연결이 거부됩니다.')}
          />

          <text x={8} y={208} className={s.t} style={{fontWeight: 700}}>
            운영 서버에서 port-forward로 확인할 때
          </text>
          <Box
            x={L_X}
            y={row2}
            w={L_W}
            h={boxH}
            lines={['내 터미널', 'localhost:18183']}
            color="var(--vb)"
            tip={tipProps('kubectl을 쓰는 운영 서버의 터미널입니다. 다른 터미널에서 curl http://localhost:18183/health 처럼 부릅니다. 이 서버는 클러스터 안이 아니라서 ClusterIP나 Service 이름으로는 접근할 수 없습니다.')}
          />
          <Box
            x={M_X}
            y={row2}
            w={M_W}
            h={62}
            lines={['kubectl', 'port-forward 18183:80', '파드 하나에 고정']}
            color="var(--vb)"
            tip={tipProps('kubectl -n rag port-forward svc/ingest-api 18183:80 입니다. 앞 번호는 내 쪽 포트, 뒤 번호는 Service의 port입니다. 시작할 때 Service의 selector로 파드 하나를 고르고 API 서버를 거쳐 그 파드로 터널을 엽니다. Service의 부하 분산은 거치지 않습니다.')}
          />
          <Arrow x1={L_X + L_W} y1={row2 + boxH / 2} x2={M_X - 2} y2={row2 + boxH / 2} color="var(--vb)" />
          <PortLabel
            x={(L_X + L_W + M_X) / 2}
            y={row2 + boxH / 2 - 7}
            text="18183"
            color="var(--vb)"
            tip={tipProps('명령의 앞 번호 18183은 내 컴퓨터(운영 서버)에서 열리는 포트입니다. 이미 쓰는 번호와 겹치지 않게 고릅니다.')}
          />
          <Arrow x1={M_X + M_W} y1={row2 + 10} x2={R_X + 8} y2={podBot + podH + 2} color="var(--vb)" dashed />
          <PortLabel
            x={318}
            y={row2 - 4}
            text="18083"
            color="var(--vb)"
            tip={tipProps('명령의 뒤 번호는 Service의 port(80)입니다. kubectl이 이를 targetPort 18083으로 바꿔, 고른 파드의 18083에 연결합니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
