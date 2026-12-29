import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// replicas 4, maxSurge 25%(→1), maxUnavailable 25%(→1)인 Deployment의 롤링 업데이트를 한 단계씩 따라가는 그림.
// 두 경우를 고른다.
//   ok   : 새 이미지가 readiness probe를 통과한다 → 옛 파드 4개가 새 파드 4개로 바뀐다.
//   fail : 새 이미지가 readiness probe를 통과하지 못한다 → step 3에서 멈추고, rollout undo로 되돌린다.
// 파드 상태: R(Ready), S(준비 중), X(readiness 실패), T(종료 중), -(없음).
// 셈: 파드 수 = R + S + X (종료 중은 세지 않음, 공식 문서의 availableReplicas 계산과 같음). Ready 수 = R.
// 실제 컨트롤러는 한 번에 늘리기와 줄이기를 함께 하기도 한다. 그림은 이해를 위해 한 동작씩 나눴다.

const W = 460;
const H = 272;
const SLOT_X0 = 20;
const SLOT_W = 96;
const SLOT_GAP = 12;
const POD_H = 44;
const OLD_LABEL_Y = 66;
const OLD_Y = 74;
const NEW_LABEL_Y = 148;
const NEW_Y = 156;
const GAUGE_Y = 226;

const OLD_TAG = '20261216.092613';
const NEW_TAG = '20261217.101500';
const SURGE_MAX = 5; // 4 + 1
const READY_MIN = 3; // 4 - 1

const OK = [
  {
    t: '시작',
    old: 'RRRR', nw: '----',
    msg: '옛 ReplicaSet이 파드 4개를 Ready로 유지하고 있습니다. 이제 매니페스트의 image tag를 바꿔 kubectl apply를 합니다.',
  },
  {
    t: '새 ReplicaSet을 만들고 새 파드 1개',
    old: 'RRRR', nw: 'S---',
    msg: 'tag가 바뀌어 파드 template이 달라졌으므로 Deployment가 새 ReplicaSet을 만들고 새 파드를 1개 띄웁니다. 파드 수가 5개로 상한에 도달했습니다.',
  },
  {
    t: '옛 파드 1개를 내림',
    old: 'TRRR', nw: 'S---',
    msg: 'Ready가 4개라 하한 3개까지 1개를 내릴 여유가 있습니다. 옛 파드 1개를 종료합니다. 종료 중인 파드는 세지 않으므로 파드 수가 4개로 줄어 자리가 하나 생깁니다.',
  },
  {
    t: '새 파드 1개를 더',
    old: '-RRR', nw: 'SS--',
    msg: '생긴 자리에 새 파드를 하나 더 띄웁니다. 파드 수 5개(상한), Ready 3개(하한)로 두 한도에 모두 도달했습니다. 새 파드가 Ready가 될 때까지 기다립니다.',
  },
  {
    t: '새 파드 2개가 Ready',
    old: '-RRR', nw: 'RR--',
    msg: '새 파드 2개가 readiness probe를 통과했습니다. Ready가 5개가 되어 옛 파드를 2개까지 내릴 여유가 생겼습니다. Service도 이때부터 새 파드에 요청을 보냅니다.',
  },
  {
    t: '옛 파드 2개를 내림',
    old: '-TTR', nw: 'RR--',
    msg: '옛 파드 2개를 종료합니다. Ready 3개로 다시 하한이고 파드 수는 3개입니다.',
  },
  {
    t: '새 파드 2개를 더',
    old: '---R', nw: 'RRSS',
    msg: '빈 두 자리에 새 파드 2개를 띄웁니다. 파드 수 5개(상한)입니다.',
  },
  {
    t: '새 파드 4개가 모두 Ready',
    old: '---R', nw: 'RRRR',
    msg: '나머지 새 파드 2개도 Ready가 됐습니다. Ready가 5개라 마지막 옛 파드를 내릴 수 있습니다.',
  },
  {
    t: '끝',
    old: '---T', nw: 'RRRR',
    msg: '마지막 옛 파드를 종료하면 새 ReplicaSet 4개, 옛 ReplicaSet 0개입니다. 옛 ReplicaSet은 지워지지 않고 0개로 남아 kubectl rollout undo 때 다시 쓰입니다.',
  },
];

const FAIL = [
  OK[0],
  OK[1],
  OK[2],
  OK[3],
  {
    t: '새 파드가 readiness를 통과하지 못함',
    old: '-RRR', nw: 'XX--',
    msg: '새 이미지가 /health에 제대로 응답하지 못해 새 파드 2개가 Ready가 되지 못합니다. Ready는 3개(하한)라 옛 파드를 더 내릴 수 없고, 파드 수는 5개(상한)라 새 파드를 더 만들 수도 없습니다. 요청은 Ready인 옛 파드 3개가 계속 받습니다.',
  },
  {
    t: '진행 기한 초과',
    old: '-RRR', nw: 'XX--',
    msg: 'progressDeadlineSeconds(기본 600초) 동안 진척이 없으면 Deployment가 진행 실패(ProgressDeadlineExceeded)로 표시되고 kubectl rollout status가 오류로 끝납니다. 자동으로 되돌리지는 않아서 이 상태로 계속 머뭅니다.',
  },
  {
    t: 'kubectl rollout undo',
    old: 'SRRR', nw: 'TT--',
    msg: '되돌리면 옛 template이 다시 목표가 됩니다. 옛 ReplicaSet을 4개로 늘리고 Ready가 아닌 새 파드는 내립니다.',
  },
  {
    t: '되돌리기 끝',
    old: 'RRRR', nw: '----',
    msg: '옛 tag의 파드 4개로 돌아왔습니다. 다만 매니페스트 파일에는 아직 새 tag가 적혀 있으니 고치지 않고 다시 apply하면 같은 일이 되풀이됩니다.',
  },
];

const STATE = {
  R: {label: 'Ready', color: 'var(--va)', dash: undefined, op: 1, tip: 'Ready: readiness probe를 통과해 요청을 받는 파드입니다. Service가 이 파드로 요청을 보냅니다.'},
  S: {label: '준비 중', color: 'var(--vb)', dash: '4 3', op: 1, tip: '준비 중: 컨테이너는 떴지만 아직 readiness probe를 통과하지 못한 파드입니다. Ready 수에 들지 않고 Service도 요청을 보내지 않습니다.'},
  X: {label: 'readiness 실패', color: 'var(--vbad)', dash: '4 3', op: 1, tip: 'readiness 실패: 떠 있지만 /health 검사를 계속 통과하지 못하는 파드입니다. Ready 수에 들지 않으므로 옛 파드를 더 내릴 수 없게 막습니다.'},
  T: {label: '종료 중', color: 'var(--ifm-color-emphasis-600)', dash: undefined, op: 0.4, tip: '종료 중: 내리기로 한 파드입니다. 처리 중이던 요청을 마무리하는 동안 잠시 남아 있고, 파드 수와 Ready 수에는 세지 않습니다.'},
};

const slotX = (i) => SLOT_X0 + i * (SLOT_W + SLOT_GAP);
const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function count(step) {
  const all = step.old + step.nw;
  const total = Array.from(all).filter((c) => c === 'R' || c === 'S' || c === 'X').length;
  const ready = Array.from(all).filter((c) => c === 'R').length;
  return {total, ready};
}

function Gauge({x, y, label, n, cells, limit, limitText, color, tip}) {
  const cw = 22;
  const gap = 4;
  return (
    <g {...tip}>
      <rect x={x - 4} y={y - 16} width={cells * (cw + gap) + 8} height={50} fill="none" pointerEvents="all" />
      <text x={x} y={y - 4} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700}}>
        {label} {n}개
      </text>
      <TipMark x={x} y={y - 4} text={`${label} ${n}개`} size={11.5} bold anchor="start" dy={3} />
      {Array.from({length: cells}, (_, i) => (
        <rect
          key={i}
          x={x + i * (cw + gap)}
          y={y + 4}
          width={cw}
          height={12}
          rx={2}
          fill={i < n ? color : 'none'}
          stroke={i < n ? color : 'var(--ifm-color-emphasis-400)'}
          strokeWidth={1}
        />
      ))}
      <line
        x1={x + limit * (cw + gap) - gap / 2}
        y1={y}
        x2={x + limit * (cw + gap) - gap / 2}
        y2={y + 20}
        stroke="var(--ifm-font-color-base)"
        strokeWidth={1.6}
      />
      <text x={x + limit * (cw + gap) + 2} y={y + 30} className={s.ts} style={{fontSize: 10.5}} textAnchor="middle">
        {limitText}
      </text>
    </g>
  );
}

export default function RolloutSteps() {
  const [mode, setMode] = useState('ok');
  const [step, setStep] = useState(0);
  const {tipProps, tipLayer} = useSvgTip();

  const steps = mode === 'ok' ? OK : FAIL;
  const last = steps.length - 1;
  const cur = Math.min(step, last);
  const st = steps[cur];
  const {total, ready} = count(st);

  const choose = (m) => {
    setMode(m);
    setStep(0);
  };

  const row = (states, y, isNew) =>
    Array.from(states).map((c, i) => {
      const x = slotX(i);
      if (c === '-') {
        return (
          <rect
            key={`${isNew}-${i}`}
            x={x}
            y={y}
            width={SLOT_W}
            height={POD_H}
            rx={7}
            fill="none"
            stroke="var(--ifm-color-emphasis-300)"
            strokeDasharray="3 4"
          />
        );
      }
      const m = STATE[c];
      const tag = isNew ? NEW_TAG : OLD_TAG;
      return (
        <g key={`${isNew}-${i}`} opacity={m.op} {...tipProps(`${m.tip} 이미지 tag는 ${tag}입니다.`)}>
          <rect
            x={x}
            y={y}
            width={SLOT_W}
            height={POD_H}
            rx={7}
            fill={tint(m.color, c === 'R' ? 22 : 10)}
            stroke={m.color}
            strokeWidth={1.6}
            strokeDasharray={m.dash}
            pointerEvents="all"
          />
          <text x={x + SLOT_W / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
            {isNew ? '새 파드' : '옛 파드'}
          </text>
          <text x={x + SLOT_W / 2} y={y + 34} textAnchor="middle" className={s.ts} style={{fill: m.color, fontWeight: 600}}>
            {m.label}
          </text>
          <TipMark x={x + SLOT_W / 2} y={y + 34} text={m.label} size={11.5} bold dy={3} />
        </g>
      );
    });

  return (
    <Viz
      title="replicas 4인 Deployment의 롤링 업데이트"
      caption="image tag를 바꿔 apply한 뒤 옛 파드가 새 파드로 바뀌는 순서입니다. maxSurge 25%와 maxUnavailable 25%가 replicas 4에서 각각 1개가 되어, 파드 수는 5개를 넘지 않고 Ready는 3개 밑으로 내려가지 않습니다. 실선 칸은 Ready, 점선 칸은 아직 Ready가 아닌 파드, 흐린 칸은 종료 중인 파드입니다. 실제 컨트롤러는 늘리기와 줄이기를 한 번에 하기도 하지만 두 한도는 언제나 지킵니다."
    >
      <Controls>
        <Btn on={mode === 'ok'} onClick={() => choose('ok')}>새 버전이 정상일 때</Btn>
        <Btn on={mode === 'fail'} onClick={() => choose('fail')}>새 버전이 readiness를 통과하지 못할 때</Btn>
      </Controls>
      <Controls>
        <Btn onClick={() => setStep(0)}>처음</Btn>
        <Btn onClick={() => setStep(Math.max(0, cur - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(Math.min(last, cur + 1))}>Next</Btn>
      </Controls>
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={`롤링 업데이트 step ${cur + 1}: ${st.t}. 옛 ReplicaSet과 새 ReplicaSet의 파드 상태와, 파드 수 ${total}개, Ready ${ready}개를 보여 준다.`}
        >
          <g
            {...tipProps(
              'Deployment ingest-api의 설정입니다. maxSurge는 replicas보다 몇 개 더 띄워도 되는지(올림), maxUnavailable은 replicas보다 Ready가 몇 개 모자라도 되는지(내림)입니다. 4의 25%는 1이라 둘 다 1개입니다.'
            )}
          >
            <rect x={8} y={6} width={W - 16} height={40} rx={8} fill={tint('var(--vc)', 10)} stroke="var(--vc)" strokeWidth={1.3} pointerEvents="all" />
            <text x={W / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              Deployment ingest-api · replicas 4
            </text>
            <TipMark x={W / 2} y={22} text="Deployment ingest-api · replicas 4" size={12.5} bold dy={3} />
            <text x={W / 2} y={38} textAnchor="middle" className={s.ts}>
              maxSurge 25% → 1개 · maxUnavailable 25% → 1개
            </text>
          </g>

          <g {...tipProps(`옛 template(이미지 tag ${OLD_TAG})으로 파드를 만드는 ReplicaSet입니다. 롤링 업데이트 동안 Deployment가 이 ReplicaSet의 파드 수를 줄여 갑니다.`)}>
            <rect x={SLOT_X0} y={OLD_LABEL_Y - 12} width={300} height={16} fill="none" pointerEvents="all" />
            <text x={SLOT_X0} y={OLD_LABEL_Y} className={s.ts} style={{fontWeight: 700}}>
              옛 ReplicaSet · tag {OLD_TAG}
            </text>
            <TipMark x={SLOT_X0} y={OLD_LABEL_Y} text={`옛 ReplicaSet · tag ${OLD_TAG}`} size={11.5} bold anchor="start" dy={3} />
          </g>
          {row(st.old, OLD_Y, false)}

          <g {...tipProps(`새 template(이미지 tag ${NEW_TAG})으로 파드를 만드는 ReplicaSet입니다. apply로 template이 바뀌는 순간 생기고, Deployment가 이 ReplicaSet의 파드 수를 늘려 갑니다.`)}>
            <rect x={SLOT_X0} y={NEW_LABEL_Y - 12} width={300} height={16} fill="none" pointerEvents="all" />
            <text x={SLOT_X0} y={NEW_LABEL_Y} className={s.ts} style={{fontWeight: 700}}>
              {cur === 0 && mode === 'ok' ? '새 ReplicaSet (아직 없음)' : `새 ReplicaSet · tag ${NEW_TAG}`}
            </text>
            <TipMark
              x={SLOT_X0}
              y={NEW_LABEL_Y}
              text={cur === 0 && mode === 'ok' ? '새 ReplicaSet (아직 없음)' : `새 ReplicaSet · tag ${NEW_TAG}`}
              size={11.5}
              bold
              anchor="start"
              dy={3}
            />
          </g>
          {row(st.nw, NEW_Y, true)}

          <Gauge
            x={20}
            y={GAUGE_Y}
            label="파드 수"
            n={total}
            cells={6}
            limit={SURGE_MAX}
            limitText="상한 5"
            color="var(--vc)"
            tip={tipProps('파드 수: Ready이거나 준비 중인 파드를 모두 센 수입니다(종료 중은 빼고). replicas 4 + maxSurge 1 = 5를 넘지 않습니다.')}
          />
          <Gauge
            x={250}
            y={GAUGE_Y}
            label="Ready"
            n={ready}
            cells={6}
            limit={READY_MIN}
            limitText="하한 3"
            color="var(--va)"
            tip={tipProps('Ready: 요청을 받을 수 있는 파드 수입니다. replicas 4 − maxUnavailable 1 = 3 밑으로 내려가지 않게 옛 파드를 내립니다.')}
          />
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
          step {cur + 1} · {st.t}
        </div>
        <div style={{fontSize: '0.82rem', marginTop: 2}}>{st.msg}</div>
      </div>
      <Stats>
        <Stat label="step" value={`${cur + 1} / ${steps.length}`} />
        <Stat label="파드 수 (상한 5)" value={`${total}개`} />
        <Stat label="Ready (하한 3)" value={`${ready}개`} tone={ready < READY_MIN ? 'bad' : undefined} />
      </Stats>
    </Viz>
  );
}
