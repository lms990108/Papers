import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 prompt("고양이")에 정답이 둘(왼쪽을 보는 고양이 = 밝기 1, 오른쪽을 보는 고양이 = 밝기 0)일 때,
// 위: 한 번에 한 장을 내놓게 학습하면 제곱 오차를 가장 줄이는 답이 평균 0.5(두 고양이가 겹친 흐릿한 그림)임을 보이고,
// 아래: 잡음에서 여러 step으로 가면 한쪽 정답으로 도착함을 보이는 정적 그림. 오차값은 본문의 한 칸 예(0.5² + 0.5² = 0.5, 1)와 같다.
// 색: 고양이는 보라(--vc), 가장 작은 오차 막대는 초록(--vok), 나머지 막대는 회색, 흐릿한 결과 글자는 빨강(--vbad).
// 좌표: viewBox 460 x 408. 위 제목 y 16, 타일 y 28~98, 캡션 y 114와 128, 막대 제목 y 156, 막대 바닥 y 214, 막대 라벨 y 230, 오른쪽 글 y 182~242, 구분선 y 254, 아래 제목 y 274, 타일 y 280~350, 캡션 y 366, 맺음말 y 394.

const W = 460;
const H = 408;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const CC = 'var(--vc)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TW = 96;
const TH = 70;
const NX = 12; // 잡음 격자 칸 수
const NY = 8;

// 고양이 한 마리. dir -1이면 왼쪽을, +1이면 오른쪽을 본다. 타일 가운데 (cx, cy) 기준.
function Cat({cx, cy, dir, op}) {
  const hx = cx + dir * 15;
  const hy = cy - 6;
  const bx = cx - dir * 6;
  const by = cy + 9;
  return (
    <g opacity={op} fill={CC} stroke={CC}>
      <path d={`M${bx - dir * 20} ${by - 2} Q${bx - dir * 36} ${by - 6} ${bx - dir * 32} ${by - 24}`} fill="none" strokeWidth={4} strokeLinecap="round" />
      <ellipse cx={bx} cy={by} rx={23} ry={13} strokeWidth={0} />
      <rect x={bx - 14} y={by + 8} width={5} height={11} strokeWidth={0} />
      <rect x={bx + 8} y={by + 8} width={5} height={11} strokeWidth={0} />
      <circle cx={hx} cy={hy} r={12} strokeWidth={0} />
      <polygon points={`${hx - 10},${hy - 5} ${hx - 8},${hy - 19} ${hx - 1},${hy - 10}`} strokeWidth={0} />
      <polygon points={`${hx + 10},${hy - 5} ${hx + 8},${hy - 19} ${hx + 1},${hy - 10}`} strokeWidth={0} />
      <circle cx={hx + dir * 5} cy={hy - 2} r={2} fill={SURF} strokeWidth={0} />
    </g>
  );
}

// 잡음 격자: level이 1이면 칸마다 어두운 얼룩이 가득, 0이면 없다.
function Noise({x, y, level}) {
  if (level <= 0) return null;
  const cw = TW / NX;
  const ch = TH / NY;
  const cells = [];
  for (let j = 0; j < NY; j += 1) {
    for (let i = 0; i < NX; i += 1) {
      const a = ((i * 37 + j * 91 + i * j * 13) % 100) / 100;
      cells.push(<rect key={`${i}-${j}`} x={x + i * cw} y={y + j * ch} width={cw} height={ch} fill={BASE} fillOpacity={0.55 * level * a} />);
    }
  }
  return <g pointerEvents="none">{cells}</g>;
}

function Tile({x, y, cats, noise = 0, tip, stroke = LINE}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={TW} height={TH} rx={6} fill={SURF} stroke={stroke} strokeWidth={1.5} />
      {cats.map((c, i) => (
        <Cat key={i} cx={x + TW / 2} cy={y + TH / 2 + 2} dir={c.dir} op={c.op} />
      ))}
      <Noise x={x} y={y} level={noise} />
      <rect x={x} y={y} width={TW} height={TH} rx={6} fill="none" pointerEvents="all" />
    </g>
  );
}

function Txt({x, y, text, tip, size = 13, bold = false, fill, anchor = 'start', cls = 't'}) {
  return (
    <g {...tip}>
      <text x={x} y={y} textAnchor={anchor} className={s[cls]} style={{fontSize: size, fontWeight: bold ? 700 : 500, fill}}>
        {text}
      </text>
      <TipMark x={x} y={y} text={text} size={size} bold={bold} anchor={anchor} />
    </g>
  );
}

// 위 패널 배치
const A_X = 49;
const B_X = 159;
const OUT_X = 307;
const T1_Y = 28;

// 막대
const BAR_BASE = 214;
const BAR_UNIT = 40; // 오차 1일 때의 높이
const BARS = [
  {cx: 60, ans: '0', err: 1, tip: '답을 0으로 내면 왼쪽 정답(1)과의 오차가 1 × 1 = 1이고 오른쪽 정답(0)과의 오차는 0이라, 합이 1입니다.'},
  {cx: 140, ans: '0.5', err: 0.5, best: true, tip: '답을 0.5로 내면 두 정답과의 오차가 각각 0.5 × 0.5 = 0.25이고, 합이 0.5로 셋 중 가장 작습니다.'},
  {cx: 220, ans: '1', err: 1, tip: '답을 1로 내면 왼쪽 정답(1)과의 오차는 0이고 오른쪽 정답(0)과의 오차가 1이라, 합이 1입니다.'},
];

// 아래 패널 배치
const B2_Y = 280;
const STEPS = [
  {label: '잡음', noise: 1, cat: 0, tip: '시작은 무작위로 뽑은 잡음입니다. 아직 고양이가 보이지 않습니다.'},
  {label: 'step 1', noise: 0.65, cat: 0.25, tip: '한 step 가고 나면 잡음이 줄고 한쪽으로 기운 윤곽이 조금 보입니다. 시작 잡음이 어느 정답 쪽으로 갈지를 정해 줍니다.'},
  {label: 'step 3', noise: 0.3, cat: 0.65, tip: '세 step쯤 가면 오른쪽을 보는 고양이가 뚜렷해집니다. 왼쪽 고양이와 섞이지 않습니다.'},
  {label: '도착', noise: 0, cat: 1, tip: '마지막 step에서 깨끗한 한 장에 도착합니다. 두 고양이의 평균이 아니라 둘 중 하나입니다.'},
];
const ST_X0 = 14;
const ST_PITCH = TW + 16;

export default function GenerationAverageBlur() {
  const {tipProps, tipLayer} = useSvgTip();
  const arrow = (x1, y1, x2, y2) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#gabArrow)" />;

  return (
    <Viz
      title="정답이 둘일 때 한 번에 내놓으면 흐릿해지고, 여러 step으로 가면 하나에 도착합니다"
      caption="prompt가 같아도 맞는 그림이 둘입니다. 왼쪽을 보는 고양이를 밝기 1, 오른쪽을 보는 고양이를 밝기 0이라고 줄여 봅니다(이미지 한 칸의 값). 위쪽은 한 번에 한 장을 내놓게 학습할 때의 오차이고, 아래쪽은 잡음에서 여러 step으로 가는 모습입니다. 막대의 높이는 오차에 비례합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 prompt 고양이의 정답이 왼쪽을 보는 고양이(밝기 1)와 오른쪽을 보는 고양이(밝기 0) 둘일 때, 한 번에 한 장을 내놓으면 오차를 가장 줄이는 답이 평균 0.5이고 두 고양이가 겹친 흐릿한 그림이 되는 것을 보여 준다. 답이 0이나 1이면 오차의 합이 1이고 0.5이면 0.5이다. 아래쪽은 잡음에서 여러 step에 걸쳐 오른쪽을 보는 고양이 하나에 도착하는 모습이다."
        >
          <defs>
            <marker id="gabArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위: 한 번에 ---------- */}
          <Txt x={8} y={16} text="한 번에 한 장을 내놓게 학습하면" bold tip={tipProps('prompt를 받아 이미지 전체를 한 번에 내놓도록 학습하는 방식입니다. 같은 prompt에 맞는 그림이 여럿이면 그 평균에 가까운 답으로 모입니다.')} />

          <Tile x={A_X} y={T1_Y} cats={[{dir: -1, op: 1}]} tip={tipProps('정답 A입니다. 왼쪽을 보는 고양이이고, 한 칸의 밝기로 줄이면 1입니다.')} />
          <Tile x={B_X} y={T1_Y} cats={[{dir: 1, op: 1}]} tip={tipProps('정답 B입니다. 오른쪽을 보는 고양이이고, 한 칸의 밝기로 줄이면 0입니다. 같은 prompt에 A와 B 모두 맞는 그림입니다.')} />
          {arrow(A_X + 2 * TW + 14 + 10, T1_Y + TH / 2 + 4, OUT_X - 8, T1_Y + TH / 2 + 4)}
          <Txt x={(A_X + 2 * TW + 24 + OUT_X - 8) / 2} y={T1_Y + TH / 2 - 8} text="한 번에" size={11.5} cls="ts" anchor="middle" tip={tipProps('두 정답을 보고 한 장의 답을 한 번에 정하는 과정입니다. 제곱 오차를 가장 작게 하는 답이 학습의 목표가 됩니다.')} />
          <Tile
            x={OUT_X}
            y={T1_Y}
            cats={[
              {dir: -1, op: 0.5},
              {dir: 1, op: 0.5},
            ]}
            stroke={BAD}
            tip={tipProps('나온 그림입니다. 한 칸으로 보면 답이 평균 0.5이고, 이미지 전체로는 두 고양이가 반씩 겹친 흐릿한 그림입니다.')}
          />

          <text x={A_X + TW / 2} y={T1_Y + TH + 16} textAnchor="middle" className={s.ts}>
            정답 A
          </text>
          <text x={A_X + TW / 2} y={T1_Y + TH + 30} textAnchor="middle" className={s.ts}>
            밝기 1
          </text>
          <text x={B_X + TW / 2} y={T1_Y + TH + 16} textAnchor="middle" className={s.ts}>
            정답 B
          </text>
          <text x={B_X + TW / 2} y={T1_Y + TH + 30} textAnchor="middle" className={s.ts}>
            밝기 0
          </text>
          <text x={OUT_X + TW / 2} y={T1_Y + TH + 16} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 700}}>
            나온 그림
          </text>
          <text x={OUT_X + TW / 2} y={T1_Y + TH + 30} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 700}}>
            밝기 0.5
          </text>

          {/* 오차 막대 */}
          <Txt x={8} y={156} text="답을 하나만 낼 때 두 정답에 대한 제곱 오차의 합" size={12} cls="ts" tip={tipProps('제곱 오차는 답과 정답의 차이를 제곱한 값입니다. 정답이 둘이므로 두 정답에 대한 오차를 더합니다.')} />
          <line x1={20} y1={BAR_BASE} x2={250} y2={BAR_BASE} stroke={LINE} strokeWidth={1.5} />
          {BARS.map((b) => {
            const h = b.err * BAR_UNIT;
            return (
              <g key={b.ans} {...tipProps(b.tip)}>
                <rect x={b.cx - 18} y={BAR_BASE - h} width={36} height={h} rx={3} fill={b.best ? tint(OK, 40) : tint(MUTED, 22)} stroke={b.best ? OK : MUTED} strokeWidth={b.best ? 2 : 1.2} />
                <text x={b.cx} y={BAR_BASE - h - 5} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: b.best ? OK : undefined}}>
                  {b.err}
                </text>
                <text x={b.cx} y={BAR_BASE + 16} textAnchor="middle" className={s.ts}>
                  {`답 ${b.ans}`}
                </text>
                <TipMark x={b.cx} y={BAR_BASE + 16} text={`답 ${b.ans}`} size={11.5} />
                <rect x={b.cx - 24} y={BAR_BASE - BAR_UNIT - 20} width={48} height={BAR_UNIT + 40} fill="none" pointerEvents="all" />
              </g>
            );
          })}

          <Txt x={280} y={182} text="오차가 가장 작은 답은" size={12.5} tip={tipProps('학습은 오차를 줄이는 쪽으로 가므로, 한 번에 내놓는 답은 이 값으로 모입니다.')} />
          <Txt x={280} y={200} text="0.5(평균)입니다" size={12.5} bold fill={OK} tip={tipProps('두 정답 1과 0의 평균입니다. 어느 한쪽 고양이가 아니라 둘이 반반 섞인 값입니다.')} />
          <Txt x={280} y={224} text="→ 이미지 전체로는" size={12.5} tip={tipProps('한 칸에서 일어난 일이 이미지의 모든 칸에서 일어납니다.')} />
          <Txt x={280} y={242} text="흐릿한 그림" size={12.5} bold fill={BAD} tip={tipProps('왼쪽 고양이와 오른쪽 고양이가 겹쳐 어느 쪽도 아닌 그림입니다.')} />

          <line x1={16} y1={254} x2={W - 16} y2={254} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 여러 step ---------- */}
          <Txt x={8} y={274} text="여러 step으로 나누면" bold tip={tipProps('잡음에서 시작해 step마다 지금 값에서 갈 방향만 맞히는 방식입니다. diffusion과 flow가 이 방식입니다.')} />
          {STEPS.map((st, i) => {
            const x = ST_X0 + i * ST_PITCH;
            return (
              <g key={st.label}>
                <Tile x={x} y={B2_Y} cats={[{dir: 1, op: st.cat}]} noise={st.noise} tip={tipProps(st.tip)} stroke={i === STEPS.length - 1 ? OK : LINE} />
                <text x={x + TW / 2} y={B2_Y + TH + 16} textAnchor="middle" className={s.ts} style={{fontWeight: i === STEPS.length - 1 ? 700 : 500}}>
                  {st.label}
                </text>
                {i < STEPS.length - 1 ? arrow(x + TW + 3, B2_Y + TH / 2, x + ST_PITCH - 3, B2_Y + TH / 2) : null}
              </g>
            );
          })}
          <Txt
            x={W / 2}
            y={B2_Y + TH + 44}
            text="시작 잡음이 어느 정답으로 갈지를 정해 줍니다"
            size={12.5}
            bold
            fill={OK}
            anchor="middle"
            tip={tipProps('시작 잡음이 어느 쪽 고양이에 가까운지에 따라 가는 방향이 정해지므로, 두 고양이의 평균으로 뭉개지지 않습니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
