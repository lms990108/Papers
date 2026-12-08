import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

const COLORS = ['var(--va)', 'var(--vb)', 'var(--vc)', 'var(--vok)', 'var(--vbad)', 'var(--ifm-color-emphasis-600)'];
const PRESETS = [
  {name: '하나만 아주 김', v: [2, 2, 8, 2, 2, 2]},
  {name: '길이가 제각각', v: [2, 5, 3, 6, 2, 4]},
  {name: '모두 같음', v: [4, 4, 4, 4, 4, 4]},
];
const SLOTS = 3; // 동시에 돌리는 자리 수(고정)

// 가로 좌표(viewBox 단위). 자리 이름은 막대 영역 왼쪽 바깥에 둔다.
const W = 420;
const X0 = 54;
const X1 = 416;
const ROW = 38;

// slots: 동시에 돌리는 칸 수. 반환: lanes[slot] = [{id, from, to}], total
function schedule(lens, slots, continuous) {
  const lanes = Array.from({length: slots}, () => []);
  if (continuous) {
    const free = Array.from({length: slots}, () => 0);
    lens.forEach((len, id) => {
      let best = 0;
      for (let k = 1; k < slots; k += 1) if (free[k] < free[best]) best = k;
      lanes[best].push({id, from: free[best], to: free[best] + len});
      free[best] += len;
    });
    return {lanes, total: Math.max.apply(null, free)};
  }
  let t = 0;
  for (let b = 0; b < lens.length; b += slots) {
    const group = lens.slice(b, b + slots);
    const dur = Math.max.apply(null, group);
    group.forEach((len, j) => lanes[j].push({id: b + j, from: t, to: t + len}));
    t += dur;
  }
  return {lanes, total: t};
}

const TIP_SLOT = '자리는 GPU가 한 회전에 같이 돌리는 칸입니다. 요청 하나가 자리 하나를 쓰고, 이 그림에서는 3개로 고정했습니다.';
const TIP_IDLE = '회색은 놀고 있는 칸입니다. 그 자리에서 이 회전에는 계산하는 요청이 없습니다.';
const TIP_TURN = '회전은 모델을 한 번 통과하는 계산 한 번입니다. 한 칸이 한 회전이고, 요청은 회전마다 token을 하나씩 만듭니다.';

export default function SlotSchedule() {
  const [pi, setPi] = useState(0);
  const [cont, setCont] = useState(false);

  const lens = PRESETS[pi].v;
  const fixed = schedule(lens, SLOTS, false);
  const flow = schedule(lens, SLOTS, true);
  const {lanes, total} = cont ? flow : fixed;
  const work = lens.reduce((a, b) => a + b, 0);
  const util = work / (SLOTS * total);
  // 두 방식을 같은 눈금으로 비교할 수 있게 더 긴 쪽에 맞춘다.
  const cw = (X1 - X0) / Math.max(fixed.total, flow.total);
  const H = SLOTS * ROW + 26;
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="미리 정한 batch와 continuous batching"
      caption="한 칸은 한 회전이고, 가로로 한 회전씩 흐릅니다. 자리는 3개로 고정했고 요청 여섯 개의 출력 길이는 설명용 값입니다. 색 막대가 요청이 자리를 쓰는 회전이고 회색은 놀고 있는 칸입니다. 미리 정한 batch는 가장 긴 요청이 끝날 때까지 짧은 요청의 자리를 붙잡아 두고, continuous batching은 끝난 자리를 다음 회전의 새 요청이 채웁니다."
    >
      <Controls>
        <Btn on={!cont} onClick={() => setCont(false)}>미리 정한 batch</Btn>
        <Btn on={cont} onClick={() => setCont(true)}>continuous batching</Btn>
      </Controls>
      <Controls>
        {PRESETS.map((p, i) => (
          <Btn key={p.name} on={i === pi} onClick={() => setPi(i)}>
            {p.name}
          </Btn>
        ))}
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={`${cont ? 'continuous batching' : '미리 정한 batch'}에서 자리별로 요청이 차지한 회전`}>
        {lanes.map((lane, k) => (
          <g key={k}>
            <g {...tipProps(TIP_SLOT)}>
              <rect x={0} y={k * ROW + 8} width={X0 - 4} height={30} fill="transparent" pointerEvents="all" />
              <text x={0} y={k * ROW + 29} className={s.ts}>자리 {k + 1}</text>
              <TipMark x={0} y={k * ROW + 29} text={`자리 ${k + 1}`} size={11.5} anchor="start" dy={2.5} />
            </g>
            <g {...tipProps(TIP_IDLE)}>
              <rect x={X0} y={k * ROW + 8} width={X1 - X0} height={30} fill="var(--ifm-color-emphasis-200)" rx={4} />
            </g>
            {lane.map((r) => (
              <g key={r.id} {...tipProps(`요청 ${r.id + 1}: 출력이 ${lens[r.id]} token이라 ${lens[r.id]}회전 동안 자리 ${k + 1}을 씁니다(${r.from + 1}~${r.to}회전째).`)}>
                <rect x={X0 + r.from * cw} y={k * ROW + 8} width={Math.max((r.to - r.from) * cw - 2, 1)} height={30} rx={4} fill={COLORS[r.id % COLORS.length]} fillOpacity="0.35" stroke={COLORS[r.id % COLORS.length]} />
                <text x={X0 + ((r.from + r.to) / 2) * cw} y={k * ROW + 29} className={s.ts} textAnchor="middle">요청 {r.id + 1}</text>
              </g>
            ))}
          </g>
        ))}
        <g {...tipProps(TIP_TURN)}>
          <rect x={X1 - 44} y={H - 18} width={46} height={18} fill="transparent" pointerEvents="all" />
          <text x={X1} y={H - 4} className={s.ts} textAnchor="end">회전 →</text>
          <TipMark x={X1} y={H - 4} text="회전" size={11.5} anchor="end" dy={2.5} w={22} />
        </g>
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="모두 끝나는 회전" value={String(total)} />
        <Stat label="일한 칸 / 전체 칸" value={`${work} / ${SLOTS * total}`} />
        <Stat label="자리 사용률" value={fmt(util * 100, 0) + '%'} />
      </Stats>
      <Note>
        {cont
          ? '끝난 요청의 자리는 바로 다음 요청이 받아 갑니다. 뒤의 요청 4~6이 긴 요청이 끝나기를 기다리지 않고 비는 자리에서 먼저 시작합니다.'
          : '요청 1~3이 한 묶음이고 요청 4~6은 이 묶음이 모두 끝나야 시작합니다. 같은 묶음의 짧은 요청은 가장 긴 요청이 끝날 때까지 자리를 비워 둡니다.'}
        {' 요청 길이 세 가지를 번갈아 골라 보세요. 모두 같음에서는 두 방식의 차이가 사라집니다.'}
      </Note>
    </Viz>
  );
}
