import React, {useState} from 'react';
import {Viz, Controls, Btn, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// Strimzi Cluster Operator가 설정 변경 후 노드 6개(controller 0·1·2, broker 3·4·5)를 재시작하는 순서를 한 단계씩 따라가는 그림.
// 규칙(KafkaRoller): controller 먼저, broker 나중. active controller는 controller 중 마지막.
// broker는 내려도 모든 partition의 ISR이 min.insync.replicas(2) 이상일 때만 재시작하고, 아니면 미룬다. 한 번에 하나씩.
// 지켜보는 partition: docs.ingest partition 1, 복제본 broker 3·4·5.
// 노드 상태: O(옛 설정으로 정상), R(재시작 중), C(새 설정으로 떴지만 따라잡는 중), W(미룸), N(새 설정으로 정상).

const W = 460;
const H = 214;

const STEPS = [
  {t: '시작', st: 'OOOOOO', active: 1, isr: [3, 4, 5],
    msg: 'spec.kafka.config에서 재시작이 필요한 값을 바꿨습니다. 노드 6개가 모두 다시 떠야 합니다. Operator는 controller 셋을 먼저, broker 셋을 나중에 처리합니다. 지금 active controller는 1번입니다.'},
  {t: 'controller 0 재시작', st: 'ROOOOO', active: 1, isr: [3, 4, 5],
    msg: '1번은 active controller라 뒤로 미루고 0번부터 재시작합니다. controller 3대 중 2대가 살아 있어 quorum(과반)이 유지되므로 메타데이터 변경도 계속됩니다.'},
  {t: 'controller 2 재시작', st: 'NWROOO', active: 1, isr: [3, 4, 5],
    msg: '0번이 새 설정으로 돌아왔습니다. 다음 차례인 1번은 여전히 active controller라 또 미루고 2번을 재시작합니다.'},
  {t: 'active controller 1 재시작', st: 'NRNOOO', active: 0, isr: [3, 4, 5],
    msg: '남은 controller는 1번뿐이라 이제 재시작합니다. leader 역할은 새 설정의 0번으로 넘어갑니다. active controller를 마지막에 두면 leader 선출이 한 번만 일어납니다.'},
  {t: 'broker 3 재시작', st: 'NNNROO', active: 0, isr: [4, 5],
    msg: 'controller가 모두 끝나 broker 차례입니다. broker 3을 내려도 partition 1의 ISR은 {4, 5}로 2개라 min.insync.replicas 2를 지킵니다. 재시작합니다.'},
  {t: 'broker 4·5는 미룸', st: 'NNNCWW', active: 0, isr: [4, 5],
    msg: 'broker 3이 다시 떠 Ready지만 내려가 있던 동안의 메시지를 아직 복제하는 중이라 ISR 밖입니다. broker 4를 내리면 ISR이 {5} 하나가 되니 미룹니다. broker 5도 같은 이유로 미룹니다. Operator는 잠시 뒤 다시 확인합니다.'},
  {t: 'broker 3이 ISR 복귀, broker 4 재시작', st: 'NNNNRO', active: 0, isr: [3, 5],
    msg: 'broker 3이 따라잡아 ISR이 {3, 4, 5}가 됐습니다. 이제 broker 4를 내려도 ISR이 {3, 5}로 2개라 재시작합니다.'},
  {t: 'broker 5 재시작', st: 'NNNNNR', active: 0, isr: [3, 4],
    msg: 'broker 4도 돌아와 ISR에 들었습니다. 마지막 broker 5를 재시작합니다. ISR은 {3, 4}로 2개입니다.'},
  {t: '끝', st: 'NNNNNN', active: 0, isr: [3, 4, 5],
    msg: '6개 모두 새 설정입니다. 그동안 partition 1의 ISR은 한 번도 2 밑으로 내려가지 않았고, ingest-api의 acks=all 쓰기는 계속 성공했습니다.'},
];

const STATE = {
  O: {label: '옛 설정', color: 'var(--ifm-color-emphasis-600)', dash: undefined, fill: 10, tip: '옛 설정으로 정상 동작 중입니다. 아직 재시작 차례가 오지 않았습니다.'},
  R: {label: '재시작 중', color: 'var(--vbad)', dash: '4 3', fill: 8, tip: '재시작 중: 파드를 지우고 새 설정으로 다시 만드는 중입니다. broker라면 이 동안 ISR에서 빠집니다.'},
  C: {label: '따라잡는 중', color: 'var(--vb)', dash: '4 3', fill: 14, tip: '따라잡는 중: 새 설정으로 떠서 Ready지만, 내려가 있던 동안 쌓인 메시지를 복제하고 있어 아직 ISR 밖입니다.'},
  W: {label: '미룸', color: 'var(--vc)', dash: undefined, fill: 14, tip: '미룸: 지금 재시작하면 안 되는 노드입니다. active controller이거나, 내리면 어떤 partition의 ISR이 min.insync.replicas 밑으로 떨어집니다. 목록 뒤로 보내고 나중에 다시 확인합니다.'},
  N: {label: '새 설정', color: 'var(--va)', dash: undefined, fill: 20, tip: '새 설정으로 다시 떠 정상 동작 중입니다.'},
};

const NODE_X = [10, 82, 154, 244, 316, 388];
const NODE_W = 64;
const NODE_Y = 40;
const NODE_H = 58;
const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

export default function StrimziRollOrder() {
  const [step, setStep] = useState(0);
  const {tipProps, tipLayer} = useSvgTip();
  const last = STEPS.length - 1;
  const cur = STEPS[step];
  const isrOk = cur.isr.length >= 2;

  return (
    <Viz
      title="Strimzi가 노드 6개를 재시작하는 순서"
      caption="controller 0·1·2와 broker 3·4·5가 설정 변경으로 모두 재시작해야 하는 상황입니다. 아래 줄은 docs.ingest partition 1(복제본 broker 3·4·5, min.insync.replicas 2)의 ISR입니다. step을 넘기면 Operator가 active controller를 마지막에 두고, broker는 ISR이 2 밑으로 떨어지지 않을 때만 재시작하는 것을 볼 수 있습니다."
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
          aria-label={`step ${step + 1}: ${cur.t}. 노드 상태는 controller 0, 1, 2와 broker 3, 4, 5 순서로 ${Array.from(cur.st).map((c) => STATE[c].label).join(', ')}. active controller는 ${cur.active}번. partition 1의 ISR은 ${cur.isr.join(', ')}.`}
        >
          <g {...tipProps('controller 노드 풀(roles: controller). KRaft 메타데이터를 관리합니다. 3대 중 과반인 2대가 살아 있어야 합니다.')}>
            <rect x={10} y={10} width={208} height={18} fill="none" pointerEvents="all" />
            <text x={10} y={23} className={s.ts} style={{fontWeight: 700}}>
              controller 풀
            </text>
            <TipMark x={10} y={23} text="controller 풀" size={11.5} bold anchor="start" dy={3} />
          </g>
          <g {...tipProps('broker 노드 풀(roles: broker). topic의 partition 복제본을 저장하고 클라이언트 요청을 받습니다.')}>
            <rect x={244} y={10} width={208} height={18} fill="none" pointerEvents="all" />
            <text x={244} y={23} className={s.ts} style={{fontWeight: 700}}>
              broker 풀
            </text>
            <TipMark x={244} y={23} text="broker 풀" size={11.5} bold anchor="start" dy={3} />
          </g>

          {Array.from(cur.st).map((c, i) => {
            const m = STATE[c];
            const x = NODE_X[i];
            const isCtrl = i < 3;
            const isActive = isCtrl && cur.active === i;
            const name = isCtrl ? `ctrl ${i}` : `broker ${i}`;
            return (
              <g key={i} {...tipProps(`${name}: ${m.tip}${isActive ? ' 지금 active controller(메타데이터 leader)입니다.' : ''}`)}>
                <rect x={x} y={NODE_Y} width={NODE_W} height={NODE_H} rx={7} fill={tint(m.color, m.fill)} stroke={m.color} strokeWidth={1.6} strokeDasharray={m.dash} pointerEvents="all" />
                <text x={x + NODE_W / 2} y={NODE_Y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 11.5}}>
                  {name}
                </text>
                <TipMark x={x + NODE_W / 2} y={NODE_Y + 18} text={name} size={11.5} bold dy={3} />
                <text x={x + NODE_W / 2} y={NODE_Y + 34} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: m.color, fontWeight: 600}}>
                  {m.label}
                </text>
                {isActive ? (
                  <text x={x + NODE_W / 2} y={NODE_Y + 50} textAnchor="middle" className={s.ts} style={{fontSize: 10, fontWeight: 700}}>
                    ★ active
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* partition 1의 ISR */}
          <g {...tipProps('docs.ingest partition 1은 broker 3·4·5에 복제본이 있습니다. 칠해진 칸이 ISR(leader를 따라잡은 복제본)입니다. min.insync.replicas가 2라 ISR이 2개 이상이어야 acks=all 쓰기가 성공합니다.')}>
            <rect x={10} y={116} width={442} height={84} rx={8} fill="none" stroke="var(--ifm-color-emphasis-300)" pointerEvents="all" />
            <text x={20} y={136} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              docs.ingest partition 1의 ISR
            </text>
            <TipMark x={20} y={136} text="docs.ingest partition 1의 ISR" size={11.5} bold anchor="start" dy={3} />
          </g>
          {[3, 4, 5].map((b) => {
            const inIsr = cur.isr.includes(b);
            const x = NODE_X[b];
            return (
              <g key={b}>
                <rect x={x + 6} y={146} width={NODE_W - 12} height={22} rx={4} fill={inIsr ? tint('var(--vok)', 40) : 'none'} stroke={inIsr ? 'var(--vok)' : 'var(--ifm-color-emphasis-400)'} strokeWidth={1.3} strokeDasharray={inIsr ? undefined : '3 3'} />
                <text x={x + NODE_W / 2} y={161} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
                  {inIsr ? `${b} ISR` : `${b} 밖`}
                </text>
              </g>
            );
          })}
          <text x={20} y={161} className={s.ts}>
            복제본 broker 3·4·5
          </text>
          <text x={20} y={188} className={s.ts} style={{fontWeight: 700, fill: isrOk ? 'var(--vok)' : 'var(--vbad)'}}>
            ISR {cur.isr.length}개 {isrOk ? '≥' : '<'} min.insync.replicas 2 → {isrOk ? 'acks=all 쓰기 성공' : '쓰기 실패'}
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
          step {step + 1}/{STEPS.length} · {cur.t}
        </div>
        <div style={{fontSize: '0.85rem', marginTop: 4}}>{cur.msg}</div>
      </div>
    </Viz>
  );
}
