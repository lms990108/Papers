import React, {useEffect, useRef, useState} from 'react';
import {Viz, Controls, Btn, Note, fmt, styles as s} from '../../Viz';
import {dot, trim} from './util';
import {useSvgTip, TipMark} from '../../SvgTip';

// query, key, value가 표 안에서 곱해지고 섞여 출력이 되는 과정을 자동으로 재생한다.
// 2D 표가 기본이고, '입체로 보기'를 누르면 같은 계산을 겹쳐 쌓은 표(n×n×d 상자)로 보여 준다.
//   variant="two"   : 입체 보기 있음. token 둘(오늘, 날씨), 가중치 = 단위행렬. 어텐션 페이지의 본문 예.
//   variant="three" : 입체 보기 없음(평면만). token 셋(오늘, 날씨, 좋다), query 첫 칸 2배, value 둘째 칸 2배. 셀프 어텐션 페이지의 점수 표.
// 색: query 주황(--vb), key 파랑(--va), value 보라(--vc), 출력 초록(--vok).

const D = 2; // 벡터의 칸 수
const CQ = 'var(--vb)';
const CK = 'var(--va)';
const CV = 'var(--vc)';
const CY = 'var(--vok)';
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const STEP_MS = 3400;

const CFG = {
  two: {
    title: '어텐션을 표로 따라가기 (token 둘)',
    caption: '표의 숫자는 본문의 예와 같습니다. 이 예는 query, key, value가 모두 입력과 같습니다. 주황은 query, 파랑은 key, 보라는 value, 초록은 출력입니다.',
    toks: [{t: '오늘', x: [1, 0]}, {t: '날씨', x: [0, 1]}],
    wq: [1, 1],
    wv: [1, 1],
    focus: 0,
    mask: false,
    cube: true,
  },
  three: {
    title: '셀프 어텐션을 표로 따라가기 (token 셋)',
    caption: '표의 숫자는 본문의 점수 표와 같습니다. query는 입력의 첫 칸을 2배, value는 둘째 칸을 2배로 키운 설명용 값입니다. 주황은 query, 파랑은 key, 보라는 value, 초록은 출력입니다.',
    toks: [{t: '오늘', x: [1, 0]}, {t: '날씨', x: [0, 1]}, {t: '좋다', x: [1, 1]}],
    wq: [2, 1],
    wv: [1, 2],
    focus: 1,
    mask: true,
    cube: false,
  },
};

const STAGES = [
  {id: 'qkv', label: '입력'},
  {id: 'dot', label: 'query·key 곱'},
  {id: 'scale', label: '÷√d'},
  {id: 'mask', label: '뒤 가림'},
  {id: 'soft', label: '소프트맥스'},
  {id: 'mix', label: 'value 섞기'},
];

const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const vec = (v, f = trim) => '[' + v.map((x) => f(x)).join(', ') + ']';
const f3 = (x) => fmt(x, 3);

// 전체 계산. 본문의 표와 같은 값이 나온다.
function makeModel(cfg, causal) {
  const n = cfg.toks.length;
  const X = cfg.toks.map((t) => t.x);
  const Q = X.map((x) => [x[0] * cfg.wq[0], x[1] * cfg.wq[1]]);
  const K = X;
  const V = X.map((x) => [x[0] * cfg.wv[0], x[1] * cfg.wv[1]]);
  const raw = Q.map((q) => K.map((k) => dot(q, k)));
  const sc = raw.map((r) => r.map((v) => v / Math.sqrt(D)));
  const hid = (i, j) => causal && j > i;
  const ex = sc.map((r, i) => r.map((v, j) => (hid(i, j) ? 0 : Math.exp(v))));
  const tot = ex.map((r) => r.reduce((a, b) => a + b, 0));
  const A = ex.map((r, i) => r.map((v) => v / tot[i]));
  const Y = A.map((a) => [0, 1].map((c) => a.reduce((acc, v, j) => acc + v * V[j][c], 0)));
  return {n, Q, K, V, raw, sc, hid, ex, tot, A, Y};
}

// 단계 목록. 2D는 단계마다 한 장면이고, 3D는 곱의 층(칸 하나)마다 한 장면씩 더 있다.
function buildPhases(view, causal) {
  const p = [{st: 'qkv', sub: 0}];
  if (view === '3d') for (let t = 0; t < D; t += 1) p.push({st: 'dot', sub: t});
  else p.push({st: 'dot', sub: 0});
  p.push({st: 'scale', sub: 0});
  if (causal) p.push({st: 'mask', sub: 0});
  p.push({st: 'soft', sub: 0});
  if (view === '3d') for (let t = 0; t < D; t += 1) p.push({st: 'mix', sub: t});
  else p.push({st: 'mix', sub: 0});
  return p;
}

// 화면 아래에 쓰는 글. 그림의 모든 상태를 글로도 설명한다.
function describe(cfg, m, ph, view, focus) {
  const {toks} = cfg;
  const r = focus;
  const nm = toks[r].t;
  const n = m.n;
  const t = ph.sub;
  const kept = toks.map((_, j) => j).filter((j) => !m.hid(r, j));
  const out = [];
  if (ph.st === 'qkv') {
    out.push(
      n === 2
        ? 'token마다 query, key, value 세 벡터가 있습니다. 이 예는 셋 모두 입력과 같아서 오늘은 [1, 0], 날씨는 [0, 1]입니다.'
        : 'token마다 query, key, value 세 벡터가 있습니다. 입력은 오늘 [1, 0], 날씨 [0, 1], 좋다 [1, 1]입니다. key는 입력 그대로이고, query는 첫 칸을 2배, value는 둘째 칸을 2배로 키웠습니다(설명용 가중치).'
    );
    out.push(
      view === '3d'
        ? '표 세 장이 Q, K, V이고, 한 줄이 token 하나의 벡터입니다. 이 세 장이 계산의 재료입니다.'
        : '왼쪽 열이 token별 query, 맨 위의 두 줄이 key와 value입니다. 가운데 점선 칸이 앞으로 채울 점수 표입니다.'
    );
  } else if (ph.st === 'dot') {
    if (view === '3d') {
      if (t === 0) out.push(`점수 한 칸은 query와 key의 같은 위치끼리 곱한 값(${D}개)의 합입니다. 그래서 ${n}×${n} 표가 ${D}장 겹친 ${n}×${n}×${D} 상자가 됩니다.`);
      out.push(
        `층 ${t + 1}: 칸마다 query의 ${t + 1}번째 값(왼쪽 주황)과 key의 ${t + 1}번째 값(위쪽 파랑)을 곱합니다. 이 층의 값을 오른쪽 표에 ${t === 0 ? '넣습니다' : '더합니다'}.`
      );
      out.push(`${nm} 행의 곱: ${toks.map((tk, j) => `${tk.t} ${trim(m.Q[r][t])}×${trim(m.K[j][t])} = ${trim(m.Q[r][t] * m.K[j][t])}`).join(', ')}`);
      if (t === D - 1) out.push(`두 층을 더하면 오른쪽 표가 query·key 점수가 됩니다. ${nm} 행은 ${vec(m.raw[r])}입니다.`);
    } else {
      out.push(`점수 표의 칸 하나는 query 하나와 key 하나를 같은 위치끼리 곱해 더한 값입니다. ${nm} 행은 이렇게 채워집니다.`);
      toks.forEach((tk, j) => {
        out.push(`${nm} query ${vec(m.Q[r])} · ${tk.t} key ${vec(m.K[j])} = ${trim(m.Q[r][0])}×${trim(m.K[j][0])} + ${trim(m.Q[r][1])}×${trim(m.K[j][1])} = ${trim(m.raw[r][j])}`);
      });
    }
  } else if (ph.st === 'scale') {
    out.push(`점수를 √d로 나눕니다. 칸 수 d가 ${D}라 √${D} = ${f3(Math.sqrt(D))}입니다. 점수가 너무 커지지 않게 누르는 단계입니다.`);
    out.push(`${nm} 행: ${toks.map((tk, j) => `${tk.t} ${trim(m.raw[r][j])} ÷ ${f3(Math.sqrt(D))} = ${trim(m.sc[r][j])}`).join(', ')}`);
  } else if (ph.st === 'mask') {
    out.push('뒤를 가리는 경우입니다. 각 token은 자기와 앞만 읽을 수 있어서, 오른쪽 위의 칸(뒤 token)을 지웁니다. 지운 칸은 점수에서 빼고 남은 칸만으로 소프트맥스를 합니다.');
    const gone = toks.filter((_, j) => m.hid(r, j)).map((tk) => tk.t);
    out.push(gone.length ? `${nm} 행에서 가려지는 칸: ${gone.join(', ')}` : `${nm} 행은 자기와 앞만 있어서 가려지는 칸이 없습니다.`);
  } else if (ph.st === 'soft') {
    out.push('행마다 소프트맥스를 합니다. 점수를 e의 거듭제곱으로 바꾼 뒤 그 행의 합으로 나눠, 합이 1인 비율로 만듭니다.');
    out.push(`${nm} 행의 e^점수: ${kept.map((j) => `${toks[j].t} ${trim(m.ex[r][j])}`).join(', ')} (합 ${trim(m.tot[r])})`);
    out.push(`각각을 합으로 나누면 ${kept.map((j) => `${toks[j].t} ${f3(m.A[r][j])}`).join(', ')}입니다. 모든 행의 합이 1입니다.`);
  } else if (view === '3d') {
    if (t === 0) out.push('이번에는 비율로 value를 섞습니다. value의 칸 하나마다 층이 하나씩이라 층도 두 장입니다.');
    out.push(`층 ${t + 1}: 칸마다 앞에서 구한 비율 × value의 ${t + 1}번째 값(위쪽 보라)입니다. 한 줄을 가로로 더한 맨 오른쪽 합이 출력 벡터의 ${t + 1}번째 값이 됩니다.`);
    out.push(`${nm} 행: ${kept.map((j) => `${f3(m.A[r][j])}×${trim(m.V[j][t])}`).join(' + ')} = ${f3(m.Y[r][t])}`);
    if (t === D - 1) out.push(`두 층의 합이 오른쪽 출력 표의 두 열을 채웁니다. 입력과 같은 ${n}개의 벡터가 나왔고, 여기까지가 softmax(QKᵀ/√d)V 한 번입니다.`);
  } else {
    out.push(`출력은 value를 그 행의 비율로 섞은 가중합입니다. ${nm} 행:`);
    out.push(`${kept.map((j) => `${f3(m.A[r][j])} × ${vec(m.V[j])}`).join(' + ')} = ${vec(m.Y[r], f3)}`);
    out.push(`다른 행도 같은 식으로 채워져, 입력과 같은 ${n}개의 벡터가 나옵니다. 여기까지가 softmax(QKᵀ/√d)V 한 번의 계산입니다.`);
  }
  return out;
}

// ---------- 2D 표 ----------
// 좌표 설계 (viewBox 폭 W = 130 + 60n + 12 + 112 + 12 = n 셋일 때 442, 둘일 때 382)
//   x: 이름 열 0~44 | query 칸 48~124 | 점수 표 134부터 (칸 폭 60, n칸) | 12 띄우고 | 출력 칸 폭 112
//   y: 열 이름 14 | key 칸 22~46 | value 칸 52~76 | 소제목 96 | 표 줄은 104부터 34씩 (칸 높이 28)
const QX = 48;
const QW = 76;
const MX0 = 134;
const MW = 60;
const YW = 112;
const Y0 = 104;
const PITCH = 34;

function Cell2D({x, y, w, h, fill, stroke, sw, dashed, still}) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={5}
      fill={fill}
      stroke={stroke}
      strokeWidth={sw}
      strokeDasharray={dashed ? '4 3' : 'none'}
      style={{transition: still ? 'none' : 'fill 500ms ease, stroke-width 400ms ease'}}
    />
  );
}

function Table2D({cfg, m, ph, focus, setFocus, still}) {
  const {tipProps, tipLayer} = useSvgTip();
  const n = m.n;
  const st = ph.st;
  const YX = MX0 + MW * n + 12;
  const W = YX + YW + 4;
  const H = Y0 + PITCH * n + 6;
  const keyOf = {dot: 'dot', scale: 'scale', mask: 'mask', soft: 'soft', mix: 'soft'}[st] || 'none';
  const shown = st === 'soft' || st === 'mix';
  const titles = {qkv: `${n}×${n} 점수 표 (비어 있음)`, dot: 'query · key', scale: '점수 ÷ √2', mask: '뒤 칸 가림', soft: '비율 (행 합 1)', mix: '비율 (행 합 1)'};
  const fade = (on, delay) => ({opacity: on ? 1 : 0, transition: still ? 'none' : `opacity 450ms ease ${on ? delay : 0}ms`});

  // hover 설명
  const wqSame = cfg.wq[0] === 1 && cfg.wq[1] === 1;
  const wvSame = cfg.wv[0] === 1 && cfg.wv[1] === 1;
  const TIP_KEY = 'key: 각 token이 "나는 무엇인가"를 알리는 벡터입니다. query와 같은 위치끼리 곱해 점수를 만듭니다.';
  const TIP_VALUE = 'value: 각 token이 건네줄 내용입니다. 점수로 만든 비율대로 섞여 출력이 됩니다.';
  const TIP_QUERY = 'query: 각 token이 "무엇을 찾는가"를 담은 벡터입니다. 왼쪽 열의 한 줄이 token 하나의 query입니다.';
  const TIP_OUT = `y: 비율대로 value를 섞은 출력 벡터입니다. 입력과 같은 수인 ${n}개의 벡터가 token마다 하나씩 나옵니다.`;
  const tipTitle = {
    qkv: `${n}×${n} 점수 표입니다. 줄은 읽는 token(query), 열은 읽히는 token(key)이고 지금은 비어 있습니다.`,
    dot: 'query와 key를 같은 위치끼리 곱해 더한 점수입니다. 두 벡터가 닮을수록 큽니다.',
    scale: '점수를 √2(벡터 칸 수 2의 제곱근)로 나눠 값이 너무 커지지 않게 눌렀습니다.',
    mask: '뒤 token을 가립니다. 각 token은 자기와 앞만 읽을 수 있어서 오른쪽 위 칸이 지워집니다.',
    soft: '점수를 소프트맥스로 바꾼 비율입니다. 한 줄의 합이 1이고 값이 클수록 칸 색이 진합니다.',
  }[st === 'mix' ? 'soft' : st];
  const tipScore = (i, j, a) => {
    const nm = cfg.toks[i].t;
    const tk = cfg.toks[j].t;
    const hidden = m.hid(i, j);
    if (st === 'qkv') return `'${nm}' 줄, '${tk}' 칸: ${nm}의 query와 ${tk}의 key를 곱해 채울 칸입니다. 지금은 비어 있습니다.`;
    if (st === 'dot') return `${nm} query ${vec(m.Q[i])} · ${tk} key ${vec(m.K[j])} = ${trim(m.raw[i][j])}`;
    if (st === 'scale') return `${trim(m.raw[i][j])} ÷ √2 = ${f3(m.sc[i][j])}`;
    if (st === 'mask') return hidden ? `'${nm}' 줄에서 '${tk}' 칸은 뒤 token이라 가려졌습니다. 소프트맥스에서 빠집니다.` : `'${nm}' 줄의 '${tk}' 칸은 가려지지 않아 점수 ${f3(m.sc[i][j])}가 그대로입니다.`;
    return hidden ? `'${nm}' 줄에서 '${tk}' 칸은 가려져서 비율이 없습니다(0으로 칩니다).` : `'${nm}' 줄, '${tk}' 칸: ${nm}의 새 벡터를 만들 때 ${tk}의 value를 ${f3(a)}만큼 섞습니다. 한 줄의 합은 1입니다.`;
  };

  return (
    <div className={s.tipWrap}>
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={s.svg}
      style={{maxWidth: W, margin: '0 auto', display: 'block'}}
      role="img"
      aria-label={`query와 key를 곱해 ${n}×${n} 점수 표를 채우고, 소프트맥스로 비율을 만든 뒤, value를 비율로 섞어 출력 ${n}개를 만드는 표`}
    >
      {/* 열 머리: token 이름, key, value */}
      <g {...tipProps(TIP_KEY)}>
        <rect x={MX0 - 50} y={26} width={46} height={18} fill="transparent" pointerEvents="all" />
        <text x={MX0 - 8} y={39} textAnchor="end" className={s.ts} style={{fill: CK, fontWeight: 700}}>key</text>
        <TipMark x={MX0 - 8} y={39} text="key" size={11.5} bold anchor="end" dy={2.5} />
      </g>
      <g {...tipProps(TIP_VALUE)}>
        <rect x={MX0 - 50} y={56} width={46} height={18} fill="transparent" pointerEvents="all" />
        <text x={MX0 - 8} y={69} textAnchor="end" className={s.ts} style={{fill: CV, fontWeight: 700}}>value</text>
        <TipMark x={MX0 - 8} y={69} text="value" size={11.5} bold anchor="end" dy={2.5} />
      </g>
      {cfg.toks.map((tk, j) => {
        const cx = MX0 + MW * j + MW / 2;
        return (
          <g key={tk.t}>
            <g {...tipProps(`'${tk.t}' token의 열입니다. 이 열의 key와 value는 ${tk.t}가 다른 token에게 내놓는 값입니다.`)}>
              <rect x={cx - 27} y={2} width={54} height={18} fill="transparent" pointerEvents="all" />
              <text x={cx} y={15} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>{tk.t}</text>
              <TipMark x={cx} y={15} text={tk.t} bold />
            </g>
            <g {...tipProps(`'${tk.t}'의 key ${vec(m.K[j])}입니다. 이 예에서는 입력과 같습니다.`)}>
              <Cell2D x={cx - 27} y={22} w={54} h={24} fill={tint(CK, st === 'dot' ? 32 : 12)} stroke={CK} sw={st === 'dot' ? 3 : 1.5} dashed={false} still={still} />
              <text x={cx} y={38} textAnchor="middle" className={s.t}>{vec(m.K[j])}</text>
            </g>
            <g {...tipProps(`'${tk.t}'의 value ${vec(m.V[j])}입니다. ${wvSame ? '이 예에서는 입력과 같습니다.' : `입력 ${vec(tk.x)}의 둘째 칸을 2배로 키운 설명용 값입니다.`}`)}>
              <Cell2D x={cx - 27} y={52} w={54} h={24} fill={tint(CV, st === 'mix' ? 32 : 12)} stroke={CV} sw={st === 'mix' ? 3 : 1.5} dashed={false} still={still} />
              <text x={cx} y={68} textAnchor="middle" className={s.t}>{vec(m.V[j])}</text>
            </g>
          </g>
        );
      })}

      {/* 소제목 */}
      <g {...tipProps(TIP_QUERY)}>
        <rect x={QX} y={84} width={QW} height={16} fill="transparent" pointerEvents="all" />
        <text x={QX + QW / 2} y={96} textAnchor="middle" className={s.ts} style={{fill: CQ, fontWeight: 700}}>query</text>
        <TipMark x={QX + QW / 2} y={96} text="query" size={11.5} bold dy={2.5} />
      </g>
      <g {...tipProps(tipTitle)}>
        <rect x={MX0} y={84} width={MW * n} height={16} fill="transparent" pointerEvents="all" />
        <text x={MX0 + (MW * n) / 2} y={96} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>{titles[st]}</text>
        <TipMark x={MX0 + (MW * n) / 2} y={96} text={titles[st]} size={11.5} bold dy={2.5} />
      </g>
      <g {...tipProps(TIP_OUT)}>
        <rect x={YX} y={84} width={YW} height={16} fill="transparent" pointerEvents="all" />
        <text x={YX + YW / 2} y={96} textAnchor="middle" className={s.ts} style={{fill: CY, fontWeight: 700}}>출력 y</text>
        <TipMark x={YX + YW / 2} y={96} text="출력 y" size={11.5} bold dy={2.5} />
      </g>

      {/* 줄: token 하나가 한 줄 */}
      {cfg.toks.map((tk, i) => {
        const top = Y0 + PITCH * i;
        const on = i === focus;
        return (
          <g key={tk.t}>
            <rect x={QX - 4} y={top + 1} width={YX + YW + 4 - (QX - 4)} height={PITCH - 2} rx={6} fill={on ? 'color-mix(in srgb, var(--ifm-font-color-base) 7%, var(--ifm-background-surface-color))' : 'none'} stroke={on ? LINE : 'none'} />
            {/* 줄 전체를 눌러 풀어 볼 행을 고른다(설명이 달린 칸이 위에 놓이므로 맨 아래에 둔다) */}
            <rect x={QX - 4} y={top + 1} width={YX + YW + 4 - (QX - 4)} height={PITCH - 2} fill="transparent" style={{cursor: 'pointer'}} onClick={() => setFocus(i)} />
            <g {...tipProps(`'${tk.t}' 줄입니다. ${tk.t} token이 query가 되어 모든 token의 key와 견주고, 이 줄에서 ${tk.t}의 점수와 비율, 새 벡터가 나옵니다.`)} onClick={() => setFocus(i)}>
              <rect x={0} y={top + 3} width={QX - 6} height={28} fill="transparent" pointerEvents="all" />
              <text x={42} y={top + 22} textAnchor="end" className={s.t} style={{fontWeight: on ? 700 : 400}}>{tk.t}</text>
              <TipMark x={42} y={top + 22} text={tk.t} bold={on} anchor="end" />
            </g>
            <g {...tipProps(`'${tk.t}'의 query ${vec(m.Q[i])}입니다. ${tk.t}가 찾는 것을 담았고, ${wqSame ? '이 예에서는 입력과 같습니다.' : `입력 ${vec(tk.x)}의 첫 칸을 2배로 키운 설명용 값입니다.`}`)} onClick={() => setFocus(i)}>
              <Cell2D x={QX} y={top + 3} w={QW} h={28} fill={tint(CQ, st === 'dot' && on ? 32 : 12)} stroke={CQ} sw={st === 'dot' && on ? 3 : 1.5} dashed={false} still={still} />
              <text x={QX + QW / 2} y={top + 22} textAnchor="middle" className={s.t}>{vec(m.Q[i])}</text>
            </g>

            {m.A[i].map((a, j) => {
              const hidden = m.hid(i, j);
              const gone = hidden && (st === 'mask' || shown);
              let fill = tint(BASE, 5);
              if (st === 'qkv') fill = SURF;
              if (shown) fill = tint(CK, Math.round(a * 70));
              if (gone) fill = 'var(--ifm-color-emphasis-200)';
              const cx = MX0 + MW * j + MW / 2;
              const d = (i * n + j) * 70;
              const txt = {dot: trim(m.raw[i][j]), scale: trim(m.sc[i][j]), mask: hidden ? '가림' : trim(m.sc[i][j]), soft: hidden ? '-' : f3(a)};
              return (
                <g key={tk.t + j} {...tipProps(tipScore(i, j, a))} onClick={() => setFocus(i)}>
                  <Cell2D x={MX0 + MW * j + 2} y={top + 3} w={MW - 4} h={28} fill={fill} stroke={st === 'qkv' ? MUTED : LINE} sw={1} dashed={st === 'qkv'} still={still} />
                  {Object.keys(txt).map((key) => (
                    <text key={key} x={cx} y={top + 22} textAnchor="middle" className={s.t} style={{...fade(keyOf === key, d), fontWeight: on ? 700 : 400, fill: gone ? MUTED : BASE}}>
                      {txt[key]}
                    </text>
                  ))}
                </g>
              );
            })}

            <g {...tipProps(st === 'mix' ? `'${tk.t}' 줄의 비율로 value를 섞은 출력 ${vec(m.Y[i], f3)}입니다.` : `아직 비어 있습니다. 비율로 value를 섞으면 '${tk.t}'의 출력이 여기에 채워집니다.`)} onClick={() => setFocus(i)}>
              <Cell2D x={YX} y={top + 3} w={YW} h={28} fill={st === 'mix' ? tint(CY, on ? 34 : 18) : SURF} stroke={CY} sw={st === 'mix' && on ? 3 : 1.5} dashed={st !== 'mix'} still={still} />
              <text x={YX + YW / 2} y={top + 22} textAnchor="middle" className={s.t} style={{...fade(st === 'mix', i * 160), fontSize: 12, fontWeight: 700}}>{vec(m.Y[i], f3)}</text>
            </g>
          </g>
        );
      })}
    </svg>
    {tipLayer}
    </div>
  );
}

// ---------- 3D (겹쳐 쌓은 표) ----------
// 좌표 설계 (장면 중심이 원점, 단위 px, 표 칸 폭 38 높이 26)
//   입력 장면: Q, K, V 표 세 장을 x = -118, 0, +118에 놓는다(표 폭 104).
//   점수 장면: 곱의 층(폭 28+38n)을 x = -78에, 층마다 오른쪽 위로 (22, -22)와 뒤로 36 어긋나게 쌓고, 누적 점수 표를 x = +110에 놓는다.
//   소프트맥스 장면: 점수 표가 x = 0으로 옮겨 온다.
//   섞기 장면: 층(폭 38(n+1))을 x = -62에, 출력 표(폭 28+76)를 x = +120에 놓는다.
//   글자는 지금 보는 층에만 쓰고, 이미 본 층과 아직 안 본 층은 색만 옅게 남겨 글자가 겹치지 않게 한다.
const CW = 38;
const CH = 26;
const HW = 28;
const HH = 22;
const DX = 22;
const DY = -22;
const DZ = 36;
const SCENE_H = 270;
const NATURAL_W = 340;
const sum = (a) => a.reduce((x, y) => x + y, 0);

function Plane({colW, rowH, cells, dx, dy, z, op, edge, still}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: sum(colW),
        height: sum(rowH),
        display: 'grid',
        gridTemplateColumns: colW.map((v) => `${v}px`).join(' '),
        gridTemplateRows: rowH.map((v) => `${v}px`).join(' '),
        transform: `translate3d(${dx}px, ${dy}px, ${z}px)`,
        opacity: op,
        boxShadow: edge ? `0 0 0 2px ${edge}` : 'none',
        pointerEvents: 'none',
        transition: still ? 'none' : 'transform 700ms ease, opacity 500ms ease',
      }}
    >
      {cells.map((row, r) =>
        row.map((c, k) => (
          <div
            key={`${r}-${k}`}
            style={{
              boxSizing: 'border-box',
              border: '1px solid',
              borderColor: c.bc,
              background: c.bg,
              color: c.color,
              fontWeight: c.bold ? 700 : 400,
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
            }}
          >
            {c.text}
          </div>
        ))
      )}
    </div>
  );
}

function Group({x, w, h, still, children}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: w,
        height: h,
        transformStyle: 'preserve-3d',
        transform: `translate3d(${x - w / 2}px, ${-h / 2}px, 0px)`,
        pointerEvents: 'none',
        transition: still ? 'none' : 'transform 700ms ease',
      }}
    >
      {children}
    </div>
  );
}

const mk = (text, o) => ({text, bg: 'transparent', color: BASE, bold: false, bc: LINE, ...o});

function Scene3D({cfg, m, ph, focus, still}) {
  const n = m.n;
  const st = ph.st;
  const sub = ph.sub;
  const names = cfg.toks.map((t) => t.t);
  const rowH = [HH, ...Array.from({length: n}, () => CH)];
  const colN = [HW, ...Array.from({length: n}, () => CW)];
  const colM = [...Array.from({length: n}, () => CW), CW];
  const colD = [HW, ...Array.from({length: D}, () => CW)];
  const dotW = sum(colN);
  const mixW = sum(colM);
  const cardW = sum(colD);
  const H = sum(rowH);
  const maxP = Math.max(1, ...m.Q.map((q) => Math.max(...m.K.map((k) => Math.max(...q.map((v, u) => Math.abs(v * k[u])))))));
  const bcOf = (i) => (i === focus ? BASE : LINE);
  const layerOp = (u, on) => (!on ? 0 : u < sub ? 0.6 : u === sub ? 1 : 0.3);

  // 입력 표 (Q, K, V)
  const cards = [
    {k: 'Q', x: -118, c: CQ, v: m.Q},
    {k: 'K', x: 0, c: CK, v: m.K},
    {k: 'V', x: 118, c: CV, v: m.V},
  ];
  const cardCells = (c) => [
    [mk(c.k, {color: c.c, bold: true}), ...[1, 2].map((q) => mk(`${q}칸`, {color: MUTED}))],
    ...names.map((nm, i) => [mk(nm, {bold: i === focus}), ...c.v[i].map((v) => mk(trim(v), {bg: tint(c.c, 16), color: BASE, bold: true, bc: c.c}))]),
  ];

  // 곱의 층: 점수 장면
  const dotLayer = (u) => {
    const act = st === 'dot' && u === sub;
    return [
      [mk('×', {color: MUTED}), ...m.K.map((k) => mk(act ? trim(k[u]) : '', {color: CK, bold: true, bg: act ? tint(CK, 14) : 'transparent'}))],
      ...m.Q.map((q, i) => [
        mk(act ? trim(q[u]) : '', {color: CQ, bold: true, bg: act ? tint(CQ, 14) : 'transparent'}),
        ...m.K.map((k, j) => {
          const p = q[u] * k[u];
          return mk(act ? trim(p) : '', {bg: act ? tint(BASE, 6 + Math.round((40 * Math.abs(p)) / maxP)) : tint(BASE, 4), bc: bcOf(i), bold: i === focus});
        }),
      ]),
    ];
  };

  // 곱의 층: 섞기 장면 (맨 오른쪽 열이 한 줄의 합)
  const mixLayer = (u) => {
    const act = st === 'mix' && u === sub;
    return [
      [...m.V.map((v) => mk(act ? trim(v[u]) : '', {color: CV, bold: true, bg: act ? tint(CV, 14) : 'transparent'})), mk(act ? '합' : '', {color: CY, bold: true})],
      ...m.A.map((a, i) => [
        ...a.map((v, j) => mk(act ? f3(v * m.V[j][u]) : '', {bg: act ? tint(BASE, 6 + Math.round(40 * v)) : tint(BASE, 4), bc: bcOf(i), bold: i === focus})),
        mk(act ? f3(m.Y[i][u]) : '', {color: CY, bold: true, bg: act ? tint(CY, 18) : 'transparent', bc: bcOf(i)}),
      ]),
    ];
  };

  // 점수 표 (누적 점수, 점수 ÷ √d, 가림, 비율)
  const tableCells = () => {
    const showSoft = st === 'soft';
    return [
      [mk(''), ...names.map((nm) => mk(nm, {color: MUTED}))],
      ...names.map((nm, i) => [
        mk(nm, {bold: i === focus}),
        ...m.A[i].map((a, j) => {
          const hidden = m.hid(i, j);
          let text = '';
          let bg = tint(BASE, 5);
          if (st === 'dot') {
            let acc = 0;
            for (let u = 0; u <= sub; u += 1) acc += m.Q[i][u] * m.K[j][u];
            text = trim(acc);
          } else if (st === 'scale') {
            text = trim(m.sc[i][j]);
          } else if (st === 'mask') {
            text = hidden ? '가림' : trim(m.sc[i][j]);
          } else if (st === 'soft') {
            text = hidden ? '-' : f3(a);
          }
          if (showSoft) bg = tint(CK, Math.round(a * 70));
          if (hidden && (st === 'mask' || showSoft)) bg = 'var(--ifm-color-emphasis-200)';
          return mk(text, {bg, bold: i === focus, bc: bcOf(i), color: hidden ? MUTED : BASE});
        }),
      ]),
    ];
  };

  // 출력 표
  const yCells = [
    [mk('출력', {color: CY, bold: true}), ...[1, 2].map((q) => mk(`${q}칸`, {color: MUTED}))],
    ...names.map((nm, i) => [
      mk(nm, {bold: i === focus}),
      ...m.Y[i].map((v, c) => {
        const on = st === 'mix' && c <= sub;
        return mk(on ? f3(v) : '', {bg: on ? tint(CY, 26) : 'transparent', bold: true, bc: bcOf(i)});
      }),
    ]),
  ];

  const outTx = st === 'dot' ? 110 : 0;
  const inQkv = st === 'qkv';
  const inDot = st === 'dot';
  const inMix = st === 'mix';
  const inTable = st === 'dot' || st === 'scale' || st === 'mask' || st === 'soft';

  return (
    <>
      {cards.map((c) => (
        <Group key={c.k} x={c.x} w={cardW} h={H} still={still}>
          <Plane colW={colD} rowH={rowH} cells={cardCells(c)} dx={0} dy={0} z={0} op={inQkv ? 1 : 0} edge={c.c} still={still} />
        </Group>
      ))}
      <Group x={-78} w={dotW} h={H} still={still}>
        {Array.from({length: D}, (_, u) => (
          <Plane key={u} colW={colN} rowH={rowH} cells={dotLayer(u)} dx={u * DX} dy={u * DY} z={-u * DZ} op={layerOp(u, inDot)} edge={inDot && u === sub ? BASE : undefined} still={still} />
        ))}
      </Group>
      <Group x={-62} w={mixW} h={H} still={still}>
        {Array.from({length: D}, (_, u) => (
          <Plane key={u} colW={colM} rowH={rowH} cells={mixLayer(u)} dx={u * DX} dy={u * DY} z={-u * DZ} op={layerOp(u, inMix)} edge={inMix && u === sub ? BASE : undefined} still={still} />
        ))}
      </Group>
      <Group x={outTx} w={dotW} h={H} still={still}>
        <Plane colW={colN} rowH={rowH} cells={tableCells()} dx={0} dy={0} z={0} op={inTable ? 1 : 0} edge={CK} still={still} />
      </Group>
      <Group x={120} w={cardW} h={H} still={still}>
        <Plane colW={colD} rowH={rowH} cells={yCells} dx={0} dy={0} z={0} op={inMix ? 1 : 0} edge={CY} still={still} />
      </Group>
    </>
  );
}

// ---------- 본체 ----------
export default function AttentionMatrixAnim({variant = 'two'}) {
  const cfg = CFG[variant] || CFG.two;
  const [view, setView] = useState('2d');
  const [causal, setCausal] = useState(false);
  const [focus, setFocus] = useState(cfg.focus);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const [yaw, setYaw] = useState(-22);
  const [pitch, setPitch] = useState(-10);
  const [scale, setScale] = useState(1);
  const [grabbing, setGrabbing] = useState(false);
  const wrap = useRef(null);
  const drag = useRef(null);

  const phases = buildPhases(view, causal);
  const last = phases.length - 1;
  const idx = Math.min(i, last);
  const ph = phases[idx];
  const m = makeModel(cfg, causal);
  const lines = describe(cfg, m, ph, view, focus);
  const stages = STAGES.filter((x) => causal || x.id !== 'mask');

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

  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const fit = () => setScale(Math.max(0.7, Math.min(1.35, el.clientWidth / NATURAL_W)));
    fit();
    let ro = null;
    try {
      ro = new ResizeObserver(fit);
      ro.observe(el);
    } catch (e) {
      ro = null;
    }
    return () => {
      if (ro) ro.disconnect();
    };
  }, [view]);

  // 보기나 가림을 바꾸면 같은 단계의 첫 장면으로 옮긴다
  const sameStage = (list, st) => {
    let k = list.findIndex((p) => p.st === st);
    if (k < 0) k = list.findIndex((p) => p.st === 'scale');
    return Math.max(0, k);
  };
  const changeView = (v) => {
    setView(v);
    setI(sameStage(buildPhases(v, causal), ph.st));
  };
  const changeMask = (c) => {
    setCausal(c);
    setI(sameStage(buildPhases(view, c), ph.st));
  };

  const onDown = (e) => {
    drag.current = {x: e.clientX, y: e.clientY, yaw, pitch};
    setGrabbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* 지원하지 않는 환경 */
    }
  };
  const onMove = (e) => {
    if (!drag.current) return;
    setYaw(drag.current.yaw + (e.clientX - drag.current.x) * 0.5);
    setPitch(Math.max(-80, Math.min(80, drag.current.pitch - (e.clientY - drag.current.y) * 0.4)));
  };
  const onUp = () => {
    drag.current = null;
    setGrabbing(false);
  };

  const stageIdx = stages.findIndex((x) => x.id === ph.st);

  return (
    <Viz title={cfg.title} caption={cfg.caption}>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, idx - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, idx + 1)); }}>Next</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <span className={s.ts}>{idx + 1} / {phases.length}</span>
      </Controls>
      <Controls>
        {cfg.cube ? (
          <Btn on={view === '3d'} onClick={() => changeView(view === '3d' ? '2d' : '3d')}>{view === '3d' ? '평면으로 보기' : '입체로 보기'}</Btn>
        ) : null}
        {cfg.mask ? (
          <>
            <Btn on={!causal} onClick={() => changeMask(false)}>가리지 않음</Btn>
            <Btn on={causal} onClick={() => changeMask(true)}>뒤를 가림 (causal)</Btn>
          </>
        ) : null}
        <span className={s.ts}>계산을 풀어 볼 행</span>
        {cfg.toks.map((tk, k) => (
          <Btn key={tk.t} on={focus === k} onClick={() => setFocus(k)}>{tk.t}</Btn>
        ))}
        {cfg.cube && view === '3d' ? (
          <>
            <Btn onClick={() => setYaw(yaw - 20)}>◀ 돌리기</Btn>
            <Btn onClick={() => setYaw(yaw + 20)}>돌리기 ▶</Btn>
            <Btn onClick={() => { setYaw(-22); setPitch(-10); }}>시점 되돌리기</Btn>
          </>
        ) : null}
      </Controls>

      <div style={{display: 'flex', flexWrap: 'wrap', gap: '2px 6px', alignItems: 'center', margin: '2px 0 8px'}}>
        {stages.map((x, k) => (
          <span key={x.id} className={s.ts} style={{fontWeight: k === stageIdx ? 700 : 400, color: k === stageIdx ? BASE : MUTED, borderBottom: k === stageIdx ? '2px solid var(--vb)' : '2px solid transparent'}}>
            {k + 1}. {x.label}
          </span>
        ))}
      </div>

      {view === '2d' ? (
        <Table2D cfg={cfg} m={m} ph={ph} focus={focus} setFocus={setFocus} still={still} />
      ) : (
        <div
          ref={wrap}
          role="img"
          aria-label={`query, key, value 표를 곱의 층으로 겹쳐 쌓아 ${m.n}×${m.n} 점수 표와 출력 ${m.n}개를 만드는 입체 그림`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          style={{position: 'relative', height: SCENE_H, overflow: 'hidden', perspective: 1100, touchAction: 'pan-y', cursor: grabbing ? 'grabbing' : 'grab', userSelect: 'none'}}
        >
          <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `scale(${scale}) rotateX(${pitch}deg) rotateY(${yaw}deg)`}}>
            <Scene3D cfg={cfg} m={m} ph={ph} focus={focus} still={still} />
          </div>
        </div>
      )}

      {lines.map((t, k) => (
        <Note key={`${idx}-${k}`}>{t}</Note>
      ))}
      {view === '3d' ? <Note>끌어서 돌려 볼 수 있습니다. 글자는 지금 보는 층에만 적고, 지나간 층과 아직 안 본 층은 옅게 남겨 둡니다.</Note> : null}
    </Viz>
  );
}
