import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 층 1은 2를 곱하고 층 2는 3을 곱한다(layer.md 본문 '계산'의 예).
// 활성화가 없으면 출력 = 3 × (2 × x) = 6x, 한 층(×6)과 같다.
// ReLU가 있으면 출력 = 3 × max(0, 2x). 음수 입력은 0이 되고 양수 입력은 6x다.

const XS = [-2, -1, 0, 1, 2];
const A = 2; // 층 1
const B = 3; // 층 2

const W = 520;
const H = 362;

// 위쪽 흐름도
const BOX_Y = 30;
const BOX_H = 44;
const MID_Y = BOX_Y + BOX_H / 2;
const VW = 56; // 값 상자 폭
const OW = 76; // 연산 상자 폭
const GAP = 8;
const V0 = 10;
const OP1 = V0 + VW + GAP;
const V1 = OP1 + OW + GAP;
const OP2 = V1 + VW + GAP;
const V2 = OP2 + OW + GAP;
const OP3 = V2 + VW + GAP;
const V3 = OP3 + OW + GAP;

// 아래쪽 그래프: x는 -2..2, y는 -13..13
const PL = 46; // plot left
const PR = 486; // plot right
const PT = 132; // plot top
const PB = 316; // plot bottom
const CX = (PL + PR) / 2;
const UX = 100; // x 한 칸의 픽셀
const UY = (PB - PT) / 26;
const CY = (PT + PB) / 2;
const px = (x) => CX + x * UX;
const py = (y) => CY - y * UY;

const mix = (c, p) => `color-mix(in srgb, var(${c}) ${p}%, transparent)`;
const num = (v) => String(v + 0);

function run(x, mode) {
  const a = A * x;
  const act = mode === 'relu' ? Math.max(0, a) : a;
  return {a, act, out: B * act, line: A * B * x};
}

function Arrow({x}) {
  return (
    <g>
      <line x1={x} y1={MID_Y} x2={x + GAP - 1} y2={MID_Y} stroke="var(--ifm-color-emphasis-600)" strokeWidth={1.5} />
      <polygon points={`${x + GAP},${MID_Y} ${x + GAP - 4},${MID_Y - 3.5} ${x + GAP - 4},${MID_Y + 3.5}`} fill="var(--ifm-color-emphasis-600)" />
    </g>
  );
}

function ValueBox({x, label, value, accent, bad, tip, tp}) {
  const stroke = bad ? 'var(--vbad)' : accent ? 'var(--vc)' : 'var(--ifm-color-emphasis-400)';
  const fill = bad ? mix('--vbad', 18) : accent ? mix('--vc', 16) : 'var(--ifm-color-emphasis-100)';
  return (
    <g {...(tip && tp ? tp(tip) : {})}>
      <text x={x + VW / 2} y={BOX_Y - 8} textAnchor="middle" className={s.ts}>{label}</text>
      {tip ? <TipMark x={x + VW / 2} y={BOX_Y - 8} text={label} size={11.5} dy={3} /> : null}
      <rect x={x} y={BOX_Y} width={VW} height={BOX_H} rx={6} fill={fill} stroke={stroke} strokeWidth={accent || bad ? 2 : 1} />
      <text x={x + VW / 2} y={MID_Y + 6} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 17}}>{num(value)}</text>
    </g>
  );
}

function OpBox({x, name, op, kind, tip, tp}) {
  const styleByKind = {
    layer: {fill: mix('--va', 14), stroke: 'var(--va)', dash: undefined},
    relu: {fill: mix('--vb', 22), stroke: 'var(--vb)', dash: undefined},
    off: {fill: 'none', stroke: 'var(--ifm-color-emphasis-400)', dash: '4 3'},
  }[kind];
  return (
    <g {...(tip && tp ? tp(tip) : {})}>
      <rect x={x} y={BOX_Y} width={OW} height={BOX_H} rx={6} fill={styleByKind.fill} stroke={styleByKind.stroke} strokeWidth={1.5} strokeDasharray={styleByKind.dash} />
      <text x={x + OW / 2} y={BOX_Y + 17} textAnchor="middle" className={s.ts}>{name}</text>
      <text x={x + OW / 2} y={BOX_Y + 36} textAnchor="middle" className={s.t} style={{fontWeight: 700, opacity: kind === 'off' ? 0.6 : 1}}>{op}</text>
    </g>
  );
}

export default function StackCollapse() {
  const [mode, setMode] = useState('none');
  const [i, setI] = useState(1);

  const x = XS[i];
  const r = run(x, mode);
  const relu = mode === 'relu';
  const clipped = relu && r.a < 0;
  const differs = r.out !== r.line;

  const curve = relu
    ? [[-2, 0], [0, 0], [2, B * A * 2]]
    : [[-2, A * B * -2], [2, A * B * 2]];
  const curvePts = curve.map(([cx, cy]) => `${px(cx)},${py(cy)}`).join(' ');

  let note;
  if (!relu) {
    note = `입력 ${x}가 층 1을 지나 ${num(r.a)}이 되고, 층 2를 지나 ${num(r.out)}이 됩니다. 활성화가 없어서 두 층은 6을 곱하는 한 층과 같고, 그래프도 직선 하나입니다. ReLU를 넣어 보세요.`;
  } else if (clipped) {
    note = `입력 ${x}가 층 1을 지나 ${num(r.a)}이 되고, ReLU가 0으로 자릅니다. 층 2는 0에 3을 곱해도 0입니다. 6배 한 층이라면 ${num(r.line)}이 나올 자리입니다.`;
  } else if (x === 0) {
    note = '입력 0은 어느 쪽이든 0이라 두 선이 만납니다. 꺾이는 곳이 바로 여기입니다. 음수 쪽으로 옮겨 보세요.';
  } else {
    note = `입력 ${x}가 층 1을 지나 ${num(r.a)}이 되고, ReLU를 그대로 지나 층 2에서 ${num(r.out)}이 됩니다. 양수 쪽은 6배 직선과 값이 같습니다. 음수 입력으로 옮겨 보세요.`;
  }

  const step = (d) => setI((v) => (v + d + XS.length) % XS.length);
  const {tipProps, tipLayer} = useSvgTip();
  const TIP_ACTUAL = '두 층을 실제로 지난 출력입니다. 입력마다 값을 하나씩 구해 이은 선입니다.';
  const TIP_LINE = '6을 곱하는 한 층의 출력입니다. 층 1(×2)과 층 2(×3)를 합치면 ×6이어서, 활성화가 없을 때 이 선과 실제 출력이 겹칩니다.';

  return (
    <Viz
      title="층 둘을 쌓으면 한 층이 되는가"
      caption="층 1은 2를 곱하고 층 2는 3을 곱하는 설명용 두 층입니다. 파란 선이 두 층을 지난 실제 출력이고 주황 점선은 6을 곱하는 한 층의 출력입니다. 활성화 없음에서 두 선이 겹치는 것을 본 뒤 ReLU로 바꾸고, 입력을 -2에서 2까지 옮기면서 두 선이 갈라지는 구간을 찾아보세요."
    >
      <Controls>
        <Btn on={!relu} onClick={() => setMode('none')}>활성화 없음</Btn>
        <Btn on={relu} onClick={() => setMode('relu')}>ReLU 넣기</Btn>
      </Controls>
      <Controls>
        <Btn onClick={() => step(-1)}>이전 입력</Btn>
        <Btn onClick={() => step(1)}>다음 입력</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div style={{overflowX: 'auto'}}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{minWidth: 440}} className={s.svg} role="img" aria-label="입력 하나가 층 1과 층 2를 지나며 값이 변하는 흐름도와, 입력에 따른 출력 그래프. 활성화가 없으면 두 층이 6을 곱하는 한 층과 같고, ReLU를 넣으면 0에서 꺾여 한 직선으로 합쳐지지 않습니다.">
          {/* 흐름도 */}
          <ValueBox x={V0} label="입력 x" value={x} accent tp={tipProps} tip={`층에 넣는 값입니다. 지금은 ${num(x)}이고, 아래 그래프의 보라 점이 이 값의 자리를 보여 줍니다.`} />
          <Arrow x={V0 + VW} />
          <OpBox x={OP1} name="층 1" op={`× ${A}`} kind="layer" tp={tipProps} tip="2를 곱하는 설명용 층입니다. 실제 층은 칸마다 가중치가 다르지만 여기서는 숫자 하나로 줄였습니다." />
          <Arrow x={OP1 + OW} />
          <ValueBox x={V1} label="층 1 뒤" value={r.a} tp={tipProps} tip={`층 1이 입력에 2를 곱한 값 ${num(r.a)}입니다. 활성화 함수를 거치기 전입니다.`} />
          <Arrow x={V1 + VW} />
          <OpBox x={OP2} name="활성화" op={relu ? 'ReLU' : '없음'} kind={relu ? 'relu' : 'off'} tp={tipProps} tip={relu ? 'ReLU는 음수를 0으로 자르고 0 이상은 그대로 두는 활성화 함수입니다.' : '활성화 함수를 넣지 않은 상태입니다. 값을 그대로 다음 층으로 넘깁니다.'} />
          <Arrow x={OP2 + OW} />
          <ValueBox x={V2} label="활성화 뒤" value={r.act} bad={clipped} tp={tipProps} tip={relu ? (clipped ? `${num(r.a)}가 음수라서 ReLU가 0으로 잘랐습니다. 빨간 테두리는 잘린 값이라는 표시입니다.` : `${num(r.a)}는 0 이상이라서 ReLU를 그대로 지났습니다.`) : `활성화가 없어서 ${num(r.a)} 그대로입니다.`} />
          <Arrow x={V2 + VW} />
          <OpBox x={OP3} name="층 2" op={`× ${B}`} kind="layer" tp={tipProps} tip="3을 곱하는 설명용 층입니다." />
          <Arrow x={OP3 + OW} />
          <ValueBox x={V3} label="출력" value={r.out} accent tp={tipProps} tip={`층 2가 ${num(r.act)}에 3을 곱한 최종 출력 ${num(r.out)}입니다. 아래 그래프에서 파란 선 위의 이 입력 자리 높이입니다.`} />

          {/* 합칠 수 있는지 */}
          <g {...tipProps(relu ? '층 1부터 층 2까지를 곱하기 한 번으로 바꿀 수 있는지 보여 주는 표시입니다. ReLU가 음수를 0으로 자르는 탓에 입력에 따라 곱하는 양이 달라져서 합칠 수 없습니다.' : '층 1부터 층 2까지를 곱하기 한 번으로 바꿀 수 있는지 보여 주는 표시입니다. 2를 곱하고 3을 곱하면 6을 곱한 것과 같아서 합칠 수 있습니다.')}>
            <rect x={OP1} y={76} width={OP3 + OW - OP1} height={34} fill="none" pointerEvents="all" />
            <line x1={OP1} y1={86} x2={OP3 + OW} y2={86} stroke={relu ? 'var(--vbad)' : 'var(--vok)'} strokeWidth={2} />
            <line x1={OP1} y1={80} x2={OP1} y2={86} stroke={relu ? 'var(--vbad)' : 'var(--vok)'} strokeWidth={2} />
            <line x1={OP3 + OW} y1={80} x2={OP3 + OW} y2={86} stroke={relu ? 'var(--vbad)' : 'var(--vok)'} strokeWidth={2} />
            <text x={(OP1 + OP3 + OW) / 2} y={104} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: relu ? 'var(--vbad)' : 'var(--vok)'}}>
              {relu ? '입력에 따라 다르게 변해서 한 번 곱하기로 합칠 수 없음' : '두 층을 합치면 × 6 한 층과 같음'}
            </text>
          </g>

          {/* 그래프 */}
          <g {...tipProps('세로축은 두 층을 지난 출력 값입니다.')}>
            <text x={PL - 36} y={PT - 10} className={s.ts}>출력</text>
            <TipMark x={PL - 36} y={PT - 10} text="출력" size={11.5} anchor="start" dy={3} />
          </g>
          {[-12, -6, 0, 6, 12].map((v) => (
            <g key={`gy${v}`}>
              <line x1={PL} y1={py(v)} x2={PR} y2={py(v)} stroke="var(--ifm-color-emphasis-200)" strokeWidth={v === 0 ? 1.5 : 1} />
              <text x={PL - 4} y={py(v) + 4} textAnchor="end" className={s.ts}>{v}</text>
            </g>
          ))}
          {XS.map((v) => (
            <g key={`gx${v}`}>
              <line x1={px(v)} y1={PT} x2={px(v)} y2={PB} stroke="var(--ifm-color-emphasis-200)" strokeWidth={1} />
              <text x={px(v)} y={PB + 18} textAnchor="middle" className={s.ts}>{v}</text>
            </g>
          ))}
          <g {...tipProps('가로축은 층에 넣는 입력 x입니다. −2부터 2까지 다섯 값을 따라갑니다.')}>
            <text x={PR} y={PB + 34} textAnchor="end" className={s.ts}>입력 x</text>
            <TipMark x={PR} y={PB + 34} text="입력 x" size={11.5} anchor="end" dy={3} />
          </g>

          {/* 실제 출력(파랑), 6배 한 층(주황 점선) */}
          <polyline points={curvePts} fill="none" stroke="var(--va)" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
          <polyline points={curvePts} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps(TIP_ACTUAL)} />
          <line x1={px(-2)} y1={py(-12)} x2={px(2)} y2={py(12)} stroke="var(--vb)" strokeWidth={2} strokeDasharray="6 4" />
          <line x1={px(-2)} y1={py(-12)} x2={px(2)} y2={py(12)} stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps(TIP_LINE)} />

          {/* 다섯 입력의 자리 */}
          {XS.map((v) => {
            const y = run(v, mode).out;
            return <circle key={`d${v}`} cx={px(v)} cy={py(y)} r={3.5} fill="var(--ifm-color-emphasis-600)" />;
          })}

          {/* 지금 입력 */}
          <line x1={px(x)} y1={py(0)} x2={px(x)} y2={py(r.out)} stroke="var(--vc)" strokeWidth={1.5} strokeDasharray="3 3" />
          {differs ? (
            <g>
              <line x1={px(x)} y1={py(r.out)} x2={px(x)} y2={py(r.line)} stroke="var(--vbad)" strokeWidth={2} />
              <circle cx={px(x)} cy={py(r.line)} r={6} fill="none" stroke="var(--vb)" strokeWidth={2} />
              <text x={px(x) + 12} y={py(r.line) + 4} className={s.ts} style={{fill: 'var(--vb)', fontWeight: 700}}>6배 한 층이면 {num(r.line)}</text>
            </g>
          ) : null}
          <circle cx={px(x)} cy={py(r.out)} r={7} fill="var(--vc)" stroke="#fff" strokeWidth={1.5} />

          {/* 기울기 설명 */}
          <text x={PR - 4} y={py(0) - 8} textAnchor="end" className={s.ts}>
            {relu ? '0보다 큰 쪽은 기울기 6' : '전체가 기울기 6 직선 하나'}
          </text>
          {relu ? (
            <text x={px(-2) + 8} y={py(0) + 16} className={s.ts}>음수 쪽은 기울기 0</text>
          ) : null}

          {/* 범례 */}
          <g {...tipProps(TIP_ACTUAL)}>
            <rect x={PL + 6} y={PT + 4} width={150} height={20} fill="none" pointerEvents="all" />
            <line x1={PL + 10} y1={PT + 14} x2={PL + 34} y2={PT + 14} stroke="var(--va)" strokeWidth={4} strokeLinecap="round" />
            <text x={PL + 42} y={PT + 18} className={s.ts}>두 층을 지난 실제 출력</text>
            <TipMark x={PL + 42} y={PT + 18} text="두 층을 지난 실제 출력" size={11.5} anchor="start" dy={3} />
          </g>
          <g {...tipProps(TIP_LINE)}>
            <rect x={PL + 6} y={PT + 24} width={150} height={20} fill="none" pointerEvents="all" />
            <line x1={PL + 10} y1={PT + 34} x2={PL + 34} y2={PT + 34} stroke="var(--vb)" strokeWidth={2} strokeDasharray="6 4" />
            <text x={PL + 42} y={PT + 38} className={s.ts}>× 6 한 층의 출력</text>
            <TipMark x={PL + 42} y={PT + 38} text="× 6 한 층의 출력" size={11.5} anchor="start" dy={3} />
          </g>
        </svg>
      </div>
      {tipLayer}
      </div>
      <Note>{note}</Note>
    </Viz>
  );
}
