import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 큐가 밀렸다가 비는 동안 파드 층(KEDA/HPA)과 노드 층(Karpenter)이 차례로 움직이는 과정을 한 단계씩 따라가는 그림.
// 노드 하나에 파드 4개가 들어간다고 단순화했다. 칸 상태:
//   i: ingest-api, a: agent-api, w: index-worker Running, s: index-worker 준비 중(이미지 받는 중), -: 빈 칸
// pending: 스케줄되지 못한 index-worker 수. nodeC: 'none' | 'launch'(인스턴스 생성 중) | 'ready' | 'drain'(비우고 지우는 중)
// 숫자: lagThreshold 100, pollingInterval 30초, cooldownPeriod 300초, 파티션 12개.

const W = 460;
const H = 300;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const STEPS = [
  {
    t: '평소',
    lag: 150, want: 2, A: 'iww-', B: 'a---', pending: 0, nodeC: 'none',
    msg: '토픽 lag가 150개입니다. KEDA가 30초마다 lag를 읽고 HPA가 150 ÷ 100을 올림해 index-worker 2개를 유지합니다. 노드는 A, B 두 대입니다.',
  },
  {
    t: '아침에 요청이 몰림',
    lag: 1000, want: 10, A: 'iww-', B: 'a---', pending: 0, nodeC: 'none',
    msg: 'ingest-api가 받은 요청이 토픽에 쌓여 lag가 1,000이 됐습니다. 다음 polling에서 HPA가 1,000 ÷ 100 = 10을 계산해 Deployment의 replicas를 10으로 바꿉니다. 파드 8개가 새로 만들어집니다.',
  },
  {
    t: '스케줄러가 자리를 찾음',
    lag: 1000, want: 10, A: 'iwww', B: 'awww', pending: 4, nodeC: 'none',
    msg: '스케줄러가 빈 칸 4개에 파드 4개를 놓습니다. 나머지 4개는 요청한 CPU를 받아 줄 노드가 없어 Pending이 되고, 이벤트에 FailedScheduling(Insufficient cpu)이 찍힙니다. 파드 층은 할 일을 다 했고 여기서부터는 노드 층의 일입니다.',
  },
  {
    t: 'Karpenter가 노드를 주문',
    lag: 1000, want: 10, A: 'iwww', B: 'awww', pending: 4, nodeC: 'launch',
    msg: 'Karpenter가 스케줄되지 못한 파드 4개를 모아 요청 합계와 nodeSelector, toleration을 봅니다. NodePool이 허용하는 인스턴스 종류 가운데 4개가 다 들어가는 싼 것을 골라 NodeClaim을 만들고 클라우드에 인스턴스를 요청합니다. Cluster Autoscaler였다면 미리 정한 노드 그룹 하나의 대수를 1 늘립니다.',
  },
  {
    t: '노드 C가 클러스터에 합류',
    lag: 1000, want: 10, A: 'iwww', B: 'awww', pending: 4, nodeC: 'ready',
    msg: '인스턴스가 부팅되고 kubelet이 API 서버에 노드로 등록합니다. 노드가 Ready가 될 때까지 Pending 파드는 기다립니다. 주문부터 여기까지 인스턴스 종류와 이미지에 따라 수십 초에서 몇 분이 걸려서, 파드 층보다 반응이 느립니다.',
  },
  {
    t: 'Pending 파드가 노드 C로',
    lag: 1000, want: 10, A: 'iwww', B: 'awww', pending: 0, nodeC: 'ready', C: 'ssss',
    msg: '스케줄러가 Pending 파드 4개를 노드 C에 놓습니다. 새 노드에는 이미지가 없어서 받는 시간이 더 걸립니다. readiness probe를 통과하면 Running이 되고 메시지를 꺼내 가기 시작합니다.',
  },
  {
    t: '10개가 lag를 줄임',
    lag: 40, want: 1, A: 'iwww', B: 'awww', pending: 0, nodeC: 'ready', C: 'wwww',
    msg: '10개가 함께 처리해 lag가 40까지 내려왔습니다. HPA는 1개면 된다고 계산하지만 축소는 바로 하지 않습니다. 기본 안정화 시간(5분) 동안 나온 계산값 가운데 가장 큰 값을 쓰기 때문에 잠시 뒤에 줄어듭니다.',
  },
  {
    t: 'lag 0, 파드 0개',
    lag: 0, want: 0, A: 'i---', B: 'a---', pending: 0, nodeC: 'ready', C: '----',
    msg: 'HPA가 1개까지 줄였고, lag가 activation 기준 아래로 내려간 뒤 cooldownPeriod(300초)가 지나자 KEDA가 마지막 1개도 내려 0개가 됐습니다. 노드 C는 비었습니다.',
  },
  {
    t: '빈 노드를 정리 (consolidation)',
    lag: 0, want: 0, A: 'i---', B: 'a---', pending: 0, nodeC: 'drain', C: '----',
    msg: 'Karpenter가 노드 C가 빈 것을 보고 지웁니다. A와 B도 파드가 하나씩뿐이라 WhenEmptyOrUnderutilized 정책이면 한쪽 파드를 옮기고 노드를 하나 더 줄일 수 있는지도 계산합니다. 이때 파드를 내보내는 것은 Eviction API라서 PodDisruptionBudget을 지킵니다.',
  },
];

const SLOT_W = 28;
const SLOT_H = 22;
const NODE_W = 136;
const NODE_H = 70;
const NODE_Y = 196;
const NODE_X = [16, 162, 308];

const SLOT = {
  i: {label: 'in', color: MUTED, dash: undefined, tip: 'ingest-api 파드: 외부 요청을 받는 API입니다. 오토스케일과 관계없이 계속 떠 있습니다.'},
  a: {label: 'ag', color: MUTED, dash: undefined, tip: 'agent-api 파드: 색인 API입니다. 오토스케일과 관계없이 계속 떠 있습니다.'},
  w: {label: 'w', color: 'var(--va)', dash: undefined, tip: 'index-worker 파드(Running): 토픽에서 메시지를 꺼내 처리합니다.'},
  s: {label: 'w', color: 'var(--va)', dash: '3 3', tip: 'index-worker 파드(준비 중): 노드에 놓였지만 이미지를 받고 readiness probe를 기다리는 중입니다.'},
};

export default function KedaKarpenterPendingFlow() {
  const [step, setStep] = useState(0);
  const {tipProps, tipLayer} = useSvgTip();
  const last = STEPS.length - 1;
  const st = STEPS[step];
  const running = Array.from(st.A + st.B + (st.C || '')).filter((c) => c === 'w' || c === 's').length;
  const nodeCount = st.nodeC === 'ready' ? 3 : 2;

  const slots = (str, x) =>
    Array.from(str).map((c, i) => {
      const sx = x + 8 + i * 31;
      const sy = NODE_Y + 30;
      if (c === '-') {
        return <rect key={i} x={sx} y={sy} width={SLOT_W} height={SLOT_H} rx={4} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeDasharray="2 3" />;
      }
      const m = SLOT[c];
      return (
        <g key={i} {...tipProps(m.tip)}>
          <rect x={sx} y={sy} width={SLOT_W} height={SLOT_H} rx={4} fill={tint(m.color, 22)} stroke={m.color} strokeWidth={1.4} strokeDasharray={m.dash} pointerEvents="all" />
          <text x={sx + SLOT_W / 2} y={sy + 15} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: 'var(--ifm-font-color-base)'}}>
            {m.label}
          </text>
        </g>
      );
    });

  const nodeBox = (name, x, str, state) => {
    const ghost = state === 'none';
    const launching = state === 'launch';
    const draining = state === 'drain';
    const color = ghost || launching || draining ? 'var(--vc)' : MUTED;
    const sub = ghost ? '아직 없음' : launching ? '인스턴스 생성 중' : draining ? '비우고 삭제' : 'Ready';
    const tip = ghost
      ? '노드 C 자리: 아직 노드가 없습니다.'
      : launching
      ? '노드 C: Karpenter가 NodeClaim을 만들고 클라우드에 인스턴스를 요청했습니다. 아직 클러스터의 노드로 등록되지 않았습니다.'
      : draining
      ? '노드 C: 비어 있어서 Karpenter가 지우는 중입니다. 인스턴스가 사라지면 비용도 멈춥니다.'
      : `${name}: 클러스터에 등록된 Ready 노드입니다. 파드 4개가 들어간다고 단순화했습니다.`;
    return (
      <g>
        <g {...tipProps(tip)} opacity={draining ? 0.55 : 1}>
          <rect
            x={x}
            y={NODE_Y}
            width={NODE_W}
            height={NODE_H}
            rx={8}
            fill={tint(color, ghost ? 3 : 8)}
            stroke={color}
            strokeWidth={1.5}
            strokeDasharray={ghost || launching || draining ? '5 4' : undefined}
            pointerEvents="all"
          />
          <text x={x + 8} y={NODE_Y + 18} className={s.t} style={{fontWeight: 700, fontSize: 12}}>
            {name}
          </text>
          <TipMark x={x + 8} y={NODE_Y + 18} text={name} size={12} bold anchor="start" dy={3} />
          <text x={x + NODE_W - 8} y={NODE_Y + 18} textAnchor="end" className={s.ts} style={{fontSize: 10.5, fill: color}}>
            {sub}
          </text>
        </g>
        {str ? slots(str, x) : null}
      </g>
    );
  };

  return (
    <Viz
      title="lag가 몰렸다가 빠지는 동안 두 층이 움직이는 순서"
      caption="index-worker는 ScaledObject(lagThreshold 100, minReplicaCount 0, maxReplicaCount 12)로, 노드는 Karpenter NodePool로 늘고 줄어듭니다. 파드 층은 30초 안에 반응하지만 노드 층은 인스턴스가 뜨는 시간만큼 늦습니다. 노드 하나에 파드 4개가 들어간다고 단순화했습니다."
    >
      <Controls>
        <Btn onClick={() => setStep(0)}>처음</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(Math.min(last, step + 1))}>Next</Btn>
      </Controls>
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={`step ${step + 1}: ${st.t}. lag ${st.lag}, 원하는 index-worker ${st.want}개, Pending ${st.pending}개, 노드 ${nodeCount}대.`}
        >
          <text x={16} y={18} className={s.ts} style={{fontWeight: 700}}>
            파드 층
          </text>
          <g {...tipProps('토픽 rag-ingest에 아직 처리되지 않은 메시지 수(consumer lag)입니다. KEDA가 pollingInterval(30초)마다 읽습니다.')}>
            <rect x={16} y={28} width={128} height={46} rx={8} fill={tint(MUTED, 10)} stroke={MUTED} strokeWidth={1.4} pointerEvents="all" />
            <text x={80} y={47} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              토픽 lag
            </text>
            <TipMark x={80} y={47} text="토픽 lag" size={11.5} bold dy={3} />
            <text x={80} y={66} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              {st.lag.toLocaleString('en-US')}
            </text>
          </g>
          <g {...tipProps('KEDA가 만든 HPA(keda-hpa-index-worker)가 lag ÷ 100을 올림해 원하는 파드 수를 정합니다. 0과 1 사이는 KEDA가 직접 맡습니다.')}>
            <rect x={160} y={28} width={128} height={46} rx={8} fill={tint('var(--va)', 12)} stroke="var(--va)" strokeWidth={1.4} pointerEvents="all" />
            <text x={224} y={47} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              KEDA → HPA
            </text>
            <TipMark x={224} y={47} text="KEDA → HPA" size={11.5} bold dy={3} />
            <text x={224} y={66} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              원하는 수 {st.want}
            </text>
          </g>
          <g {...tipProps('Pending: 만들어졌지만 들어갈 노드가 없어 스케줄되지 못한 index-worker 수입니다. 노드 층 오토스케일러는 이 파드들을 보고 움직입니다.')}>
            <rect
              x={304}
              y={28}
              width={140}
              height={46}
              rx={8}
              fill={tint('var(--vb)', st.pending ? 14 : 4)}
              stroke="var(--vb)"
              strokeWidth={1.4}
              strokeDasharray="5 4"
              pointerEvents="all"
            />
            <text x={374} y={47} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              Pending
            </text>
            <TipMark x={374} y={47} text="Pending" size={11.5} bold dy={3} />
            {Array.from({length: st.pending}, (_, i) => (
              <rect key={i} x={318 + i * 29} y={54} width={24} height={14} rx={3} fill="none" stroke="var(--vb)" strokeDasharray="3 2" />
            ))}
            {st.pending === 0 ? (
              <text x={374} y={66} textAnchor="middle" className={s.ts}>
                0개
              </text>
            ) : null}
          </g>

          <line x1={16} y1={100} x2={W - 16} y2={100} stroke="var(--ifm-color-emphasis-300)" strokeDasharray="4 4" />
          <text x={16} y={124} className={s.ts} style={{fontWeight: 700}}>
            노드 층
          </text>
          <g {...tipProps('Karpenter: 스케줄되지 못한 파드를 보고 노드를 만들고, 비거나 덜 쓰이는 노드를 지웁니다. NodePool이 허용하는 범위 안에서 인스턴스 종류를 고릅니다.')}>
            <rect x={16} y={134} width={428} height={40} rx={8} fill={tint('var(--vc)', st.nodeC === 'launch' || st.nodeC === 'drain' ? 16 : 6)} stroke="var(--vc)" strokeWidth={1.4} pointerEvents="all" />
            <text x={230} y={152} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              Karpenter (NodePool default)
            </text>
            <TipMark x={230} y={152} text="Karpenter (NodePool default)" size={11.5} bold dy={3} />
            <text x={230} y={167} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              {st.nodeC === 'launch'
                ? 'Pending 4개 → NodeClaim 1개 → 인스턴스 요청'
                : st.nodeC === 'drain'
                ? '빈 노드 C → 삭제'
                : st.pending
                ? 'Pending 파드 감지'
                : '할 일 없음'}
            </text>
          </g>

          {nodeBox('노드 A', NODE_X[0], st.A, 'ready')}
          {nodeBox('노드 B', NODE_X[1], st.B, 'ready')}
          {nodeBox('노드 C', NODE_X[2], st.nodeC === 'ready' || st.nodeC === 'drain' ? st.C || '----' : null, st.nodeC)}

          <text x={W / 2} y={288} textAnchor="middle" className={s.ts}>
            w: index-worker · in: ingest-api · ag: agent-api
          </text>
        </svg>
        {tipLayer}
      </div>
      <div
        aria-live="polite"
        style={{
          marginTop: 8,
          padding: '8px 10px',
          border: '1px solid var(--ifm-color-emphasis-300)',
          borderRadius: 8,
          background: 'color-mix(in srgb, var(--ifm-color-emphasis-200) 35%, transparent)',
        }}
      >
        <div style={{fontSize: '0.85rem', fontWeight: 700}}>
          step {step + 1} · {st.t}
        </div>
        <div style={{fontSize: '0.82rem', marginTop: 2}}>{st.msg}</div>
      </div>
      <Stats>
        <Stat label="step" value={`${step + 1} / ${STEPS.length}`} />
        <Stat label="index-worker (뜬 것 / 원하는 수)" value={`${running} / ${st.want}`} />
        <Stat label="Pending" value={`${st.pending}개`} tone={st.pending ? 'bad' : undefined} />
        <Stat label="노드" value={`${nodeCount}대`} />
      </Stats>
    </Viz>
  );
}
