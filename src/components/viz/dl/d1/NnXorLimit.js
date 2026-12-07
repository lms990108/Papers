import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// neural-network.md '배경': 점수 하나(곱해서 더한 값 하나)로는 XOR 네 점을 직선으로 가를 수 없고,
// 입력이 크면 사람이 특성을 골라 줘야 했다는 점, 그리고 단계를 겹치면 중간 값을 가중치가 정한다는 점을 한 장에 보여 주는 정적 그림.
// 색: 정답 0은 파랑(--va), 정답 1은 주황(--vb), 틀림은 빨강(--vbad), 사람이 하는 일은 주황, 가중치 단계는 파랑.
// 좌표: viewBox 460 x 382. 위 패널(XOR) y 0~214, 아래 패널(단계 비교) y 232부터.

const W = 460;
const H = 382;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// XOR 표
const PTS = [
  {x1: 0, x2: 0, y: 0},
  {x1: 1, x2: 1, y: 0},
  {x1: 0, x2: 1, y: 1},
  {x1: 1, x2: 0, y: 1},
];
// 직선 세 개: 두 끝점(입력 좌표계)과 풀이
const CUTS = [
  {n: '①', a: [0, 0.5], b: [0.5, 0], head: '왼쪽 아래 한 점 떼기', miss: '(1,1)이 틀림', tip: '① x₁ + x₂ = 0.5. (0,0) 하나를 한쪽에 두고 나머지 셋을 다른 쪽에 둡니다. 셋을 모두 1로 읽으면 정답이 0인 (1,1)이 틀립니다.'},
  {n: '②', a: [0.5, 1], b: [1, 0.5], head: '오른쪽 위 한 점 떼기', miss: '(0,0)이 틀림', tip: '② x₁ + x₂ = 1.5. (1,1) 하나를 한쪽에 두고 나머지 셋을 다른 쪽에 둡니다. 셋을 모두 1로 읽으면 정답이 0인 (0,0)이 틀립니다.'},
  {n: '③', a: [0.5, 0], b: [0.5, 1], head: '가운데를 세로로 가르기', miss: '두 점이 틀림', tip: '③ x₁ = 0.5. 왼쪽 두 점 (0,0)과 (0,1)은 정답이 0과 1이고 오른쪽 두 점도 1과 0이라서, 어느 쪽을 1로 읽어도 두 점이 틀립니다.'},
];

// 위 패널: 그래프
const PX = 46;
const PY = 36;
const PS = 150;
const u = (x1) => PX + x1 * PS;
const v = (x2) => PY + (1 - x2) * PS;
const R = 11;

// 오른쪽 표
const TB_X = 232;
const TB_Y = 46;
const TB_STEP = 44;

// 아래 패널: 단계 비교
const SLOT_W = 84;
const SLOT_GAP = 7;
const SLOT_X = (i) => 6 + i * (SLOT_W + SLOT_GAP);
const BOX_H = 40;
const ROW1_Y = 262;
const ROW2_Y = 332;

const ROW1 = [
  {name: '입력', sub: '784칸', kind: 'val', tip: '28×28 이미지를 펼친 수 784개입니다. 글이라면 token을 바꾼 벡터가 들어갑니다.'},
  {name: '특성 고르기', sub: '사람이', kind: 'human', tip: '입력에서 쓸 만한 수를 뽑는 일입니다. 글이면 "좋다가 몇 번 나왔나", 이미지면 "어두운 칸이 몇 개인가" 같은 수를 사람이 정해 줘야 했습니다.'},
  {name: '특성', sub: '고른 수', kind: 'val', tip: '사람이 골라 낸 수 몇 개입니다. 점수가 이 수에 달려 있어서, 잘못 고르면 가중치를 아무리 잘 찾아도 소용이 없습니다.'},
  {name: '곱하고 더함', sub: '가중치', kind: 'w', tip: '특성에 가중치를 곱해 더합니다. 단계는 이것 하나뿐이고, 가중치만 데이터로 정합니다.'},
  {name: '점수', sub: '1개', kind: 'val', tip: '곱해서 더한 결과 하나입니다. 이 점수로 답을 읽습니다.'},
];
const ROW2 = [
  {name: '입력', sub: '784칸', kind: 'val', tip: '28×28 이미지를 펼친 수 784개입니다. 이번에는 사람이 특성을 고르지 않고 그대로 넣습니다.'},
  {name: '곱하고 더함', sub: '가중치', kind: 'w', tip: '첫 단계입니다. 가중치가 입력을 곱하고 더해 중간 값을 만듭니다.'},
  {name: '중간 값', sub: '여러 칸', kind: 'mid', tip: '앞 단계가 만든 수들입니다. 어떤 수를 만들지도 가중치가 정하므로 사람이 고를 필요가 없습니다.'},
  {name: '곱하고 더함', sub: '가중치', kind: 'w', tip: '둘째 단계입니다. 앞 단계의 출력을 입력으로 받아 다시 곱하고 더합니다.'},
  {name: '점수', sub: '여러 개', kind: 'val', tip: '마지막 단계가 내는 점수입니다. 답이 여러 가지면 칸도 여러 개입니다.'},
];

const KIND = {
  val: {fill: 'var(--ifm-color-emphasis-100)', stroke: LINE, sw: 1.2},
  human: {fill: tint(CB, 18), stroke: CB, sw: 2},
  w: {fill: tint(CA, 16), stroke: CA, sw: 2},
  mid: {fill: tint('var(--vok)', 16), stroke: 'var(--vok)', sw: 2},
};

export default function NnXorLimit() {
  const {tipProps, tipLayer} = useSvgTip();

  const renderRow = (items, y, key) => (
    <g key={key}>
      {items.map((it, i) => {
        const k = KIND[it.kind];
        const cx = SLOT_X(i) + SLOT_W / 2;
        return (
          <g key={`${key}-${i}`} {...tipProps(it.tip)}>
            <rect x={SLOT_X(i)} y={y} width={SLOT_W} height={BOX_H} rx={7} fill={k.fill} stroke={k.stroke} strokeWidth={k.sw} />
            <text x={cx} y={y + 17} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              {it.name}
            </text>
            <TipMark x={cx} y={y + 17} text={it.name} bold dy={3} />
            <text x={cx} y={y + 33} textAnchor="middle" className={s.ts}>
              {it.sub}
            </text>
          </g>
        );
      })}
      {items.slice(0, -1).map((_, i) => (
        <line
          key={`${key}-ar-${i}`}
          x1={SLOT_X(i) + SLOT_W + 0.5}
          y1={y + BOX_H / 2}
          x2={SLOT_X(i + 1) - 1}
          y2={y + BOX_H / 2}
          stroke={MUTED}
          strokeWidth={1.5}
          markerEnd="url(#nxArrow)"
        />
      ))}
    </g>
  );

  return (
    <Viz
      title="점수 하나로는 안 되는 경우와, 단계를 겹치는 방법"
      caption="위: XOR는 두 입력 중 하나만 1일 때 정답이 1입니다. 세 직선은 대표적인 시도이고 다른 직선도 한 점 이상 틀립니다. 아래: 점수 하나만 쓰면 사람이 특성을 골라 줘야 했고, 단계를 겹치면 중간 값을 가중치가 정합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 XOR 네 점을 보여 준다. (0,0)과 (1,1)의 정답은 0이고 (0,1)과 (1,0)의 정답은 1이다. 직선 세 개를 그어도 각각 한 점 이상 틀린다. 아래 그림은 점수 하나를 내는 방식에서는 사람이 특성을 고르고, 단계를 겹치는 방식에서는 중간 값을 가중치가 정한다는 것을 비교한다."
        >
          <defs>
            <marker id="nxArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: XOR 네 점과 직선 시도 ---------- */}
          <text x={6} y={16} className={s.t} style={{fontWeight: 700}}>
            점수 하나로 XOR 가르기
          </text>

          <rect x={PX} y={PY} width={PS} height={PS} fill="none" stroke={LINE} strokeWidth={1.2} />
          {CUTS.map((c) => (
            <g key={`cut-${c.n}`} {...tipProps(c.tip)}>
              <line x1={u(c.a[0])} y1={v(c.a[1])} x2={u(c.b[0])} y2={v(c.b[1])} stroke={MUTED} strokeWidth={2} strokeDasharray="5 4" />
              <line x1={u(c.a[0])} y1={v(c.a[1])} x2={u(c.b[0])} y2={v(c.b[1])} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            </g>
          ))}
          {CUTS.map((c) => {
            const mx = (u(c.a[0]) + u(c.b[0])) / 2;
            const my = (v(c.a[1]) + v(c.b[1])) / 2;
            return (
              <g key={`tag-${c.n}`} {...tipProps(c.tip)}>
                <circle cx={mx} cy={my} r={9} fill={SURF} stroke={MUTED} strokeWidth={1.2} />
                <text x={mx} y={my + 4.5} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>
                  {c.n}
                </text>
              </g>
            );
          })}

          {PTS.map((p) => {
            const c = p.y === 1 ? CB : CA;
            return (
              <g key={`pt-${p.x1}${p.x2}`} {...tipProps(`입력 (${p.x1}, ${p.x2})의 정답은 ${p.y}입니다. XOR는 두 입력 중 하나만 1일 때 1입니다.`)}>
                <circle cx={u(p.x1)} cy={v(p.x2)} r={R} fill={tint(c, 30)} stroke={c} strokeWidth={2} />
                <text x={u(p.x1)} y={v(p.x2) + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                  {p.y}
                </text>
              </g>
            );
          })}

          {/* 눈금 */}
          <g {...tipProps('첫째 입력 x₁의 값입니다. 네 점은 x₁과 x₂가 각각 0 또는 1인 경우를 모두 모은 것입니다.')}>
            <text x={u(0)} y={PY + PS + 22} textAnchor="middle" className={s.ts}>0</text>
            <text x={u(1)} y={PY + PS + 22} textAnchor="middle" className={s.ts}>1</text>
            <text x={PX + PS / 2} y={PY + PS + 22} textAnchor="middle" className={s.ts}>x₁</text>
            <TipMark x={PX + PS / 2} y={PY + PS + 22} text="x₁" size={11.5} dy={3} />
          </g>
          <g {...tipProps('둘째 입력 x₂의 값입니다.')}>
            <text x={PX - 14} y={v(0) + 4} textAnchor="middle" className={s.ts}>0</text>
            <text x={PX - 14} y={v(1) + 4} textAnchor="middle" className={s.ts}>1</text>
            <text x={PX - 14} y={PY + PS / 2 + 4} textAnchor="middle" className={s.ts}>x₂</text>
            <TipMark x={PX - 14} y={PY + PS / 2 + 4} text="x₂" size={11.5} dy={3} />
          </g>

          {/* 오른쪽: 직선별 결과 */}
          <text x={TB_X} y={PY - 2} className={s.ts} style={{fontWeight: 700}}>
            직선을 그어 보면
          </text>
          {CUTS.map((c, i) => {
            const y = TB_Y + 14 + i * TB_STEP;
            return (
              <g key={`row-${c.n}`} {...tipProps(c.tip)}>
                <rect x={TB_X - 6} y={y - 16} width={W - TB_X - 2} height={TB_STEP - 8} rx={6} fill="none" stroke={LINE} strokeWidth={1} pointerEvents="all" />
                <text x={TB_X + 4} y={y + 2} className={s.t} style={{fontWeight: 700}}>
                  {c.n}
                </text>
                <text x={TB_X + 24} y={y + 2} className={s.t}>
                  {c.head}
                </text>
                <text x={TB_X + 24} y={y + 18} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
                  {c.miss}
                </text>
              </g>
            );
          })}
          <text x={TB_X - 2} y={TB_Y + 14 + 3 * TB_STEP + 6} className={s.t} style={{fontWeight: 700, fill: 'var(--vbad)'}}>
            어느 쪽으로 그어도
          </text>
          <text x={TB_X - 2} y={TB_Y + 14 + 3 * TB_STEP + 24} className={s.t} style={{fontWeight: 700, fill: 'var(--vbad)'}}>
            한 점 이상 틀립니다
          </text>

          <line x1={6} y1={226} x2={W - 6} y2={226} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 두 방식 비교 ---------- */}
          <text x={6} y={ROW1_Y - 12} className={s.t} style={{fontWeight: 700}}>
            점수 하나: 특성은 사람이 골라 넣음
          </text>
          {renderRow(ROW1, ROW1_Y, 'r1')}
          <text x={6} y={ROW2_Y - 9} className={s.t} style={{fontWeight: 700}}>
            단계 겹치기: 중간 값도 가중치가 정함
          </text>
          {renderRow(ROW2, ROW2_Y, 'r2')}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
