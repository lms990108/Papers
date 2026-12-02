import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';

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

  return (
    <Viz
      title="배치를 미리 정해 두는 방식과 continuous batching"
      caption="한 칸은 한 회전이고, 가로로 한 회전씩 흐릅니다. 자리는 3개로 고정했고 요청 여섯 개의 출력 길이는 설명용 값입니다. 색 막대가 요청이 자리를 쓰는 회전이고 회색은 놀고 있는 칸입니다. 미리 정한 배치는 가장 긴 요청이 끝날 때까지 짧은 요청의 자리를 붙잡아 두고, continuous batching은 끝난 자리를 다음 회전의 새 요청이 채웁니다."
    >
      <Controls>
        <Btn on={!cont} onClick={() => setCont(false)}>미리 정한 배치</Btn>
        <Btn on={cont} onClick={() => setCont(true)}>continuous batching</Btn>
      </Controls>
      <Controls>
        {PRESETS.map((p, i) => (
          <Btn key={p.name} on={i === pi} onClick={() => setPi(i)}>
            {p.name}
          </Btn>
        ))}
      </Controls>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={`${cont ? 'continuous batching' : '미리 정한 배치'}에서 자리별로 요청이 차지한 회전`}>
        {lanes.map((lane, k) => (
          <g key={k}>
            <text x={0} y={k * ROW + 29} className={s.ts}>자리 {k + 1}</text>
            <rect x={X0} y={k * ROW + 8} width={X1 - X0} height={30} fill="var(--ifm-color-emphasis-200)" rx={4} />
            {lane.map((r) => (
              <g key={r.id}>
                <rect x={X0 + r.from * cw} y={k * ROW + 8} width={Math.max((r.to - r.from) * cw - 2, 1)} height={30} rx={4} fill={COLORS[r.id % COLORS.length]} fillOpacity="0.35" stroke={COLORS[r.id % COLORS.length]} />
                <text x={X0 + ((r.from + r.to) / 2) * cw} y={k * ROW + 29} className={s.ts} textAnchor="middle">요청 {r.id + 1}</text>
              </g>
            ))}
          </g>
        ))}
        <text x={X1} y={H - 4} className={s.ts} textAnchor="end">회전 →</text>
      </svg>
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
