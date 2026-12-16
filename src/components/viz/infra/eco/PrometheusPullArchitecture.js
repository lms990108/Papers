import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// kube-prometheus-stack을 깐 클러스터에서 지표가 흐르는 길을 보여 주는 정적 그림.
// 가운데 Prometheus가 왼쪽 대상들의 /metrics를 30초마다 가져간다(pull). 화살표는 요청 방향.
// 위: Prometheus Operator가 ServiceMonitor를 읽어 scrape 설정을 만든다.
// 오른쪽: Grafana가 PromQL로 묻고, 규칙에 걸린 경보는 Alertmanager를 거쳐 메신저로 간다.
// 색: 우리 앱 파랑(--va), 스택이 깔아 주는 수집기 초록(--vok), Prometheus 주황(--vb), 설정·경보 보라(--vc).

const W = 460;
const H = 360;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, title, sub, color, tip, bold = true}) {
  const cx = x + w / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 12)} stroke={color} strokeWidth={1.4} pointerEvents="all" />
      <text x={cx} y={y + (sub ? 17 : h / 2 + 4)} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 400, fontSize: 12}}>
        {title}
      </text>
      <TipMark x={cx} y={y + (sub ? 17 : h / 2 + 4)} text={title} size={12} bold={bold} dy={3} />
      {sub ? (
        <text x={cx} y={y + 32} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED, dashed = false}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const p1 = `${hx - 3.5 * Math.sin(a)},${hy + 3.5 * Math.cos(a)}`;
  const p2 = `${hx + 3.5 * Math.sin(a)},${hy - 3.5 * Math.cos(a)}`;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? '4 3' : undefined} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={color} />
    </g>
  );
}

const TARGETS = [
  {t: 'ingest-api 파드', sub: ':18083/metrics', c: 'var(--va)', tip: 'ingest-api 파드: 앱 안에서 prometheus_client가 요청 수, 처리 시간, PARTIAL 건수를 세어 /metrics로 내놓습니다. replicas가 2면 파드 두 개가 각각 대상이 됩니다.'},
  {t: 'agent-api 파드', sub: ':18081/metrics', c: 'var(--va)', tip: 'agent-api 파드: 색인 요청 수와 색인 시간을 내놓습니다. ingest-api와 같은 방식으로 ServiceMonitor 하나를 둡니다.'},
  {t: 'node-exporter', sub: '노드마다 1개 :9100', c: 'var(--vok)', tip: 'node-exporter: 노드마다 하나씩 뜨는 DaemonSet입니다. 노드의 CPU, 메모리, 디스크 남은 공간(node_filesystem_avail_bytes) 같은 서버 지표를 내놓습니다.'},
  {t: 'kube-state-metrics', sub: '객체 상태', c: 'var(--vok)', tip: 'kube-state-metrics: API 서버를 지켜보며 Deployment의 사용 가능 파드 수, 파드 재시작 횟수 같은 쿠버네티스 객체의 상태를 지표로 바꿔 내놓습니다. 자원 사용량은 내놓지 않습니다.'},
  {t: 'kubelet (cAdvisor)', sub: '컨테이너 CPU·메모리', c: 'var(--vok)', tip: 'kubelet의 cAdvisor 엔드포인트: 컨테이너별 CPU 사용 시간(container_cpu_usage_seconds_total)과 메모리(container_memory_working_set_bytes)를 내놓습니다.'},
];

export default function PrometheusPullArchitecture() {
  const {tipProps, tipLayer} = useSvgTip();
  const tx = 8;
  const tw = 128;
  const th = 40;
  const ty0 = 96;
  const gap = 52;
  const prom = {x: 186, y: 170, w: 112, h: 66};

  return (
    <Viz
      title="Prometheus가 지표를 가져가는 길 (kube-prometheus-stack)"
      caption="Prometheus는 대상에 접속해 /metrics를 30초마다 가져갑니다(화살표가 요청 방향). 대상 목록은 사람이 IP로 적지 않고, Prometheus Operator가 ServiceMonitor를 읽어 scrape 설정을 만들어 줍니다. 모은 시계열은 Grafana가 PromQL로 읽어 대시보드에 그리고, 경보 규칙에 걸리면 Alertmanager가 묶고 걸러 메신저로 보냅니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽에 scrape 대상 다섯 개(ingest-api 파드, agent-api 파드, node-exporter, kube-state-metrics, kubelet cAdvisor)가 있고, 가운데 Prometheus가 각 대상으로 GET /metrics 화살표를 보낸다. 위쪽 Prometheus Operator가 ServiceMonitor를 읽어 Prometheus에 scrape 설정을 넣는다. 오른쪽 위 Grafana가 PromQL로 Prometheus에 묻고, 오른쪽 아래 Alertmanager가 Prometheus에서 경보를 받아 메신저로 보낸다."
        >
          <text x={tx} y={84} className={s.ts} style={{fontWeight: 700}}>
            scrape 대상
          </text>
          {TARGETS.map((d, i) => (
            <Box key={d.t} x={tx} y={ty0 + i * gap} w={tw} h={th} title={d.t} sub={d.sub} color={d.c} tip={tipProps(d.tip)} />
          ))}
          {TARGETS.map((d, i) => (
            <Arrow key={d.t} x1={prom.x} y1={prom.y + 12 + i * 10.5} x2={tx + tw + 2} y2={ty0 + i * gap + th / 2} color="var(--vb)" />
          ))}
          <g {...tipProps('scrape: Prometheus가 대상의 /metrics에 HTTP GET을 보내 그 순간의 값들을 읽어 가는 일입니다. 대상이 Prometheus로 보내는 것이 아니라 Prometheus가 가져가므로 pull 방식이라고 합니다. 대상이 응답하지 않으면 up 지표가 0이 됩니다.')}>
            <rect x={140} y={128} width={44} height={16} rx={4} fill={SURF} pointerEvents="all" />
            <text x={162} y={140} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: 'var(--vb)', fontWeight: 700}}>
              30초
            </text>
            <TipMark x={162} y={140} text="30초" size={10.5} bold dy={2.5} />
          </g>

          <Box
            x={prom.x}
            y={prom.y}
            w={prom.w}
            h={prom.h}
            title="Prometheus"
            sub="시계열 저장 · 규칙 평가"
            color="var(--vb)"
            tip={tipProps('Prometheus: 가져온 값을 시각과 함께 자기 디스크(TSDB)에 쌓고, 경보 규칙을 주기적으로 계산합니다. kube-prometheus-stack에서는 StatefulSet으로 뜨고 기본 보관 기간은 10일입니다.')}
          />
          <text x={prom.x + prom.w / 2} y={prom.y + 54} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
            StatefulSet, PVC
          </text>

          <Box
            x={168}
            y={12}
            w={148}
            h={46}
            title="Prometheus Operator"
            sub="ServiceMonitor → scrape 설정"
            color="var(--vc)"
            tip={tipProps('Prometheus Operator: ServiceMonitor, PodMonitor, PrometheusRule 같은 CRD를 지켜보다가 Prometheus의 scrape 설정과 규칙 파일을 다시 만들어 넣습니다. 우리는 YAML로 ServiceMonitor만 apply합니다.')}
          />
          <Arrow x1={242} y1={58} x2={242} y2={prom.y - 2} color="var(--vc)" dashed />
          <g {...tipProps('ServiceMonitor: "label app=ingest-api인 Service의 http 포트에서 /metrics를 30초마다 긁어라"를 적은 객체입니다. Operator가 이것을 읽어 Service 뒤의 파드 IP들을 대상 목록에 넣습니다.')}>
            <rect x={148} y={100} width={90} height={18} rx={4} fill={tint('var(--vc)', 10)} stroke="var(--vc)" strokeWidth={1} pointerEvents="all" />
            <text x={193} y={113} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              ServiceMonitor
            </text>
            <TipMark x={193} y={113} text="ServiceMonitor" size={10.5} dy={2.5} />
          </g>

          <Box
            x={344}
            y={96}
            w={108}
            h={46}
            title="Grafana"
            sub="대시보드"
            color="var(--va)"
            tip={tipProps('Grafana: Prometheus에 PromQL로 물어 받은 결과를 그래프로 그립니다. 데이터를 직접 저장하지 않고, 화면을 열 때마다 Prometheus에 다시 묻습니다.')}
          />
          <Arrow x1={398} y1={142} x2={prom.x + prom.w + 2} y2={prom.y + 16} color="var(--va)" />
          <text x={356} y={170} className={s.ts} style={{fontSize: 10.5}}>
            PromQL
          </text>

          <Box
            x={344}
            y={252}
            w={108}
            h={46}
            title="Alertmanager"
            sub="묶기 · 거르기 · 보내기"
            color="var(--vc)"
            tip={tipProps('Alertmanager: Prometheus가 보낸 경보를 label로 묶고, 같은 경보를 반복해 보내지 않으며, team·severity 같은 label에 따라 받을 곳을 고릅니다.')}
          />
          <Arrow x1={prom.x + prom.w} y1={prom.y + 52} x2={344} y2={266} color="var(--vc)" />
          <text x={304} y={262} className={s.ts} style={{fontSize: 10.5}}>
            경보
          </text>
          <Arrow x1={398} y1={298} x2={398} y2={326} color="var(--vc)" />
          <text x={398} y={342} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            메신저 · 메일 · 호출
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
