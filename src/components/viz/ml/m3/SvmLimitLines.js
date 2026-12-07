import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {clipLine} from './geom';

// 학습 점을 모두 맞히는 직선이 여러 개이고, 어느 것을 고르느냐에 따라 새 점의 판정이 갈리는 상황을 보여 주는 정적 그림.
// 점 8개와 직선 A(x1+x2=2.2, -1 클래스에 붙음), B(x1+x2=4, 한가운데), 새 점 (1.3, 1.1)(정답 -1). 아래 표에 직선별 거리와 새 점 판정.
// 좌표: viewBox 440 x 506. 범례 y 14, 그래프 상자 x 38~414, y 26~363, 표 y 386~498.

const W = 440;
const H = 506;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const CN = 'var(--va)'; // -1 클래스
const CP = 'var(--vb)'; // +1 클래스
const CA = 'var(--vc)'; // 직선 A
const CNEW = 'var(--vok)'; // 새 점
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 그래프 틀: x는 -0.5~5.2, y는 -0.5~4.6, 한 칸 66px
const XR = [-0.5, 5.2];
const YR = [-0.5, 4.6];
const SC = 66;
const GX = 38;
const GY = 26;
const GW = (XR[1] - XR[0]) * SC;
const GH = (YR[1] - YR[0]) * SC;
const X = (x) => GX + (x - XR[0]) * SC;
const Y = (y) => GY + (YR[1] - y) * SC;

const NEG = [[0, 0], [1, 0], [0, 1], [1, 1]];
const POS = [[3, 3], [4, 3], [3, 4], [4, 4]];
const T = [1.3, 1.1];

// 직선 x1 + x2 = c 의 점수는 (x1 + x2 - c) / sqrt(2)가 점에서 직선까지의 부호 있는 거리
const LINES = [
  {id: 'A', c: 2.2, color: CA, dash: '7 4', sw: 2.5, chipT: -0.2},
  {id: 'B', c: 4, color: BASE, dash: undefined, sw: 2.5, chipT: 0.1},
];
const dist = (c, p) => (p[0] + p[1] - c) / Math.SQRT2;
const f2 = (v) => Math.abs(v).toFixed(2);

// 직선별 값을 데이터에서 직접 계산한다.
const ROWS = LINES.map((ln) => {
  const dn = Math.min(...NEG.map((p) => Math.abs(dist(ln.c, p))));
  const dp = Math.min(...POS.map((p) => Math.abs(dist(ln.c, p))));
  const side = dist(ln.c, T) > 0 ? '+' : '−';
  return {...ln, dn, dp, side, right: side === '−'};
});

// 표
const TB_X = 10;
const TB_COLS = [54, 84, 94, 94, 94];
const TB_TITLE_Y = 394;
const TB_HEAD_Y = 402;
const TB_HEAD_H = 36;
const TB_ROW_Y = 442;
const TB_ROW_H = 28;
const colX = (j) => TB_X + TB_COLS.slice(0, j).reduce((a, b) => a + b, 0);
const colCx = (j) => colX(j) + (TB_COLS[j] - 2) / 2;

const TIP_HEAD = [
  '직선의 이름입니다. A는 x₁ + x₂ = 2.2, B는 x₁ + x₂ = 4인 직선입니다.',
  '두 직선 모두 학습 점 8개를 하나도 틀리지 않고 맞힙니다. 학습 점만 보면 둘을 가를 수 없습니다.',
  '−1 클래스 점 네 개 중 직선에 가장 가까운 점까지의 거리입니다. 값이 작을수록 직선이 −1 쪽 점에 바짝 붙어 있습니다.',
  '+1 클래스 점 네 개 중 직선에 가장 가까운 점까지의 거리입니다. 값이 작을수록 직선이 +1 쪽 점에 바짝 붙어 있습니다.',
  '학습에 쓰지 않은 새 점 (1.3, 1.1)의 판정입니다. 이 점의 정답은 −1입니다.',
];

function Chip({cx, cy, id, color, tip}) {
  return (
    <g {...tip}>
      <circle cx={cx} cy={cy} r={11} fill={SURF} stroke={color} strokeWidth={2} />
      <text x={cx} y={cy + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: color}}>
        {id}
      </text>
    </g>
  );
}

export default function SvmLimitLines() {
  const {tipProps, tipLayer} = useSvgTip();
  const tipLine = (r) =>
    r.id === 'A'
      ? `직선 A: x₁ + x₂ = 2.2입니다. 학습 점은 모두 맞히지만 −1 클래스의 점 (1, 1)에서 0.14, +1 클래스의 점 (3, 3)에서 ${f2(r.dp)} 떨어져 −1 쪽에 바짝 붙어 있습니다.`
      : `직선 B: x₁ + x₂ = 4입니다. 두 클래스 사이 한가운데를 지나서 (1, 1)과 (3, 3) 모두에서 ${f2(r.dn)} 떨어져 있습니다.`;
  const tipPoint = (p, cls) => {
    const base = `${cls} 클래스 학습 점 (${p[0]}, ${p[1]})입니다.`;
    if (p[0] === 1 && p[1] === 1) return `${base} −1 클래스에서 두 직선 모두에 가장 가까운 점입니다. A까지 0.14, B까지 1.41입니다.`;
    if (p[0] === 3 && p[1] === 3) return `${base} +1 클래스에서 두 직선 모두에 가장 가까운 점입니다. A까지 2.69, B까지 1.41입니다.`;
    return `${base} 두 직선 모두 이 점을 정답 쪽에 놓습니다.`;
  };

  return (
    <Viz
      title="학습 점을 모두 맞히는 직선이 둘 있을 때"
      caption="점 8개는 본문의 8점 예입니다. 직선 A는 −1 클래스에 바짝 붙어 있고, 직선 B는 두 클래스의 한가운데를 지납니다. 둘 다 학습 점 8개를 모두 맞히지만 초록 네모(새 점)의 판정은 갈립니다. 표의 거리는 점에서 직선까지의 수직 거리입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="점 여덟 개와 두 직선 A, B. −1 클래스는 (0,0), (1,0), (0,1), (1,1)이고 +1 클래스는 (3,3), (4,3), (3,4), (4,4)이다. 직선 A는 x1+x2=2.2로 −1 클래스에 바짝 붙어 있고 직선 B는 x1+x2=4로 한가운데를 지난다. 둘 다 학습 점 8개를 모두 맞힌다. 새 점 (1.3, 1.1)은 정답이 −1인데 A는 +1로 틀리고 B는 −1로 맞힌다. 표에서 A는 −1 쪽 점까지 0.14, +1 쪽 점까지 2.69이고 B는 둘 다 1.41이다."
        >
          {/* ---------- 범례 ---------- */}
          <g {...tipProps('−1 클래스입니다. 정답이 −1인 학습 점이고 왼쪽 아래에 모여 있습니다.')}>
            <circle cx={46} cy={11} r={5} fill={CN} />
            <text x={56} y={15} className={s.ts}>
              −1 클래스
            </text>
            <TipMark x={56} y={15} text="−1 클래스" size={11.5} anchor="start" />
          </g>
          <g {...tipProps('+1 클래스입니다. 정답이 +1인 학습 점이고 오른쪽 위에 모여 있습니다.')}>
            <circle cx={140} cy={11} r={5} fill={CP} />
            <text x={150} y={15} className={s.ts}>
              +1 클래스
            </text>
            <TipMark x={150} y={15} text="+1 클래스" size={11.5} anchor="start" />
          </g>
          <g {...tipProps('새 점입니다. 학습에 쓰지 않은 점 (1.3, 1.1)이고 정답은 −1입니다. 어느 직선이 이 점을 맞히는지 아래 표에서 비교합니다.')}>
            <rect x={232} y={6} width={9} height={9} fill={CNEW} />
            <text x={246} y={15} className={s.ts}>
              새 점
            </text>
            <TipMark x={246} y={15} text="새 점" size={11.5} anchor="start" />
          </g>

          {/* ---------- 그래프 ---------- */}
          <rect x={GX} y={GY} width={GW} height={GH} fill="none" stroke={LINE} strokeWidth={1} />
          {[0, 1, 2, 3, 4].map((v) => (
            <g key={`grid-${v}`}>
              <line x1={X(v)} y1={GY} x2={X(v)} y2={GY + GH} stroke={LINE} strokeWidth={0.7} strokeDasharray="2 4" />
              <line x1={GX} y1={Y(v)} x2={GX + GW} y2={Y(v)} stroke={LINE} strokeWidth={0.7} strokeDasharray="2 4" />
              <text x={X(v)} y={GY + GH + 14} textAnchor="middle" className={s.ts}>
                {v}
              </text>
              <text x={GX - 6} y={Y(v) + 4} textAnchor="end" className={s.ts}>
                {v}
              </text>
            </g>
          ))}
          <g {...tipProps('x₁은 점의 가로 값입니다. 점 (3, 4)는 x₁ = 3, x₂ = 4라서 오른쪽으로 3, 위로 4 간 곳에 있습니다.')}>
            <text x={GX + GW - 4} y={GY + GH - 6} textAnchor="end" className={s.t} style={{fontWeight: 700}}>
              x₁
            </text>
            <TipMark x={GX + GW - 4} y={GY + GH - 6} text="x₁" bold anchor="end" />
          </g>
          <g {...tipProps('x₂는 점의 세로 값입니다. 점 (3, 4)의 x₂는 4입니다.')}>
            <text x={GX + GW - 6} y={GY + 16} textAnchor="end" className={s.t} style={{fontWeight: 700}}>
              x₂
            </text>
            <TipMark x={GX + GW - 6} y={GY + 16} text="x₂" bold anchor="end" />
          </g>

          {/* 직선 A, B */}
          {ROWS.map((r) => {
            const q = clipLine(1, 1, -r.c, XR[0], XR[1], YR[0], YR[1]);
            if (!q) return null;
            const cx = X(r.chipT);
            const cy = Y(r.c - r.chipT);
            const tip = tipProps(tipLine(r));
            return (
              <g key={`ln-${r.id}`}>
                <g {...tip}>
                  <line x1={X(q[0][0])} y1={Y(q[0][1])} x2={X(q[1][0])} y2={Y(q[1][1])} stroke={r.color} strokeWidth={r.sw} strokeDasharray={r.dash} />
                  <line x1={X(q[0][0])} y1={Y(q[0][1])} x2={X(q[1][0])} y2={Y(q[1][1])} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                </g>
                <Chip cx={cx} cy={cy} id={r.id} color={r.color} tip={tip} />
              </g>
            );
          })}

          {/* 학습 점 */}
          {[...NEG.map((p) => [p, '−1', CN, '−']), ...POS.map((p) => [p, '+1', CP, '+'])].map(([p, cls, color, mark]) => (
            <g key={`pt-${p[0]}-${p[1]}`} {...tipProps(tipPoint(p, cls))}>
              <circle cx={X(p[0])} cy={Y(p[1])} r={8} fill={color} />
              <text x={X(p[0])} y={Y(p[1]) + 4.3} textAnchor="middle" style={{fill: '#fff', fontSize: 12, fontWeight: 700, pointerEvents: 'none'}}>
                {mark}
              </text>
            </g>
          ))}

          {/* 새 점: 직선 A와 B 사이 빈 곳에 이름표를 두고 짧게 이어 준다 */}
          <line x1={152} y1={226} x2={X(T[0]) - 2} y2={Y(T[1]) - 8} stroke={CNEW} strokeWidth={1.2} />
          <g {...tipProps('새 점 (1.3, 1.1)입니다. 정답은 −1이지만 직선 A는 점수가 0.14만큼 + 쪽이라 +1로 틀립니다. 직선 B는 −1로 맞힙니다.')}>
            <rect x={X(T[0]) - 6.5} y={Y(T[1]) - 6.5} width={13} height={13} fill={CNEW} stroke={SURF} strokeWidth={1.5} />
            <text x={150} y={207} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: CNEW}}>
              새 점
            </text>
            <TipMark x={150} y={207} text="새 점" bold />
            <text x={150} y={221} textAnchor="middle" className={s.ts} style={{fill: CNEW}}>
              (정답 −)
            </text>
          </g>

          {/* ---------- 표 ---------- */}
          <text x={W / 2} y={TB_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            두 직선 비교
          </text>
          {[
            ['직선', ''],
            ['학습 점', '8개 중 맞힘'],
            ['−쪽 점까지', '가장 짧은 거리'],
            ['+쪽 점까지', '가장 짧은 거리'],
            ['새 점', '(정답 −) 판정'],
          ].map((h, j) => (
            <g key={`th-${j}`} {...tipProps(TIP_HEAD[j])}>
              <rect x={colX(j)} y={TB_HEAD_Y} width={TB_COLS[j] - 2} height={TB_HEAD_H} rx={5} fill={tint(BASE, 6)} stroke={LINE} strokeWidth={1} />
              <text x={colCx(j)} y={h[1] ? TB_HEAD_Y + 15 : TB_HEAD_Y + 22} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                {h[0]}
              </text>
              <TipMark x={colCx(j)} y={h[1] ? TB_HEAD_Y + 15 : TB_HEAD_Y + 22} text={h[0]} size={11.5} bold dy={3} />
              {h[1] ? (
                <text x={colCx(j)} y={TB_HEAD_Y + 29} textAnchor="middle" className={s.ts}>
                  {h[1]}
                </text>
              ) : null}
            </g>
          ))}

          {ROWS.map((r, i) => {
            const y = TB_ROW_Y + i * TB_ROW_H;
            const cells = [
              null,
              {text: '8개', tip: '학습 점 8개를 모두 맞힙니다. 이 표에서는 A와 B가 같습니다.'},
              {text: f2(r.dn), tip: `직선 ${r.id}에서 −1 클래스의 가장 가까운 점 (1, 1)까지 ${f2(r.dn)}입니다.`},
              {text: f2(r.dp), tip: `직선 ${r.id}에서 +1 클래스의 가장 가까운 점 (3, 3)까지 ${f2(r.dp)}입니다.`},
              {
                text: `${r.side} ${r.right ? '맞음' : '틀림'}`,
                tip: r.right
                  ? `직선 ${r.id}는 새 점을 −1로 판정합니다. 새 점의 점수가 −쪽이라 정답과 같습니다.`
                  : `직선 ${r.id}는 새 점을 +1로 판정합니다. x₁ + x₂ = 1.3 + 1.1 = 2.4가 2.2보다 커서 + 쪽이고, 정답 −1과 다릅니다.`,
                color: r.right ? CNEW : CBAD,
                bold: true,
              },
            ];
            return (
              <g key={`tr-${r.id}`}>
                <g {...tipProps(tipLine(r))}>
                  <rect x={colX(0)} y={y} width={TB_COLS[0] - 2} height={TB_ROW_H - 2} rx={5} fill="none" stroke={LINE} strokeWidth={1} pointerEvents="all" />
                  <circle cx={colCx(0)} cy={y + (TB_ROW_H - 2) / 2} r={9} fill={SURF} stroke={r.color} strokeWidth={1.8} />
                  <text x={colCx(0)} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: r.color}}>
                    {r.id}
                  </text>
                </g>
                {cells.slice(1).map((c, k) => {
                  const j = k + 1;
                  return (
                    <g key={`tc-${r.id}-${j}`} {...tipProps(c.tip)}>
                      <rect
                        x={colX(j)}
                        y={y}
                        width={TB_COLS[j] - 2}
                        height={TB_ROW_H - 2}
                        rx={5}
                        fill={c.color ? tint(c.color, 12) : 'none'}
                        stroke={c.color || LINE}
                        strokeWidth={1}
                        pointerEvents="all"
                      />
                      <text x={colCx(j)} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: c.bold ? 700 : 400, fill: c.color || BASE, fontVariantNumeric: 'tabular-nums'}}>
                        {c.text}
                      </text>
                      <TipMark x={colCx(j)} y={y + 18} text={c.text} bold={!!c.bold} dy={3} />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
