import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// KV cache 메모리를 요청에 나눠 주는 과정을 token이 도착하는 순서대로 자동 재생한다.
// 메모리는 32칸 = page 8개(page 하나 4 token). 본문의 최대 길이 16 token, A 3 token, B 8 token과 같다.
// 두 방식(page로 붙이기 / 최대 길이 연속 예약)이 같은 사건 순서를 쓰므로 단계를 그대로 두고 방식만 바꿔 비교할 수 있다.
//
// 좌표 설계 (viewBox 460 x 216, 폭이 470 미만이어야 hover 설명이 잘리지 않는다)
//  - 맨 위 줄 y 6~28: 이번 단계의 사건 칩(x 10~160) + 오른쪽에 빈 page 목록(x 172, 기준선 y 21)
//  - 메모리 두 줄: 상자 y 42~66, 이름표 기준선 y 82 / 상자 y 96~120, 이름표 기준선 y 136
//  - page 방식: page 상자 폭 84 = 안쪽 여백 3 + 칸 4개(폭 18, 간격 2) + 여백 3, 상자 사이 간격 12 -> 4*84 + 3*12 = 372, 시작 x 44 (끝 416)
//  - 연속 방식: 한 줄이 16칸짜리 통짜 상자. 칸 피치 20 -> 폭 3+318+3 = 324, 시작 x 68 (끝 392)
//  - 요청 표: A 줄 y 156~178, B 줄 y 182~204. 이름 x 10, 칩 x 26부터 58씩(폭 52, 최대 3개 -> 끝 194), 설명 글자 x 210
//  - 칸은 18 x 18, 상자는 24 높이라 위아래 여백이 3씩이고 줄끼리 겹치지 않는다.

const W = 460;
const H = 216;
const PAGES = 8;
const PSIZE = 4; // page 하나에 담는 token 수
const MAXLEN = 16; // 최대 길이(연속 예약하는 칸 수)
const CW = 18;
const CG = 2;
const PAD = 3;
const PBOX_W = PSIZE * CW + (PSIZE - 1) * CG + 2 * PAD; // 84
const PBOX_GAP = 12;
const PBOX_H = CW + 2 * PAD; // 24
const PAGED_X0 = (W - (4 * PBOX_W + 3 * PBOX_GAP)) / 2; // 44
const CONT_W = MAXLEN * CW + (MAXLEN - 1) * CG + 2 * PAD; // 324
const CONT_X0 = (W - CONT_W) / 2; // 68
const ROW_Y = [42, 96];
const LABEL_DY = 40; // 상자 위쪽에서 이름표 기준선까지
const TBL_Y = {A: 156, B: 182};
const CHIP_H = 22;

const COLOR = {A: 'var(--va)', B: 'var(--vb)'};
const NEUTRAL = 'var(--ifm-color-emphasis-500)';

// 사건 순서. add는 이 단계에 도착한 token 수.
const STEPS = [
  {req: null, add: 0, chip: '준비'},
  {req: 'A', add: 1, chip: 'A · token 1 도착'},
  {req: 'A', add: 2, chip: 'A · token 2, 3 도착'},
  {req: 'B', add: 1, chip: 'B · token 1 도착'},
  {req: 'B', add: 3, chip: 'B · token 2~4 도착'},
  {req: 'B', add: 1, chip: 'B · token 5 도착'},
  {req: 'B', add: 3, chip: 'B · token 6~8 도착'},
  {req: null, add: 0, chip: '11 token 모두 쌓임'},
  {req: 'A', add: 0, end: true, chip: 'A 끝남 · 반납'},
  {req: 'B', add: 1, chip: 'B · token 9 도착'},
];
const LAST = STEPS.length - 1;
const SNAP = 7; // 본문 표와 같은 시점: A 3 token, B 8 token

// mode: 'paged' | 'cont'. 단계 upto까지 사건을 적용한 상태를 돌려준다.
function simulate(mode, upto) {
  const own = Array(PAGES).fill(null); // page 소유자
  const reqs = {
    A: {pages: [], n: 0, ended: false, released: []},
    B: {pages: [], n: 0, ended: false, released: []},
  };
  for (let i = 1; i <= upto; i += 1) {
    const e = STEPS[i];
    if (!e.req) continue;
    const r = reqs[e.req];
    if (e.end) {
      r.released = r.pages.slice();
      r.pages.forEach((p) => {
        own[p] = null;
      });
      r.pages = [];
      r.n = 0;
      r.ended = true;
      continue;
    }
    for (let k = 0; k < e.add; k += 1) {
      if (mode === 'paged') {
        if (r.n === r.pages.length * PSIZE) {
          const p = own.indexOf(null); // 번호가 가장 낮은 빈 page
          own[p] = e.req;
          r.pages.push(p);
        }
      } else if (r.pages.length === 0) {
        const per = MAXLEN / PSIZE; // 구간 하나 = page 4개 분량
        let reg = 0;
        while (reg < PAGES / per - 1 && own[reg * per] !== null) reg += 1; // 가장 앞의 빈 구간
        for (let q = 0; q < per; q += 1) {
          own[reg * per + q] = e.req;
          r.pages.push(reg * per + q);
        }
      }
      r.n += 1;
    }
  }
  const fill = own.map((o, p) => (o ? Math.max(0, Math.min(PSIZE, reqs[o].n - reqs[o].pages.indexOf(p) * PSIZE)) : 0));
  const live = ['A', 'B'].filter((q) => reqs[q].pages.length > 0);
  const cap = own.filter((o) => o).length * PSIZE;
  const used = live.reduce((sum, q) => sum + reqs[q].n, 0);
  const perReq = live.map((q) => ({q, n: reqs[q].n, cap: reqs[q].pages.length * PSIZE}));
  const freePages = own.filter((o) => !o).length;
  const per = MAXLEN / PSIZE;
  let freeRegions = 0;
  for (let reg = 0; reg < PAGES / per; reg += 1) if (own[reg * per] === null) freeRegions += 1;
  return {own, fill, reqs, cap, used, perReq, freePages, freeRegions};
}

const joinNums = (arr) => (arr.length ? arr.join(', ') : '없음');

function caption(mode, i, st) {
  const paged = mode === 'paged';
  const A = st.reqs.A;
  const B = st.reqs.B;
  const pagedSnap = simulate('paged', SNAP);
  const pagedEnd = simulate('paged', LAST);
  const emptyOf = (x) => x.cap - x.used;
  if (paged) {
    switch (i) {
      case 0:
        return '준비: 메모리 32칸을 page 8개(0~7)로 나눠 두었습니다. page 하나는 4 token을 담습니다. 요청이 오기 전이라 모두 비어 있고 빈 page 목록은 0부터 7까지입니다. 실제 서버에서는 두 요청이 동시에 자라지만, 그림은 보기 쉽게 요청 하나씩 차례로 보여 줍니다.';
      case 1:
        return `A의 token 1개가 도착했습니다. A는 아직 page가 없어서 빈 page 중 번호가 가장 낮은 page ${A.pages[0]}을 받습니다. 1칸을 채웠고, 같은 page의 나머지 3칸은 A의 다음 token이 들어올 자리입니다.`;
      case 2:
        return `A의 token 2, 3이 도착해 같은 page ${A.pages[0]}의 다음 칸에 쌓입니다. 칸이 남아 있으니 새 page는 할당하지 않습니다. A는 token ${A.n}개이고 page 4칸 중 ${PSIZE - A.n}칸이 빕니다.`;
      case 3:
        return `B의 token 1개가 도착했습니다. B도 page가 없어서 빈 page 중 번호가 가장 낮은 page ${B.pages[0]}을 받습니다. A의 page와는 별개입니다.`;
      case 4:
        return `B의 token 2~4가 page ${B.pages[0]}을 채워 4칸이 모두 찼습니다. 이 page에는 빈 칸이 없습니다.`;
      case 5:
        return `B의 token 5가 도착했는데 page ${B.pages[0]}이 가득 찼습니다. 그래서 빈 page 중 번호가 가장 낮은 page ${B.pages[1]}를 새로 받고, B의 page 표는 ${joinNums(B.pages)}가 됩니다. 필요한 순간에 page를 하나씩 붙입니다.`;
      case 6:
        return `B의 token 6~8이 page ${B.pages[1]}를 채웠습니다. token ${B.n}개는 page ${B.pages.length}개에 꼭 맞아 B의 빈 칸은 0입니다.`;
      case 7:
        return `A 3 token, B 8 token이 모두 쌓인 상태입니다. 실제 캐시는 ${st.used}칸이고 잡아 둔 칸은 page ${st.cap / PSIZE}개, ${st.cap}칸이라 빈 칸은 ${emptyOf(st)}칸(A의 마지막 page 1칸)뿐입니다. page ${st.freePages}개(${st.freePages * PSIZE}칸)는 아직 비어 있어 다른 요청이 쓸 수 있습니다.`;
      case 8:
        return `A가 끝났습니다. A의 page ${A.released[0]}을 빈 page 목록에 돌려줍니다. 칸을 지우거나 옮기지 않고 page 번호만 반납합니다.`;
      default:
        return `B의 token 9가 도착했는데 page ${B.pages[1]}도 가득 찼습니다. 빈 page 중 번호가 가장 낮은 것은 A가 반납한 page ${B.pages[2]}이라 B가 그 page를 받고, B의 page 표는 ${joinNums(B.pages)} 순서가 됩니다. page는 번호로 찾아가므로 서로 붙어 있지 않아도 됩니다. token ${B.n}개는 page ${B.pages.length}개(${st.cap}칸)에 들어가고 마지막 page 4칸 중 ${emptyOf(st)}칸이 빕니다.`;
    }
  }
  switch (i) {
    case 0:
      return '준비: 같은 메모리 32칸입니다. 요청이 얼마나 길어질지 모르니 요청마다 최대 길이 16 token만큼 연속된 칸을 통째로 예약합니다. 요청이 오기 전이라 모두 비어 있고 16칸짜리 빈 구간이 2개입니다. 실제 서버에서는 두 요청이 동시에 자라지만, 그림은 보기 쉽게 요청 하나씩 차례로 보여 줍니다.';
    case 1:
      return `A의 token 1개가 도착했습니다. A는 최대 길이 16칸을 연속으로 통째로 예약합니다(칸 0~15). 1칸만 채웠는데 16칸이 A의 몫이 되어 ${MAXLEN - A.n}칸이 빕니다.`;
    case 2:
      return `A의 token 2, 3이 예약한 칸에 들어갑니다. A는 token ${A.n}개이고 예약한 ${MAXLEN}칸 중 ${MAXLEN - A.n}칸이 비어 있습니다. 이 칸은 A가 끝날 때까지 다른 요청이 쓰지 못합니다.`;
    case 3:
      return `B의 token 1개가 도착했습니다. B도 최대 길이 16칸을 연속으로 예약합니다(칸 16~31). 이제 메모리 32칸이 모두 예약되었습니다.`;
    case 4:
      return `B의 token 2~4가 예약한 칸에 들어갑니다. B는 token ${B.n}개이고 예약한 ${MAXLEN}칸 중 ${MAXLEN - B.n}칸이 비어 있습니다.`;
    case 5:
      return `B의 token 5가 예약한 칸에 들어갑니다. 예약 안이라 새로 잡을 것은 없지만, 예약은 처음부터 ${MAXLEN}칸이었습니다.`;
    case 6:
      return `B의 token 6~8이 들어가 B는 token ${B.n}개입니다. 예약한 ${MAXLEN}칸 중 ${MAXLEN - B.n}칸이 비어 있습니다.`;
    case 7:
      return `A 3 token, B 8 token이 모두 쌓인 상태입니다. 실제 캐시는 ${st.used}칸인데 예약한 칸은 ${st.cap}칸이라 ${emptyOf(st)}칸(A ${MAXLEN - A.n}, B ${MAXLEN - B.n})이 비어 있습니다. 메모리가 모두 예약되어 새 요청은 둘 중 하나가 끝나야 들어옵니다. 같은 상태에서 page 방식은 빈 칸이 ${emptyOf(pagedSnap)}칸이고 page ${pagedSnap.freePages}개가 남습니다.`;
    case 8:
      return `A가 끝나 칸 0~15를 통째로 반납합니다. 그제야 16칸짜리 빈 구간이 하나 생깁니다.`;
    default:
      return `B의 token 9가 예약한 칸에 들어갑니다. B는 token ${B.n}개이고 예약한 ${MAXLEN}칸 중 ${emptyOf(st)}칸이 비어 있습니다. 같은 token ${B.n}개를 page 방식은 page ${pagedEnd.reqs.B.pages.length}개(${pagedEnd.cap}칸)에 담아 ${emptyOf(pagedEnd)}칸만 비웁니다.`;
  }
}

const STEP_MS = 2800;
const TRANS = 'fill 400ms ease, stroke 400ms ease, stroke-width 400ms ease';

export default function PageAllocAnim() {
  const [mode, setMode] = useState('paged');
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);

  const idx = Math.min(i, LAST);
  const paged = mode === 'paged';
  const st = simulate(mode, idx);
  const prev = idx > 0 ? simulate(mode, idx - 1) : null;
  const ev = STEPS[idx];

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
    const id = setInterval(() => setI((k) => (k >= LAST ? 0 : k + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const trans = still ? 'none' : TRANS;
  const {tipProps, tipLayer} = useSvgTip();

  // hover 설명: page(연속 방식에서는 예약 구간) 하나에 대한 풀이
  const pageTip = (p) => {
    const o = st.own[p];
    if (paged) {
      if (o) return `page ${p}: ${o}가 받은 page입니다. 4칸 중 ${st.fill[p]}칸에 token이 쌓였고 ${PSIZE - st.fill[p]}칸이 비어 있습니다.`;
      if (prev !== null && prev.own[p] !== null) return `page ${p}: 끝난 요청이 돌려준 page입니다. 빈 page 목록으로 돌아가 다른 요청이 받을 수 있습니다.`;
      return `page ${p}: 비어 있는 page입니다. 요청이 새 page가 필요하면 번호가 가장 낮은 빈 page부터 받습니다.`;
    }
    if (o) return `${o}가 최대 길이 ${MAXLEN}칸을 통째로 예약한 구간입니다. 실제 token은 ${st.reqs[o].n}개뿐이고 나머지 ${MAXLEN - st.reqs[o].n}칸은 ${o}가 끝날 때까지 다른 요청이 쓰지 못합니다.`;
    return `비어 있는 ${MAXLEN}칸 구간입니다. 새 요청이 오면 이 구간을 통째로 예약합니다.`;
  };

  // 칸 하나를 그린다. p: page 번호, k: page 안 칸 번호
  const cellXY = (p, k) => {
    const row = Math.floor(p / 4);
    const col = p % 4;
    if (paged) return [PAGED_X0 + col * (PBOX_W + PBOX_GAP) + PAD + k * (CW + CG), ROW_Y[row] + PAD];
    return [CONT_X0 + PAD + (col * PSIZE + k) * (CW + CG), ROW_Y[row] + PAD];
  };

  const cells = [];
  for (let p = 0; p < PAGES; p += 1) {
    const o = st.own[p];
    for (let k = 0; k < PSIZE; k += 1) {
      const [x, y] = cellXY(p, k);
      const used = o !== null && k < st.fill[p];
      const wasUsed = prev !== null && prev.own[p] !== null && k < prev.fill[p];
      const fresh = used && !wasUsed;
      let fillC = 'var(--ifm-background-surface-color)';
      let stroke = 'var(--ifm-color-emphasis-300)';
      if (used) {
        fillC = `color-mix(in srgb, ${COLOR[o]} 55%, var(--ifm-background-surface-color))`;
        stroke = fresh ? 'var(--ifm-font-color-base)' : COLOR[o];
      } else if (o !== null) {
        fillC = 'color-mix(in srgb, var(--vbad) 24%, var(--ifm-background-surface-color))';
        stroke = 'var(--ifm-color-emphasis-400)';
      }
      cells.push(
        <g key={`c${p}-${k}`} {...tipProps(pageTip(p))}>
          <rect x={x} y={y} width={CW} height={CW} rx={3} fill={fillC} stroke={stroke} strokeWidth={fresh ? 2.5 : 1} style={{transition: trans}} />
        </g>,
      );
    }
  }

  // 상자와 이름표
  const boxes = [];
  const freedNow = (p) => prev !== null && prev.own[p] !== null && st.own[p] === null;
  const allocNow = (p) => st.own[p] !== null && (prev === null || prev.own[p] !== st.own[p]);
  if (paged) {
    for (let p = 0; p < PAGES; p += 1) {
      const row = Math.floor(p / 4);
      const col = p % 4;
      const x = PAGED_X0 + col * (PBOX_W + PBOX_GAP);
      const y = ROW_Y[row];
      const o = st.own[p];
      const col2 = o ? COLOR[o] : 'var(--ifm-color-emphasis-400)';
      const label = o ? `page ${p} · ${o}` : freedNow(p) ? `page ${p} · 반납` : `page ${p}`;
      boxes.push(
        <g key={`pb${p}`}>
          <rect x={x} y={y} width={PBOX_W} height={PBOX_H} rx={5} fill="none" stroke={col2} strokeWidth={allocNow(p) ? 3.5 : o ? 1.8 : 1.2} strokeDasharray={o ? 'none' : '4 3'} style={{transition: trans}} />
          <g {...tipProps(pageTip(p))}>
            <text x={x + PBOX_W / 2} y={y + LABEL_DY} textAnchor="middle" className={s.ts} style={{fill: o ? COLOR[o] : 'var(--ifm-color-emphasis-700)', fontWeight: o ? 700 : 400}}>{label}</text>
            <TipMark x={x + PBOX_W / 2} y={y + LABEL_DY} text={label} size={11.5} bold={!!o} dy={2.5} />
          </g>
        </g>,
      );
    }
  } else {
    for (let r = 0; r < 2; r += 1) {
      const p0 = r * 4;
      const o = st.own[p0];
      const y = ROW_Y[r];
      const freed = freedNow(p0);
      const label = o ? `${o} 예약 ${MAXLEN}칸` : freed ? `반납한 구간 ${MAXLEN}칸` : `빈 구간 ${MAXLEN}칸`;
      boxes.push(
        <g key={`rb${r}`}>
          <rect x={CONT_X0} y={y} width={CONT_W} height={PBOX_H} rx={5} fill="none" stroke={o ? COLOR[o] : 'var(--ifm-color-emphasis-400)'} strokeWidth={allocNow(p0) ? 3.5 : o ? 1.8 : 1.2} strokeDasharray={o ? 'none' : '4 3'} style={{transition: trans}} />
          <g {...tipProps(pageTip(p0))}>
            <text x={CONT_X0 + CONT_W / 2} y={y + LABEL_DY} textAnchor="middle" className={s.ts} style={{fill: o ? COLOR[o] : 'var(--ifm-color-emphasis-700)', fontWeight: o ? 700 : 400}}>{label}</text>
            <TipMark x={CONT_X0 + CONT_W / 2} y={y + LABEL_DY} text={label} size={11.5} bold={!!o} dy={2.5} />
          </g>
        </g>,
      );
    }
  }

  // 요청 표
  const rows = ['A', 'B'].map((q) => {
    const r = st.reqs[q];
    const y = TBL_Y[q];
    let chips = [];
    if (paged) {
      chips = r.pages.map((p) => `page ${p}`);
    } else if (r.pages.length > 0) {
      chips = [`칸 ${r.pages[0] * PSIZE}~${r.pages[0] * PSIZE + MAXLEN - 1}`];
    }
    const chipW = paged ? 52 : 70;
    const chipStep = paged ? 58 : 76;
    let info;
    if (r.pages.length > 0) {
      const cap = r.pages.length * PSIZE;
      info = `token ${r.n}개 · 잡은 ${cap}칸 중 ${cap - r.n}칸 빔`;
    } else if (r.ended) {
      const rel = paged ? `page ${r.released.join(', ')}` : `칸 ${r.released[0] * PSIZE}~${r.released[0] * PSIZE + MAXLEN - 1}`;
      info = `끝남 · ${rel} 반납`;
    } else {
      info = '아직 요청이 오지 않음';
    }
    const active = r.pages.length > 0;
    return (
      <g key={`row${q}`}>
        <g {...tipProps(`요청 ${q}: KV cache를 쓰는 요청입니다. 이 줄은 ${q}가 가진 ${paged ? 'page 번호와' : '구간과'} 쌓인 token 수를 보여 줍니다.`)}>
          <rect x={6} y={y} width={18} height={CHIP_H} fill="transparent" pointerEvents="all" />
          <text x={10} y={y + 16} className={s.t} style={{fill: COLOR[q], fontWeight: 700}}>{q}</text>
        </g>
        {chips.map((c, j) => (
          <g key={`chip${q}${j}`} {...tipProps(paged ? `${q}가 받은 page 번호입니다. ${q}의 token은 이 번호의 page들에 순서대로 나뉘어 있고, page가 서로 붙어 있지 않아도 번호로 찾아갑니다.` : `${q}가 예약한 연속 구간입니다. token이 이보다 적어도 구간 전체가 ${q}의 몫입니다.`)}>
            <rect x={26 + j * chipStep} y={y} width={chipW} height={CHIP_H} rx={6} fill={`color-mix(in srgb, ${COLOR[q]} 20%, var(--ifm-background-surface-color))`} stroke={COLOR[q]} strokeWidth={1.5} />
            <text x={26 + j * chipStep + chipW / 2} y={y + 15} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700}}>{c}</text>
          </g>
        ))}
        <text x={210} y={y + 15} className={s.ts} style={{fill: active ? 'var(--ifm-font-color-base)' : 'var(--ifm-color-emphasis-600)'}}>{info}</text>
      </g>
    );
  });

  const freeIds = [];
  st.own.forEach((o, p) => {
    if (!o) freeIds.push(p);
  });
  const freeText = paged
    ? `빈 page: ${freeIds.length ? freeIds.join(' ') : '없음'}`
    : `빈 연속 구간(16칸): ${st.freeRegions ? `${st.freeRegions}개` : '없음'}`;
  const chipColor = ev.req ? COLOR[ev.req] : NEUTRAL;

  const empty = st.cap - st.used;
  const breakdown = st.perReq.length ? ` (${st.perReq.map((x) => `${x.q} ${x.cap - x.n}`).join(', ')})` : '';

  return (
    <Viz
      title="token이 도착할 때 KV cache 칸을 나눠 주는 과정 (PagedAttention)"
      caption="메모리 32칸을 요청에 나눠 주는 과정을 token이 도착하는 순서로 보여 줍니다. 위쪽 버튼으로 page로 붙이는 방식과 최대 길이 16칸을 연속으로 예약하는 방식을 바꿔 가며 같은 단계를 비교해 보세요. 두꺼운 테두리가 이번 단계에 새로 할당하거나 채운 곳입니다."
    >
      <Controls>
        <span className={s.ts}>할당 방식</span>
        <Btn on={paged} onClick={() => setMode('paged')}>page로 붙이기</Btn>
        <Btn on={!paged} onClick={() => setMode('cont')}>최대 길이 연속 예약</Btn>
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, idx - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(LAST, idx + 1)); }}>Next</Btn>
        <span className={s.ts}>{idx + 1} / {STEPS.length}</span>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="KV cache 메모리 32칸을 요청에 나눠 주는 모습. page 방식은 token이 도착할 때마다 필요한 page를 하나씩 받고 요청이 끝나면 page를 반납하며, 연속 예약 방식은 요청마다 최대 길이 16칸을 통째로 예약해 빈 칸이 많이 남음">
        <g {...tipProps('지금 보고 있는 단계의 사건입니다. 이 단계에서 어느 요청의 token이 몇 개 도착했거나 요청이 끝났는지 알려 줍니다.')}>
          <rect x={10} y={6} width={150} height={22} rx={6} fill={`color-mix(in srgb, ${chipColor} 20%, var(--ifm-background-surface-color))`} stroke={chipColor} strokeWidth={2} />
          <text x={85} y={21} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{ev.chip}</text>
        </g>
        <g {...tipProps(paged ? '아직 아무 요청도 쓰지 않는 page의 번호입니다. 새 page가 필요한 요청은 가장 낮은 번호부터 받고, 끝난 요청이 돌려준 page도 여기로 돌아옵니다.' : '16칸이 연속으로 비어 있는 구간의 수입니다. 새 요청이 들어오려면 이런 구간이 하나는 있어야 합니다.')}>
          <rect x={170} y={8} width={W - 176} height={18} fill="transparent" pointerEvents="all" />
          <text x={172} y={21} className={s.ts}>{freeText}</text>
        </g>
        {boxes}
        {cells}
        {rows}
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="잡아 둔 칸" value={`${st.cap}칸`} />
        <Stat label="실제 캐시" value={`${st.used}칸`} />
        <Stat label="빈 칸" value={`${empty}칸${breakdown}`} tone={empty === 0 ? 'good' : paged ? undefined : 'bad'} />
        <Stat
          label={paged ? '남은 메모리' : '새 요청 여유'}
          value={paged ? `빈 page ${st.freePages}개 (${st.freePages * PSIZE}칸)` : `연속 16칸 ${st.freeRegions}개`}
          tone={paged ? 'good' : st.freeRegions === 0 ? 'bad' : undefined}
        />
      </Stats>
      <Note>{caption(mode, idx, st)}</Note>
    </Viz>
  );
}
