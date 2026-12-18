import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 롤링 재시작 중 같은 순간을 두 방식으로 비교하는 정적 그림.
// 위: StatefulSet. kafka-2가 다시 떠 Ready지만 아직 따라잡는 중(ISR 밖)인데 readiness만 보고 kafka-1을 내린다 → ISR {0}, 쓰기 실패.
// 아래: Strimzi. kafka-1을 내리면 ISR이 1이 되므로 미루고 기다린다 → ISR {0, 1}, 쓰기 계속.
// 대상: docs.ingest partition 2, 복제본 kafka-0·1·2, min.insync.replicas 2, 프로듀서 acks=all.
// 좌표: viewBox 460 x 300.

const W = 460;
const H = 300;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BX = [16, 164, 312];
const BW = 132;
const BH = 46;

const ST = {
  ok: {color: 'var(--va)', label: '정상 · ISR 안', dash: undefined},
  down: {color: 'var(--vbad)', label: '재시작 중', dash: '4 3'},
  catch: {color: 'var(--vb)', label: 'Ready · 따라잡는 중', dash: '4 3'},
  hold: {color: 'var(--vc)', label: '재시작 미룸 · ISR 안', dash: undefined},
};

function Panel({y, title, titleTip, nodes, isr, ok, verdict, verdictTip, tipProps}) {
  return (
    <g>
      <g {...tipProps(titleTip)}>
        <rect x={8} y={y - 14} width={300} height={18} fill="none" pointerEvents="all" />
        <text x={12} y={y} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
          {title}
        </text>
        <TipMark x={12} y={y} text={title} size={12.5} bold anchor="start" dy={3} />
      </g>
      {nodes.map((n, i) => {
        const m = ST[n.st];
        const x = BX[i];
        const by = y + 12;
        return (
          <g key={n.name} {...tipProps(n.tip)}>
            <rect x={x} y={by} width={BW} height={BH} rx={7} fill={tint(m.color, n.st === 'down' ? 8 : 18)} stroke={m.color} strokeWidth={1.5} strokeDasharray={m.dash} pointerEvents="all" />
            <text x={x + BW / 2} y={by + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              {n.name}
            </text>
            <TipMark x={x + BW / 2} y={by + 19} text={n.name} size={12} bold dy={3} />
            <text x={x + BW / 2} y={by + 36} textAnchor="middle" className={s.ts} style={{fill: m.color, fontWeight: 600}}>
              {m.label}
            </text>
          </g>
        );
      })}
      <g {...tipProps(verdictTip)}>
        <rect x={12} y={y + 64} width={436} height={36} rx={6} fill={tint(ok ? 'var(--vok)' : 'var(--vbad)', 10)} stroke={ok ? 'var(--vok)' : 'var(--vbad)'} strokeWidth={1.2} pointerEvents="all" />
        <text x={22} y={y + 79} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
          partition 2 ISR = {isr}
        </text>
        <TipMark x={22} y={y + 79} text={`partition 2 ISR = ${isr}`} size={11.5} bold anchor="start" dy={3} />
        <text x={22} y={y + 94} className={s.ts} style={{fill: ok ? 'var(--vok)' : 'var(--vbad)', fontWeight: 600}}>
          {verdict}
        </text>
      </g>
    </g>
  );
}

export default function StrimziPlainRoll() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="롤링 재시작 중 같은 순간: StatefulSet과 Strimzi"
      caption="docs.ingest의 partition 2는 kafka-0·1·2에 복제본이 있고 min.insync.replicas가 2입니다. kafka-2를 다시 띄운 직후, 아직 메시지를 따라잡는 중이라 ISR 밖에 있습니다. 위: StatefulSet은 readiness만 보고 kafka-1을 내려 ISR이 하나만 남고 acks=all 쓰기가 실패합니다. 아래: Strimzi는 kafka-1을 내리면 ISR이 2 밑으로 떨어지는 것을 보고 기다립니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="두 패널. 위 StatefulSet 패널에서 kafka-0은 정상, kafka-1은 재시작 중, kafka-2는 Ready지만 따라잡는 중이라 ISR이 kafka-0 하나뿐이고 쓰기가 실패한다. 아래 Strimzi 패널에서 kafka-1은 재시작을 미뤄 ISR이 kafka-0과 kafka-1 둘이고 쓰기가 계속된다."
        >
          <Panel
            y={20}
            title="StatefulSet: readiness만 보고 다음 파드로"
            titleTip="StatefulSet의 RollingUpdate는 번호가 큰 파드부터 하나씩 다시 만들고, 다시 만든 파드가 Ready가 되면 다음 파드로 넘어갑니다. Kafka의 ISR은 보지 않습니다."
            nodes={[
              {name: 'kafka-0', st: 'ok', tip: 'kafka-0: partition 2의 leader이고 최신 상태입니다. 지금 ISR에 남은 유일한 복제본입니다.'},
              {name: 'kafka-1', st: 'down', tip: 'kafka-1: kafka-2가 Ready가 되자 StatefulSet이 바로 내렸습니다. 내려간 동안은 ISR에서 빠집니다.'},
              {name: 'kafka-2', st: 'catch', tip: 'kafka-2: 방금 다시 떠 포트가 열려 readiness probe는 통과했지만, 내려가 있던 동안 쌓인 메시지를 아직 복제하는 중이라 ISR 밖에 있습니다.'},
            ]}
            isr="{kafka-0} → 1개 < min.insync.replicas 2"
            ok={false}
            verdict="ingest-api의 acks=all 쓰기 실패: NOT_ENOUGH_REPLICAS"
            verdictTip="최신 복제본이 하나뿐이라 브로커가 acks=all 쓰기를 거절합니다. ingest-api는 재시도하다 시간 초과를 내고, EAI는 오류 응답을 받습니다."
            tipProps={tipProps}
          />
          <Panel
            y={166}
            title="Strimzi: ISR을 확인하고 다음 파드로"
            titleTip="Strimzi Cluster Operator는 브로커를 내리기 전에 그 브로커가 빠져도 모든 partition의 ISR이 min.insync.replicas 이상 남는지 Admin API로 확인합니다. 아니면 그 파드를 목록 뒤로 미룹니다."
            nodes={[
              {name: 'kafka-0', st: 'ok', tip: 'kafka-0: leader이고 최신 상태입니다.'},
              {name: 'kafka-1', st: 'hold', tip: 'kafka-1: 내리면 ISR이 kafka-0 하나가 되므로 Operator가 재시작을 미뤘습니다. 그대로 ISR에 남아 쓰기를 받아 줍니다.'},
              {name: 'kafka-2', st: 'catch', tip: 'kafka-2: 따라잡는 중입니다. ISR에 돌아오면 Operator가 kafka-1을 재시작합니다.'},
            ]}
            isr="{kafka-0, kafka-1} → 2개 ≥ min.insync.replicas 2"
            ok
            verdict="쓰기 계속. kafka-2가 ISR에 돌아온 뒤 kafka-1 재시작"
            verdictTip="ISR이 둘이라 acks=all 쓰기가 계속 성공합니다. 재시작이 조금 늦어지는 대신 쓰기가 끊기지 않습니다."
            tipProps={tipProps}
          />
          <text x={W - 10} y={H - 6} textAnchor="end" className={s.ts} style={{fontSize: 10.5, fill: MUTED}}>
            acks=all, min.insync.replicas 2 기준
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
