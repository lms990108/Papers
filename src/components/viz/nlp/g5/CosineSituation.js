import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 내용을 4번 이어 쓴 글이 직선 거리로는 관련 없는 글보다 더 멀게 나오는 장면을 보여 주는 정적 그림.
// 단어 주머니 벡터(사전: 오늘, 날씨, 좋다, 나쁘다)와 길이, 직선 거리(막대 길이 = 거리)를 담는다.
// 좌표: viewBox 460 x 352. 벡터 표 y 6~168, 구분선 y 178, 거리 막대 y 188~292, 요약 글 y 318~340.

const W = 460;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const DICT = ['오늘', '날씨', '좋다', '나쁘다'];
const ROWS = [
  {name: '날씨 좋다', sub: '기준 글', v: [0, 1, 1, 0], len: '1.41', c: 'var(--va)', note: '날씨 좋다를 한 번 쓴 글입니다.'},
  {name: '날씨 좋다 ×4', sub: '같은 글을 4번 이어 씀', v: [0, 4, 4, 0], len: '5.66', c: 'var(--vc)', note: '날씨 좋다를 네 번 이어 쓴 글입니다. 내용은 같고 길이만 깁니다.'},
  {name: '오늘', sub: '관련 없는 글', v: [1, 0, 0, 0], len: '1.00', c: 'var(--vb)', note: '오늘 한 단어만 있는 글입니다. 날씨 좋다와 겹치는 단어가 없습니다.'},
];
const DISTS = [
  {a: 0, b: 1, d: 4.24, calc: '칸 차이 0, 3, 3, 0 → √18', c: 'var(--vc)', bad: true},
  {a: 0, b: 2, d: 1.73, calc: '칸 차이 1, 1, 1, 0 → √3', c: 'var(--vb)', bad: false},
];

// 벡터 표 가로 배치
const LAB_X = 14;
const CELL_X = 152;
const CELL_W = 46;
const CELL_STEP = 52;
const CELL_H = 40;
const LEN_X = 372;
const LEN_W = 74;
const MAX_V = 4;

// 벡터 표 세로 배치
const HEAD_Y = 20;
const ROW_Y = 32;
const ROW_STEP = 48;
const TOP_END = ROW_Y + ROW_STEP * (ROWS.length - 1) + CELL_H;

// 거리 막대
const DIV_Y = TOP_END + 10;
const DT_Y = DIV_Y + 22;
const DB_X = 14;
const DB_SCALE = 70; // 거리 1당 막대 길이
const DB_H = 16;
const D_Y = DT_Y + 26; // 첫 줄 이름표 baseline
const D_STEP = 46;
const SUM_Y = D_Y + D_STEP * DISTS.length + 4;
const H = SUM_Y + 34;

const tipHWord = (w, k) => `${w}: 사전의 ${k + 1}번째 칸입니다. 이 칸의 값은 글에 ${w}가 몇 번 나오는지입니다.`;
const TIP_H_LEN = '길이: 벡터의 원점에서 끝까지 거리입니다. 칸 값을 제곱해 더한 값의 제곱근이고, 글이 길어져 횟수가 늘면 같이 커집니다.';
const tipRow = (r) => `${r.name}: ${r.note}`;
const tipCell = (r, k) => `${r.name}에서 ${DICT[k]}는 ${r.v[k]}번 나옵니다. 칸이 찬 높이는 횟수에 비례합니다.`;
const tipLen = (r, i) => {
  const sq = r.v.filter((x) => x > 0).map((x) => `${x}²`).join(' + ');
  return `${r.name}의 길이는 √(${sq}) = ${r.len}입니다.${i === 1 ? ' 같은 글인데 4배 길어졌습니다.' : ''}`;
};
const TIP_D_TITLE = '직선 거리: 두 벡터의 끝점 사이를 곧게 이은 길이입니다. 칸마다 차이를 제곱해 더한 값의 제곱근으로 구합니다. 막대 길이가 거리입니다.';
const tipDLab = (a, b) => `${a}와 ${b}의 거리를 재는 줄입니다.`;
const tipDBar = (a, b, d, bad) => `${a}와 ${b}의 거리는 ${d.toFixed(2)}입니다.${bad ? ' 같은 내용인 글인데 오히려 멉니다.' : ' 관련 없는 글인데 앞의 쌍보다 가깝습니다.'}`;
const tipCalc = (calc) => `${calc}: 칸마다 두 값의 차이를 구해 제곱해 더하고 제곱근을 씌운 계산입니다.`;
const TIP_SUM1 = '같은 내용인 글 쌍(4.24)이 관련 없는 글 쌍(1.73)보다 더 멀게 나왔습니다. 거리는 방향이 아니라 길이에 흔들립니다.';
const TIP_SUM2 = '글이 길어지면 단어 횟수가 늘어 벡터가 길어집니다. 직선 거리는 이 길이 차이를 그대로 거리로 셉니다.';

function Label({x, y, label, tip, size = 13, bold = true, anchor = 'start', fill}) {
  const w = label.length * size * 0.98;
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  return (
    <g {...tip}>
      <rect x={x0 - 2} y={y - size} width={w + 4} height={size + 6} fill="none" pointerEvents="all" />
      <text x={x} y={y} textAnchor={anchor} className={s.t} style={{fontWeight: bold ? 700 : 500, fontSize: size, fill: fill || BASE}}>
        {label}
      </text>
      <TipMark x={x} y={y} text={label} size={size} bold={bold} anchor={anchor} />
    </g>
  );
}

export default function CosineSituation() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="같은 내용인데 직선 거리는 더 멀게 나온다"
      caption="단어 주머니 벡터(사전은 오늘, 날씨, 좋다, 나쁘다 순)에서 칸의 값은 단어가 나온 횟수입니다. 날씨 좋다를 네 번 이어 쓰면 내용은 같아도 벡터가 4배 길어져, 관련 없는 글 오늘보다 오히려 더 멀리 있다고 계산됩니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="단어 주머니 벡터 세 개와 직선 거리를 보여 주는 그림이다. 날씨 좋다는 0, 1, 1, 0이고 길이가 1.41이다. 날씨 좋다를 네 번 이어 쓴 글은 0, 4, 4, 0이고 길이가 5.66이다. 오늘은 1, 0, 0, 0이고 길이가 1이다. 날씨 좋다와 4번 이어 쓴 글의 직선 거리는 4.24이고, 날씨 좋다와 관련 없는 글 오늘의 거리는 1.73이다. 같은 내용인 글이 더 멀게 나온다."
        >
          {/* ---------- 위: 벡터 표 ---------- */}
          {DICT.map((w, k) => (
            <Label key={`h-${w}`} x={CELL_X + k * CELL_STEP + CELL_W / 2} y={HEAD_Y} label={w} size={12.5} anchor="middle" tip={tipProps(tipHWord(w, k))} />
          ))}
          <Label x={LEN_X + LEN_W / 2} y={HEAD_Y} label="길이" size={12.5} anchor="middle" tip={tipProps(TIP_H_LEN)} />

          {ROWS.map((r, i) => {
            const y = ROW_Y + i * ROW_STEP;
            return (
              <g key={`row-${r.name}`}>
                <g {...tipProps(tipRow(r))}>
                  <rect x={LAB_X - 2} y={y} width={CELL_X - LAB_X - 4} height={CELL_H} fill="none" pointerEvents="all" />
                  <text x={LAB_X} y={y + 17} className={s.t} style={{fontWeight: 700, fill: r.c}}>
                    {r.name}
                  </text>
                  <TipMark x={LAB_X} y={y + 17} text={r.name} bold anchor="start" />
                  <text x={LAB_X} y={y + 33} className={s.ts}>
                    {r.sub}
                  </text>
                </g>
                {r.v.map((v, k) => {
                  const full = v >= MAX_V;
                  const hh = (v / MAX_V) * CELL_H;
                  return (
                    <g key={`c-${i}-${k}`} {...tipProps(tipCell(r, k))}>
                      <rect x={CELL_X + k * CELL_STEP} y={y} width={CELL_W} height={CELL_H} rx={6} fill="none" stroke={v > 0 ? r.c : LINE} strokeWidth={v > 0 ? 1.5 : 1} pointerEvents="all" />
                      {v > 0 ? (
                        <rect x={CELL_X + k * CELL_STEP + 1} y={y + CELL_H - hh + (full ? 1 : 0)} width={CELL_W - 2} height={full ? CELL_H - 2 : hh - 1} rx={5} fill={tint(r.c, 28)} />
                      ) : null}
                      <text x={CELL_X + k * CELL_STEP + CELL_W / 2} y={y + CELL_H / 2 + 5} textAnchor="middle" className={s.t} style={{fontWeight: v > 0 ? 700 : 400, fill: v > 0 ? BASE : MUTED, fontVariantNumeric: 'tabular-nums'}}>
                        {v}
                      </text>
                    </g>
                  );
                })}
                <g {...tipProps(tipLen(r, i))}>
                  <rect x={LEN_X} y={y + 6} width={LEN_W} height={CELL_H - 12} rx={6} fill="var(--ifm-color-emphasis-100)" stroke={LINE} pointerEvents="all" />
                  <text x={LEN_X + LEN_W / 2} y={y + CELL_H / 2 + 5} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontVariantNumeric: 'tabular-nums'}}>
                    {r.len}
                  </text>
                  <TipMark x={LEN_X + LEN_W / 2} y={y + CELL_H / 2 + 5} text={r.len} bold />
                </g>
              </g>
            );
          })}

          <line x1={14} y1={DIV_Y} x2={W - 14} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 직선 거리 막대 ---------- */}
          <Label x={14} y={DT_Y} label="직선 거리 (막대가 길수록 멀다)" tip={tipProps(TIP_D_TITLE)} />

          {DISTS.map((it, k) => {
            const y = D_Y + k * D_STEP;
            const a = ROWS[it.a];
            const b = ROWS[it.b];
            const bw = it.d * DB_SCALE;
            return (
              <g key={`d-${k}`}>
                <g {...tipProps(tipDLab(a.name, b.name))}>
                  <rect x={DB_X - 2} y={y - 13} width={190} height={19} fill="none" pointerEvents="all" />
                  <text x={DB_X} y={y} className={s.t} style={{fontWeight: 600}}>
                    <tspan style={{fill: a.c}}>{a.name}</tspan>
                    <tspan style={{fill: MUTED}}>{' ↔ '}</tspan>
                    <tspan style={{fill: b.c}}>{b.name}</tspan>
                  </text>
                </g>
                <g {...tipProps(tipCalc(it.calc))}>
                  <rect x={W - 14 - 170} y={y - 12} width={170} height={17} fill="none" pointerEvents="all" />
                  <text x={W - 14} y={y} textAnchor="end" className={s.ts}>
                    {it.calc}
                  </text>
                  <TipMark x={W - 14} y={y} text={it.calc} size={11.5} anchor="end" dy={3} />
                </g>
                <g {...tipProps(tipDBar(a.name, b.name, it.d, it.bad))}>
                  <rect x={DB_X} y={y + 8} width={bw} height={DB_H} rx={4} fill={tint(it.c, 40)} stroke={it.c} strokeWidth={1.5} />
                  <rect x={DB_X} y={y + 8} width={bw + 52} height={DB_H} fill="none" pointerEvents="all" />
                  <text x={DB_X + bw + 8} y={y + 8 + DB_H / 2 + 4.5} className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums', fill: it.bad ? 'var(--vbad)' : BASE}}>
                    {it.d.toFixed(2)}
                  </text>
                </g>
              </g>
            );
          })}

          <Label x={14} y={SUM_Y} label="같은 내용인 글이 더 멀게 나옵니다" size={13} fill="var(--vbad)" tip={tipProps(TIP_SUM1)} />
          <g {...tipProps(TIP_SUM2)}>
            <rect x={12} y={SUM_Y + 8} width={400} height={18} fill="none" pointerEvents="all" />
            <text x={14} y={SUM_Y + 22} className={s.ts}>
              글이 길수록 횟수가 늘어 벡터가 길어지기 때문입니다
            </text>
            <TipMark x={14} y={SUM_Y + 22} text="글이 길수록 횟수가 늘어 벡터가 길어지기 때문입니다" size={11.5} anchor="start" dy={3} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
