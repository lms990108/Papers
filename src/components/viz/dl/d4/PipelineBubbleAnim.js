import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// pipeline parallelism에서 회전(시간 단계)을 1부터 자동 재생해 칸이 채워지고 쉼(bubble)이 생기는 모습을 보인다.
// 규칙(본문 표와 같음): 회전 r에 k장(0부터)이 처리하는 microbatch 번호는 mb = r - 1 - k 이고,
// 0 <= mb < m 이면 일하고 아니면 쉰다. 회전 수 = m + S - 1, 전체 칸 = S * 회전 수,
// 쉬는 칸 = S * 회전 수 - S * m = S * (S - 1), bubble 비율 = (S - 1) / (m + S - 1).
//
// 좌표 설계 (viewBox 460 x H, H는 장 수에 따라 달라짐. 폭이 470 미만이어야 hover 설명이 잘리지 않는다)
//   왼쪽 라벨 열: x 0..60 ("회전 →", "1장" 등은 x=52에서 오른쪽 정렬).
//   격자: X0 = 60, 열 폭 CW = floor(min(80, 392 / 회전 수)) -> 회전 2개 80, 5개 78, 7개 56. 오른쪽 여백 8 이상.
//   칸 폭 = CW - 4 (최소 52, "batch 4" 글자 약 40px보다 큼), 칸 높이 34, 행 간격 RH = 40, 격자 위 GY = 38.
//   머리글(회전 번호) 기준선 y = 28. 현재 회전 열 강조 사각형은 칸 뒤에 깔고 transform으로 옮긴다.
//   범례 두 줄은 격자 아래 22, 42에 둔다. H = GY + S * RH + 54.

const CASES = [
  {id: 'whole', btn: 'microbatch 1개 (나누지 않음)', S: 2, m: 1},
  {id: 'split', btn: 'microbatch 4개 (나눔)', S: 2, m: 4},
  {id: 'deep', btn: '장 4개 · microbatch 4개', S: 4, m: 4},
];

const COLORS = ['var(--va)', 'var(--vb)', 'var(--vc)', 'var(--vok)'];
const W = 460;
const X0 = 60;
const GY = 38;
const RH = 40;
const CELL_H = 34;
const STEP_MS = 2200;

const r2 = (x) => String(parseFloat(x.toFixed(2)));

function work(S, m, r, k) {
  const mb = r - 1 - k;
  return mb >= 0 && mb < m ? mb : -1;
}

function intro(c) {
  if (c.id === 'whole') {
    return `준비: 장 ${c.S}개가 층을 나눠 맡고 있습니다. 행이 장, 열이 회전이고, 점선 빈 칸이 앞으로 채워질 자리입니다. batch를 쪼개지 않고 통째로(microbatch ${c.m}개) 1장에서 2장으로 흘립니다.`;
  }
  if (c.id === 'split') {
    return `준비: 장 ${c.S}개, 같은 batch를 ${c.m}조각(microbatch ${c.m}개)으로 쪼개 차례로 흘립니다. 행이 장, 열이 회전이고, 점선 빈 칸이 앞으로 채워질 자리입니다. 본문 표와 같은 경우입니다.`;
  }
  return `준비: 장 ${c.S}개, microbatch ${c.m}개입니다. 장이 2개에서 4개로 늘어난 것만 앞의 경우와 다릅니다(본문 퀴즈의 경우). 행이 4개, 열이 7개이고 점선 빈 칸이 앞으로 채워질 자리입니다.`;
}

function roundNote(c, r) {
  const {S, m} = c;
  const works = [];
  const before = [];
  const after = [];
  for (let k = 0; k < S; k += 1) {
    const mb = work(S, m, r, k);
    if (mb >= 0) works.push(`${k + 1}장(batch ${mb + 1})`);
    else if (r - 1 - k < 0) before.push(k + 1);
    else after.push(k + 1);
  }
  let t = `회전 ${r}: `;
  if (works.length > 0) t += `일하는 장은 ${works.join(', ')}입니다. `;
  if (before.length + after.length === 0) {
    t += '모든 장이 일해서 쉬는 칸이 없습니다.';
  } else {
    if (before.length > 0) t += `${before.join(', ')}장은 앞 장에서 넘어온 batch가 아직 없어 쉽니다(빨간 점선). `;
    if (after.length > 0) t += `${after.join(', ')}장은 처리할 batch를 모두 끝내 쉽니다(빨간 점선).`;
  }
  return t.trim();
}

function summary(c, rounds, cells, idle) {
  const ratio = r2(idle / cells);
  let t = `정리: 회전은 m + S − 1 = ${c.m} + ${c.S} − 1 = ${rounds}번이고, 전체 ${cells}칸 중 ${idle}칸이 쉬어 bubble 비율은 ${idle}/${cells} = ${ratio}입니다. 식 (장 수 − 1) / (microbatch 수 + 장 수 − 1) = ${c.S - 1}/${rounds}과 같습니다. `;
  if (c.id === 'whole') {
    t += 'batch를 쪼개지 않아 한 번에 한 장만 일하고, 쉬는 칸이 절반입니다. 위의 \'microbatch 4개\' 버튼으로 같은 장 2개를 비교해 보세요.';
  } else if (c.id === 'split') {
    t += '쉬는 칸은 처음 회전의 2장과 마지막 회전의 1장뿐입니다. microbatch 1개일 때 0.5였던 비율이 0.2로 줄었습니다.';
  } else {
    t += '쉬는 칸은 처음과 끝의 가장자리(6개씩 두 삼각형)에 생깁니다. 장이 2개일 때 0.2였던 비율이 0.43으로 커졌습니다.';
  }
  return t;
}

function Cell({x, y, w, mb, show, now, still}) {
  const isWork = mb >= 0;
  const color = isWork ? COLORS[mb % COLORS.length] : 'var(--vbad)';
  const fill = isWork
    ? `color-mix(in srgb, ${color} 22%, var(--ifm-background-surface-color))`
    : `color-mix(in srgb, ${color} 8%, var(--ifm-background-surface-color))`;
  return (
    <g style={{opacity: show ? 1 : 0, transition: still ? 'none' : 'opacity 500ms ease'}}>
      <rect x={x} y={y} width={w} height={CELL_H} rx={6} fill={fill} stroke={color} strokeWidth={now ? 2.5 : 1.2} strokeDasharray={isWork ? 'none' : '4 3'} />
      <text x={x + w / 2} y={y + CELL_H / 2 + 4.5} textAnchor="middle" className={s.ts} style={{fill: isWork ? 'var(--ifm-font-color-base)' : color, fontWeight: isWork ? 700 : 600}}>
        {isWork ? `batch ${mb + 1}` : '쉼'}
      </text>
    </g>
  );
}

export default function PipelineBubbleAnim() {
  const [ci, setCi] = useState(1);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);

  const c = CASES[ci];
  const {S, m} = c;
  const rounds = m + S - 1;
  const cells = S * rounds;
  const last = rounds; // 단계 0 = 준비, 단계 r = 회전 r까지 표시
  const idx = Math.min(i, last);

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setStill(reduce);
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setI((k) => (k >= last ? 0 : k + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const choose = (n) => {
    setCi(n);
    setI(0);
  };

  // 지금까지 표시한 회전(1..idx)에서 일한 칸과 쉰 칸 수
  let done = 0;
  let idleSoFar = 0;
  for (let r = 1; r <= idx; r += 1) {
    for (let k = 0; k < S; k += 1) {
      if (work(S, m, r, k) >= 0) done += 1;
      else idleSoFar += 1;
    }
  }
  const idleTotal = cells - S * m;
  const atEnd = idx === last;
  const {tipProps, tipLayer} = useSvgTip();

  const CW = Math.floor(Math.min(80, (W - X0 - 8) / rounds));
  const CELL_W = CW - 4;
  const H = GY + S * RH + 54;
  const gridBottom = GY + S * RH;

  let note;
  if (idx === 0) note = intro(c);
  else if (atEnd) note = `${roundNote(c, idx)} ${summary(c, rounds, cells, idleTotal)}`;
  else note = roundNote(c, idx);

  return (
    <Viz
      title="pipeline parallelism: 회전마다 칸이 채워지고 쉼이 생기는 과정"
      caption="행이 장(층 순서), 열이 회전입니다. 색이 같은 칸은 같은 microbatch이고, 빨간 점선 칸 '쉼'이 bubble입니다. 한 회전 동안 장마다 칸 하나를 처리하고, 각 microbatch는 한 회전에 한 장씩 뒤로 넘어갑니다. 칸 개수만 세는 단순한 계산입니다."
    >
      <Controls>
        <span className={s.ts}>batch를 어떻게 흘리나</span>
        {CASES.map((k, n) => (
          <Btn key={k.id} on={ci === n} onClick={() => choose(n)}>{k.btn}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, idx - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, idx + 1)); }}>Next</Btn>
        <span className={s.ts}>{idx + 1} / {last + 1}</span>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="pipeline parallelism에서 장마다 회전 순서대로 microbatch를 처리하며 일하는 칸이 채워지고, 처음 회전의 뒷장과 마지막 회전의 앞장에 쉼(bubble)이 생기는 격자">
        <g {...tipProps('회전은 시간 단계입니다. 한 회전 동안 장마다 microbatch 하나를 처리하고, 각 microbatch는 한 회전에 한 장씩 뒤로 넘어갑니다.')}>
          <rect x={8} y={14} width={46} height={18} fill="transparent" pointerEvents="all" />
          <text x={52} y={28} textAnchor="end" className={s.ts}>회전 →</text>
          <TipMark x={14.5} y={28} text="회전" size={11.5} anchor="start" dy={2.5} />
        </g>
        {Array.from({length: rounds}, (_, r) => (
          <text key={`h${r}`} x={X0 + r * CW + CW / 2} y={28} textAnchor="middle" className={s.ts} style={{fontWeight: r + 1 === idx ? 700 : 400, fill: r + 1 === idx ? 'var(--vbad)' : 'var(--ifm-color-emphasis-700)'}}>
            {r + 1}
          </text>
        ))}
        {Array.from({length: S}, (_, k) => (
          <g key={`l${k}`} {...tipProps(`${k + 1}장: 층을 나눠 맡은 GPU 한 장입니다. microbatch는 1장부터 ${S}장까지 차례로 지나갑니다.`)}>
            <rect x={14} y={GY + k * RH} width={42} height={CELL_H} fill="transparent" pointerEvents="all" />
            <text x={52} y={GY + k * RH + CELL_H / 2 + 4.5} textAnchor="end" className={s.t} style={{fontWeight: 600}}>{k + 1}장</text>
            <TipMark x={52 - 11} y={GY + k * RH + CELL_H / 2 + 4.5} text={`${k + 1}장`} w={22} />
          </g>
        ))}

        <g style={{transform: `translate(${X0 + Math.max(idx - 1, 0) * CW}px, 0px)`, opacity: idx >= 1 ? 1 : 0, transition: still ? 'none' : 'transform 500ms ease, opacity 300ms ease'}}>
          <rect x={0} y={GY - 4} width={CW} height={S * RH + 2} rx={6} fill="var(--ifm-color-emphasis-100)" />
        </g>

        {Array.from({length: S}, (_, k) =>
          Array.from({length: rounds}, (_, r) => {
            const x = X0 + r * CW + 2;
            const y = GY + k * RH;
            const mb = work(S, m, r + 1, k);
            const shown = r + 1 <= idx;
            let cellTip;
            if (!shown) cellTip = `${k + 1}장 · 회전 ${r + 1}: 아직 재생하지 않은 칸입니다. 이 회전이 오면 채워집니다.`;
            else if (mb >= 0) cellTip = `${k + 1}장 · 회전 ${r + 1}: microbatch ${mb + 1}을 처리합니다.${k > 0 ? ' 앞 장이 직전 회전에 끝내고 넘겨 준 것입니다.' : ''}`;
            else if (r - k < 0) cellTip = `${k + 1}장 · 회전 ${r + 1}: 앞 장에서 넘어온 microbatch가 아직 없어서 쉽니다. 파이프가 채워지는 동안 생기는 bubble입니다.`;
            else cellTip = `${k + 1}장 · 회전 ${r + 1}: 처리할 microbatch를 모두 끝내서 쉽니다. 파이프가 비워지는 동안 생기는 bubble입니다.`;
            return (
              <g key={`c${k}-${r}`} {...tipProps(cellTip)}>
                <rect x={x} y={y} width={CELL_W} height={CELL_H} rx={6} fill="none" stroke="var(--ifm-color-emphasis-400)" strokeWidth={1} strokeDasharray="2 3" pointerEvents="all" />
                <Cell x={x} y={y} w={CELL_W} mb={mb} show={shown} now={r + 1 === idx} still={still} />
              </g>
            );
          }),
        )}

        <g {...tipProps('한 회전에 장 하나가 microbatch 하나를 처리하는 칸입니다. 같은 색이 같은 microbatch입니다.')}>
          <rect x={X0} y={gridBottom + 12} width={14} height={14} rx={3} fill={`color-mix(in srgb, ${COLORS[0]} 22%, var(--ifm-background-surface-color))`} stroke={COLORS[0]} strokeWidth={1.2} />
          <text x={X0 + 22} y={gridBottom + 24} className={s.ts}>일하는 칸 (색은 microbatch 번호)</text>
          <TipMark x={X0 + 22} y={gridBottom + 24} text="일하는 칸" size={11.5} anchor="start" dy={2.5} />
        </g>
        <g {...tipProps('bubble은 그 회전에 처리할 microbatch가 없어서 장이 노는 칸입니다. 파이프가 채워지고 비워지는 가장자리에서만 생깁니다.')}>
          <rect x={X0} y={gridBottom + 32} width={14} height={14} rx={3} fill="var(--ifm-background-surface-color)" stroke="var(--vbad)" strokeWidth={1.2} strokeDasharray="3 2" />
          <text x={X0 + 22} y={gridBottom + 44} className={s.ts}>쉼 = bubble (그 회전에 처리할 batch가 없는 칸)</text>
          <TipMark x={X0 + 22} y={gridBottom + 44} text="쉼 = bubble" size={11.5} anchor="start" dy={2.5} />
        </g>
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="회전" value={`${idx} / ${rounds}`} />
        <Stat label="일한 칸" value={`${done} / ${S * m}`} />
        <Stat label="쉰 칸" value={`${idleSoFar} / ${idleTotal}`} tone={idleSoFar > 0 ? 'bad' : undefined} />
        <Stat label="bubble 비율" value={atEnd ? `${idleTotal}/${cells} = ${r2(idleTotal / cells)}` : '끝나면 계산'} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}
