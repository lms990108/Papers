import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 거친(양자화) 거리만 믿으면 진짜 이웃이 밀려나고, 후보를 넉넉히 뽑아 원본으로 다시 점수를 내면 되돌아온다는 점을 보여 주는 정적 그림.
// 청크 8개 예: 질문과 가까운 상위 2개가 필요하고 oversampling 3배라서 후보 6개를 뽑는다(설명용 숫자).
// 왼쪽: 양자화본의 근사 거리 순위 8개(RAM). 오른쪽: 후보 6개를 원본 FP32로 다시 잰 정확한 거리 순위(디스크에서 읽음).
// 색: 놓칠 뻔한 진짜 이웃 A는 주황(--vb), 가짜 이웃 D는 빨강(--vbad), 최종 상위 2개 테두리는 초록(--vok), 후보는 파랑 띠(--va).
// 좌표: viewBox 460 x 396. 제목 y 22~40, 목록 y 56부터(줄 높이 28, 왼쪽 8줄, 오른쪽 6줄은 가운데 맞춤), 주석 y 300~.

const W = 460;
const H = 396;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const C_A = 'var(--vb)';
const C_D = 'var(--vbad)';
const C_OK = 'var(--vok)';
const C_CAND = 'var(--va)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 양자화본으로 잰 근사 거리 순서(작을수록 가까움)와, 원본으로 잰 정확한 거리
const APPROX = [
  {id: 'B', d: 0.14},
  {id: 'D', d: 0.19},
  {id: 'A', d: 0.22},
  {id: 'C', d: 0.27},
  {id: 'E', d: 0.33},
  {id: 'G', d: 0.45},
  {id: 'F', d: 0.48},
  {id: 'H', d: 0.6},
];
const TRUE_D = {A: 0.12, B: 0.15, C: 0.21, D: 0.3, E: 0.34, F: 0.41, G: 0.55, H: 0.62};
const N_CAND = 6;
const K = 2;

const ROW_H = 28;
const ROW_GAP = 2;
const TOP = 58;
const L_X = 20; // 왼쪽 목록 상자
const L_W = 150;
const R_X = 290; // 오른쪽 목록 상자
const R_W = 150;
const L_CX = L_X + L_W / 2;
const R_CX = R_X + R_W / 2;

const fmt2 = (x) => x.toFixed(2);
const idColor = (id) => (id === 'A' ? C_A : id === 'D' ? C_D : null);

// 오른쪽: 후보 6개를 정확한 거리 순으로
const RESCORED = APPROX.slice(0, N_CAND)
  .map((r) => ({id: r.id, d: TRUE_D[r.id]}))
  .sort((a, b) => a.d - b.d);

const leftY = (i) => TOP + i * (ROW_H + ROW_GAP);
const RIGHT_TOP = TOP + ((APPROX.length - N_CAND) * (ROW_H + ROW_GAP)) / 2;
const rightY = (j) => RIGHT_TOP + j * (ROW_H + ROW_GAP);

const tipLeftRow = (r, i) => {
  const td = TRUE_D[r.id];
  const base = `${r.id}: 양자화본으로 잰 근사 거리가 ${fmt2(r.d)}라서 ${i + 1}위입니다. 원본으로 재면 ${fmt2(td)}입니다.`;
  if (r.id === 'A') return `${base} 원본 기준으로는 질문과 가장 가까운 청크인데, 근사 거리만 보면 3위로 밀려 있습니다.`;
  if (r.id === 'D') return `${base} 원본 기준으로는 4위인데, 근사 거리 때문에 2위로 올라왔습니다.`;
  if (i >= N_CAND) return `${base} 후보 6개에 들지 못해 원본을 읽지 않습니다.`;
  return base;
};
const tipRightRow = (r, j) => `${r.id}: 원본 FP32로 다시 잰 정확한 거리가 ${fmt2(r.d)}라서 ${j + 1}위입니다.${j < K ? ' 최종 상위 2개에 들어갑니다.' : ''}`;

const TIP_HEAD_L = '압축한 양자화본입니다. 크기가 작아 RAM에 올려 두고, 질문과의 거리를 근사값으로 빠르게 셉니다. 거칠어서 순서가 일부 틀립니다.';
const TIP_HEAD_R = '후보로 뽑힌 청크의 원본 FP32 벡터를 디스크에서 읽어 정확한 거리로 다시 점수를 내는 단계입니다. 이것이 rescoring입니다.';
const TIP_BAND = '후보 6개입니다. 필요한 상위 2개의 3배를 넉넉히 뽑는 것이 oversampling 3배입니다.';

const NOTE_L = [
  {t: '근사 상위 2개 = B, D', tip: '근사 거리만 믿고 상위 2개를 고르면 B와 D가 됩니다. 정답(원본 기준 상위 2개)은 A와 B입니다.'},
  {t: 'A를 놓침 (recall 1/2)', tip: 'recall은 정확한 상위 K개 중 몇 개를 찾았는지입니다. 정답 A, B 중 B만 찾아 2개 중 1개입니다.', color: C_A},
];
const NOTE_R = [
  {t: '원본 상위 2개 = A, B', tip: '후보 6개만 원본으로 다시 재면 순서가 바로잡혀 정답과 같은 A, B가 위로 올라옵니다.'},
  {t: 'recall 2/2로 회복', tip: '정답 A, B를 모두 찾았습니다. 후보 6개 안에 A가 들어 있었기 때문에 가능한 결과입니다.', color: C_OK},
];

function Note({cx, y, item}) {
  return (
    <g {...item.tipProps}>
      <text x={cx} y={y} textAnchor="middle" className={s.t} style={{fontWeight: 600, fill: item.color || BASE}}>
        {item.t}
      </text>
      <TipMark x={cx} y={y} text={item.t} bold />
    </g>
  );
}

export default function QuantizationRescoreList() {
  const {tipProps, tipLayer} = useSvgTip();
  const lastL = leftY(APPROX.length - 1) + ROW_H;
  const noteY = lastL + 30;

  return (
    <Viz
      title="거친 거리로 뽑고 원본으로 다시 점수 내기"
      caption="청크 8개로 줄인 설명용 예입니다. 질문과 가까운 상위 2개가 필요하고 oversampling 3배라서 후보 6개를 뽑습니다. 왼쪽은 양자화본의 근사 거리 순위이고 오른쪽은 후보 6개를 원본으로 다시 잰 정확한 거리 순위입니다. 거리는 작을수록 질문에 가깝습니다. 선은 같은 청크를 이은 것이고, 주황 선이 놓칠 뻔한 진짜 이웃 A입니다. 빨강 D는 근사 거리 때문에 순위가 잘못 올라온 청크입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="청크 A부터 H까지 8개의 예. 양자화본의 근사 거리 순위는 B, D, A, C, E, G, F, H 순이다. 상위 2개만 고르면 B와 D가 되어 진짜 이웃 A를 놓친다. 후보를 3배인 6개 뽑으면 B, D, A, C, E, G가 들어 있고, 이 6개를 원본으로 다시 재면 A, B, C, D, E, G 순으로 바로잡혀 상위 2개가 A와 B가 된다."
        >
          {/* 제목 */}
          <g {...tipProps(TIP_HEAD_L)}>
            <text x={L_CX} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              양자화본 순위 (RAM)
            </text>
            <TipMark x={L_CX} y={22} text="양자화본 순위 (RAM)" bold />
          </g>
          <text x={L_CX} y={40} textAnchor="middle" className={s.ts}>
            근사 거리, 작을수록 가까움
          </text>
          <g {...tipProps(TIP_HEAD_R)}>
            <text x={R_CX} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              원본으로 다시 점수 (디스크)
            </text>
            <TipMark x={R_CX} y={22} text="원본으로 다시 점수 (디스크)" bold />
          </g>
          <text x={R_CX} y={40} textAnchor="middle" className={s.ts}>
            정확한 거리, 후보 6개만
          </text>

          {/* 후보 띠: 왼쪽 위 6줄 옆 */}
          <g {...tipProps(TIP_BAND)}>
            <rect x={L_X - 9} y={leftY(0)} width={4} height={leftY(N_CAND - 1) + ROW_H - leftY(0)} rx={2} fill={C_CAND} />
            <rect x={L_X - 14} y={leftY(0)} width={14} height={leftY(N_CAND - 1) + ROW_H - leftY(0)} fill="transparent" pointerEvents="all" />
          </g>

          {/* 선: 후보 6개만 오른쪽으로 이어진다 */}
          {APPROX.slice(0, N_CAND).map((r, i) => {
            const j = RESCORED.findIndex((x) => x.id === r.id);
            const x1 = L_X + L_W;
            const y1 = leftY(i) + ROW_H / 2;
            const x2 = R_X;
            const y2 = rightY(j) + ROW_H / 2;
            const c = idColor(r.id);
            return (
              <line
                key={`ln-${r.id}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={c || MUTED}
                strokeOpacity={c ? 0.95 : 0.45}
                strokeWidth={c ? 2.5 : 1.25}
                strokeLinecap="round"
                pointerEvents="none"
              />
            );
          })}

          {/* 왼쪽 목록 */}
          {APPROX.map((r, i) => {
            const y = leftY(i);
            const out = i >= N_CAND;
            const c = idColor(r.id);
            const top2 = i < K;
            return (
              <g key={`l-${r.id}`} opacity={out ? 0.5 : 1} {...tipProps(tipLeftRow(r, i))}>
                <rect
                  x={L_X}
                  y={y}
                  width={L_W}
                  height={ROW_H}
                  rx={6}
                  fill={c ? tint(c, 18) : SURF}
                  stroke={c || (out ? LINE : MUTED)}
                  strokeWidth={top2 ? 2.5 : 1.25}
                  strokeDasharray={out ? '4 3' : undefined}
                />
                <text x={L_X + 12} y={y + 19} className={s.ts}>
                  {`${i + 1}위`}
                </text>
                <text x={L_X + 52} y={y + 19} className={s.t} style={{fontWeight: 700, fill: c || BASE}}>
                  {r.id}
                </text>
                <text x={L_X + L_W - 12} y={y + 19} textAnchor="end" className={s.t} style={{fontVariantNumeric: 'tabular-nums'}}>
                  {fmt2(r.d)}
                </text>
                {out ? (
                  <text x={L_X + 88} y={y + 19} textAnchor="middle" className={s.ts}>
                    후보 밖
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* 오른쪽 목록 */}
          {RESCORED.map((r, j) => {
            const y = rightY(j);
            const c = idColor(r.id);
            const top2 = j < K;
            return (
              <g key={`r-${r.id}`} {...tipProps(tipRightRow(r, j))}>
                <rect
                  x={R_X}
                  y={y}
                  width={R_W}
                  height={ROW_H}
                  rx={6}
                  fill={top2 ? tint(C_OK, 16) : SURF}
                  stroke={top2 ? C_OK : MUTED}
                  strokeWidth={top2 ? 2.5 : 1.25}
                />
                <text x={R_X + 12} y={y + 19} className={s.ts}>
                  {`${j + 1}위`}
                </text>
                <text x={R_X + 52} y={y + 19} className={s.t} style={{fontWeight: 700, fill: c || BASE}}>
                  {r.id}
                </text>
                <text x={R_X + R_W - 12} y={y + 19} textAnchor="end" className={s.t} style={{fontVariantNumeric: 'tabular-nums'}}>
                  {fmt2(r.d)}
                </text>
              </g>
            );
          })}

          {/* 주석 */}
          <line x1={16} y1={noteY - 18} x2={W - 16} y2={noteY - 18} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />
          {NOTE_L.map((n, k) => (
            <Note key={`nl-${k}`} cx={L_CX} y={noteY + k * 22} item={{...n, tipProps: tipProps(n.tip)}} />
          ))}
          {NOTE_R.map((n, k) => (
            <Note key={`nr-${k}`} cx={R_CX} y={noteY + k * 22} item={{...n, tipProps: tipProps(n.tip)}} />
          ))}
          <text x={W / 2} y={noteY + 62} textAnchor="middle" className={s.ts}>
            {'파랑 띠 = 후보 6개 (상위 2개 × oversampling 3배)'}
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
