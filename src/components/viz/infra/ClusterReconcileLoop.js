import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 조정 루프(reconcile loop)를 한 걸음씩 보여 주는 단계형 그림.
// replicas: 3을 적용 -> 컨트롤러가 파드 3개를 만듦 -> 스케줄러가 노드 배정 -> kubelet이 실행
// -> 노드 2 멈춤 -> 5분 뒤 그 노드의 파드가 쫓겨남(2개) -> 컨트롤러가 1개를 더 만듦 -> 배정·실행(다시 3개).
// 색: 지금 일하는 주체를 파랑(--va)으로 강조. 파드 상태: 실행 초록(--vok), 노드 미정·준비 중 주황(--vb), 응답 없음·사라짐 빨강(--vbad).
// 좌표: viewBox 460 x 300. 위 줄(spec, 컨트롤러, status) y 8~62, 스케줄러와 노드 미정 칸 y 92~146, 노드 줄 y 168~290.

const W = 460;
const H = 300;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const ACT = 'var(--va)';
const OK = 'var(--vok)';
const WAIT = 'var(--vb)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TOP_Y = 8;
const TOP_H = 54;
const COL_X = [16, 165, 314];
const COL_W = 130;

const PEND = {x: 16, y: 92, w: 428, h: 54};
const PEND_SLOT_X = [180, 284, 388];

const NODE_Y = 168;
const NODE_H = 122;
const POD_W = 100;
const POD_H = 26;
const podSlotY = (k) => NODE_Y + 40 + k * (POD_H + 8);

// 파드 상태: pend(노드 미정), start(배정됨, 준비 중), run(실행 중), lost(노드 응답 없음), gone(지워짐, 그리지 않음)
const STEPS = [
  {
    actor: 'kubectl',
    title: 'kubectl apply로 원하는 상태를 적음',
    desired: 3,
    seen: 0,
    pods: [],
    msg: 'Deployment 매니페스트를 적용하면 API 서버가 spec.replicas: 3을 저장합니다. 아직 파드는 하나도 없습니다. 원하는 상태는 3, 현재 상태는 0입니다.',
  },
  {
    actor: 'ctrl',
    title: '컨트롤러: 3 − 0 = 3개 부족, 파드 오브젝트 3개를 만듦',
    desired: 3,
    seen: 0,
    pods: [
      {id: 'a', st: 'pend'},
      {id: 'b', st: 'pend'},
      {id: 'c', st: 'pend'},
    ],
    msg: '컨트롤러는 원하는 수와 현재 수를 비교합니다. 3개가 모자라니 API 서버에 파드 오브젝트 3개를 만들어 달라고 요청합니다. 컨트롤러가 직접 컨테이너를 띄우지는 않습니다. 이 파드들은 아직 어느 노드에서 돌지 정해지지 않았습니다.',
  },
  {
    actor: 'sched',
    title: '스케줄러: 노드 미정 파드를 노드에 배정',
    desired: 3,
    seen: 3,
    pods: [
      {id: 'a', st: 'start', node: 0},
      {id: 'b', st: 'start', node: 1},
      {id: 'c', st: 'start', node: 2},
    ],
    msg: '스케줄러는 노드가 정해지지 않은 파드를 찾아 자원이 맞는 노드에 하나씩 배정합니다. 배정은 파드 오브젝트에 노드 이름을 적는 일이고, 실제 실행은 아직입니다.',
  },
  {
    actor: 'kubelet',
    busy: [0, 1, 2],
    title: '각 노드의 kubelet: 이미지를 받아 컨테이너 실행',
    desired: 3,
    seen: 3,
    pods: [
      {id: 'a', st: 'run', node: 0},
      {id: 'b', st: 'run', node: 1},
      {id: 'c', st: 'run', node: 2},
    ],
    msg: '노드마다 도는 kubelet이 자기 노드에 배정된 파드를 보고 이미지를 받아 컨테이너를 띄웁니다. 현재 상태가 3이 되어 원하는 상태와 같아졌습니다. 컨트롤러는 할 일이 없습니다.',
  },
  {
    actor: 'fail',
    title: '노드 2가 멈춤: 그 위의 파드 b는 응답 없음',
    desired: 3,
    seen: 3,
    down: 1,
    pods: [
      {id: 'a', st: 'run', node: 0},
      {id: 'b', st: 'lost', node: 1},
      {id: 'c', st: 'run', node: 2},
    ],
    msg: '노드 2의 kubelet이 보고를 멈춥니다. 쿠버네티스는 노드가 잠깐 끊긴 것일 수도 있어서 기본 설정에서는 5분(300초) 동안 파드 b를 그 노드에 묶어 둔 채 기다립니다. 파드 b가 아직 지워지지 않았으므로 컨트롤러가 세는 수도 3이고, 컨트롤러는 움직이지 않습니다.',
  },
  {
    actor: 'fail',
    title: '5분 뒤 파드 b가 쫓겨남: 현재 2개',
    desired: 3,
    seen: 2,
    down: 1,
    pods: [
      {id: 'a', st: 'run', node: 0},
      {id: 'c', st: 'run', node: 2},
    ],
    msg: '노드가 돌아오지 않으면 파드 b를 노드에서 쫓아내고(eviction) 지웁니다. 이제 원하는 상태는 3, 현재 상태는 2입니다.',
  },
  {
    actor: 'ctrl',
    title: '컨트롤러: 3 − 2 = 1개 부족, 파드 d를 만듦',
    desired: 3,
    seen: 2,
    down: 1,
    pods: [
      {id: 'a', st: 'run', node: 0},
      {id: 'c', st: 'run', node: 2},
      {id: 'd', st: 'pend'},
    ],
    msg: '처음과 같은 비교를 다시 합니다. 누가 시키지 않아도 컨트롤러는 계속 지켜보다가 차이가 생기면 메웁니다. 이번에는 1개가 모자라서 파드 d 하나만 만듭니다.',
  },
  {
    actor: 'kubelet',
    busy: [2],
    title: '스케줄러가 노드 3에 배정, kubelet이 실행: 다시 3개',
    desired: 3,
    seen: 3,
    down: 1,
    pods: [
      {id: 'a', st: 'run', node: 0},
      {id: 'c', st: 'run', node: 2},
      {id: 'd', st: 'run', node: 2},
    ],
    msg: '멈춘 노드 2는 후보에서 빠지고, 스케줄러가 파드 d를 노드 3에 배정하면 노드 3의 kubelet이 띄웁니다. 현재 상태가 다시 3입니다. 사람은 아무것도 하지 않았습니다.',
  },
];

const ACTOR_LABEL = {kubectl: '사용자', ctrl: '컨트롤러', sched: '스케줄러', kubelet: 'kubelet', fail: '장애'};

const POD_COLOR = {pend: WAIT, start: WAIT, run: OK, lost: BAD};
const POD_SUB = {pend: '노드 미정', start: '준비 중', run: '실행 중', lost: '응답 없음'};

export default function ClusterReconcileLoop() {
  const [step, setStep] = useState(0);
  const {tipProps, tipLayer} = useSvgTip();
  const last = STEPS.length - 1;
  const cur = STEPS[step];
  const running = cur.pods.filter((p) => p.st === 'run').length;
  const exist = cur.pods.length;
  const gap = cur.desired - cur.seen;
  const on = (a) => cur.actor === a;

  const pendPods = cur.pods.filter((p) => p.st === 'pend');
  const nodePods = (n) => cur.pods.filter((p) => p.node === n && p.st !== 'pend');

  const topBox = (i, label, sub, active, tip) => (
    <g {...tipProps(tip)}>
      <rect
        x={COL_X[i]}
        y={TOP_Y}
        width={COL_W}
        height={TOP_H}
        rx={8}
        fill={active ? tint(ACT, 18) : tint(MUTED, 5)}
        stroke={active ? ACT : MUTED}
        strokeWidth={active ? 2.4 : 1.2}
        pointerEvents="all"
      />
      <text x={COL_X[i] + COL_W / 2} y={TOP_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={COL_X[i] + COL_W / 2} y={TOP_Y + 20} text={label} bold />
      <text x={COL_X[i] + COL_W / 2} y={TOP_Y + 41} textAnchor="middle" className={s.t} style={{fontSize: 12.5}}>
        {sub}
      </text>
    </g>
  );

  const pod = (p, x, y) => {
    const c = POD_COLOR[p.st];
    return (
      <g key={p.id}>
        <rect x={x - POD_W / 2} y={y} width={POD_W} height={POD_H} rx={13} fill={tint(c, 18)} stroke={c} strokeWidth={1.6} strokeDasharray={p.st === 'lost' || p.st === 'pend' ? '4 3' : undefined} />
        <text x={x} y={y + 17} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fontSize: 10.5, fill: 'var(--ifm-font-color-base)'}}>
          파드 {p.id} · {POD_SUB[p.st]}
        </text>
      </g>
    );
  };

  return (
    <Viz
      title="조정 루프: replicas 3을 지키는 과정"
      caption="위 줄 왼쪽은 사람이 적은 원하는 상태, 오른쪽은 실제로 실행 중인 파드 수이고, 가운데 컨트롤러가 둘을 비교합니다. 파란 테두리가 지금 일하는 주체입니다. 초록은 실행 중, 주황 점선은 노드 미정이거나 준비 중, 빨강 점선은 노드가 응답하지 않는 파드입니다. 노드 수와 파드 이름은 설명을 위한 예입니다."
    >
      <Controls>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>이전 걸음</Btn>
        <Btn onClick={() => setStep(Math.min(last, step + 1))}>다음 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={`조정 루프 ${step + 1}단계: ${cur.title}. 원하는 파드 수 ${cur.desired}, 있는 파드 수 ${exist}, 그중 실행 중 ${running}.`}
        >
          <defs>
            <marker id="crlArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* spec -> 컨트롤러 <- status */}
          <line x1={COL_X[0] + COL_W + 2} y1={TOP_Y + TOP_H / 2} x2={COL_X[1] - 3} y2={TOP_Y + TOP_H / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#crlArrow)" />
          <line x1={COL_X[2] - 2} y1={TOP_Y + TOP_H / 2} x2={COL_X[1] + COL_W + 3} y2={TOP_Y + TOP_H / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#crlArrow)" />

          {topBox(0, '원하는 상태', `spec.replicas: ${cur.desired}`, on('kubectl'), '사람이 매니페스트로 적은 값입니다. kubectl apply를 하면 API 서버가 저장하고, 다시 바꾸기 전까지 그대로 남습니다.')}
          {topBox(1, '컨트롤러', `${cur.desired} − ${cur.seen} = ${gap}`, on('ctrl'), '원하는 상태와 현재 상태를 계속 비교해 차이를 메우는 프로그램입니다. 실행 중인지와 상관없이 지워지지 않은 파드를 셉니다. 파드 수를 맞추는 일은 Deployment와 ReplicaSet 컨트롤러가 나눠 맡습니다.')}
          {topBox(2, '현재 상태', `파드 ${exist}개 · 실행 ${running}`, false, '지금 있는 파드 수와 그중 실제로 실행 중인 수입니다. kubelet이 노드에서 보고한 내용이 status로 모입니다.')}

          {/* 스케줄러와 노드 미정 칸 */}
          <rect x={PEND.x} y={PEND.y} width={PEND.w} height={PEND.h} rx={8} fill="none" stroke={MUTED} strokeWidth={1} strokeDasharray="3 4" />
          <g {...tipProps('노드가 정해지지 않은 파드를 찾아 알맞은 노드에 배정하는 프로그램입니다. 컨테이너를 띄우지는 않고 "어디서 돌지"만 정합니다.')}>
            <rect
              x={PEND.x + 10}
              y={PEND.y + 11}
              width={100}
              height={32}
              rx={7}
              fill={on('sched') ? tint(ACT, 18) : tint(MUTED, 5)}
              stroke={on('sched') ? ACT : MUTED}
              strokeWidth={on('sched') ? 2.4 : 1.2}
              pointerEvents="all"
            />
            <text x={PEND.x + 60} y={PEND.y + 32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              스케줄러
            </text>
            <TipMark x={PEND.x + 60} y={PEND.y + 32} text="스케줄러" bold />
          </g>
          {pendPods.length === 0 ? (
            <text x={290} y={PEND.y + 32} textAnchor="middle" className={s.ts}>
              노드 미정 파드 없음
            </text>
          ) : (
            pendPods.map((p, k) => pod(p, PEND_SLOT_X[k], PEND.y + 14))
          )}

          {/* 노드 셋 */}
          {[0, 1, 2].map((n) => {
            const down = cur.down === n;
            const x = COL_X[n];
            const active = on('kubelet') && (cur.busy || []).includes(n);
            return (
              <g key={n}>
                <g {...tipProps(down ? '멈춘 노드입니다. kubelet이 상태를 보고하지 않습니다. 스케줄러는 새 파드를 이 노드에 배정하지 않습니다.' : '파드가 실제로 도는 서버입니다. 노드마다 kubelet이 있어서 배정된 파드의 컨테이너를 띄우고 상태를 보고합니다.')}>
                  <rect
                    x={x}
                    y={NODE_Y}
                    width={COL_W}
                    height={NODE_H}
                    rx={9}
                    fill={down ? tint(BAD, 8) : active ? tint(ACT, 10) : tint(MUTED, 4)}
                    stroke={down ? BAD : active ? ACT : MUTED}
                    strokeWidth={down || active ? 2.2 : 1.2}
                    pointerEvents="all"
                  />
                  <text x={x + 10} y={NODE_Y + 18} className={s.t} style={{fontWeight: 700}}>
                    노드 {n + 1}
                  </text>
                  <TipMark x={x + 10} y={NODE_Y + 18} text={`노드 ${n + 1}`} bold anchor="start" />
                  <text x={x + COL_W - 10} y={NODE_Y + 18} textAnchor="end" className={s.ts} style={{fill: down ? BAD : undefined, fontWeight: down ? 700 : 400}}>
                    {down ? '멈춤' : 'kubelet'}
                  </text>
                </g>
                {nodePods(n).map((p, k) => pod(p, x + COL_W / 2, podSlotY(k)))}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
      <Stats>
        <Stat label="걸음" value={`${step + 1} / ${STEPS.length}`} />
        <Stat label="일하는 주체" value={ACTOR_LABEL[cur.actor]} />
        <Stat label="컨트롤러가 본 차이" value={`${cur.desired} − ${cur.seen} = ${gap}`} tone={gap === 0 ? 'good' : 'bad'} />
        <Stat label="실행 중" value={`${running} / ${cur.desired}`} tone={running === cur.desired ? 'good' : undefined} />
      </Stats>
      <Note>
        <b>{cur.title}</b>
        <br />
        {cur.msg}
      </Note>
    </Viz>
  );
}
