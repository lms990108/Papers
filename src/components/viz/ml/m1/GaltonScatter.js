import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 설명용 합성 자료: 부모-자식 90쌍(인치). 고정된 난수(선형 합동 생성기, 시드 7)로 한 번 만든 값을 그대로 적었다.
// 만든 식은 자식 = 평균 + (2/3)(부모 - 평균) + 잡음이다. 자식 평균은 아래에서 표본으로 직접 계산한다.
const DATA = [
  [71.9, 72.5], [72.0, 73.6], [74.0, 71.6], [65.2, 66.6], [66.7, 68.8], [64.7, 65.9],
  [67.3, 71.5], [63.3, 67.0], [64.5, 67.0], [70.5, 66.9], [66.9, 66.7], [70.3, 68.9],
  [71.7, 71.7], [71.9, 68.5], [64.0, 69.3], [68.4, 64.4], [69.7, 66.7], [69.4, 66.6],
  [69.9, 71.7], [67.5, 67.6], [72.4, 72.6], [68.7, 68.7], [66.7, 68.0], [68.6, 67.9],
  [67.9, 66.8], [64.2, 65.6], [68.5, 67.0], [70.5, 70.5], [69.9, 69.2], [71.5, 70.7],
  [70.5, 71.1], [69.0, 68.8], [68.3, 68.7], [66.1, 68.0], [75.0, 73.1], [64.6, 68.3],
  [63.9, 63.3], [70.8, 70.2], [69.6, 69.1], [70.7, 70.6], [69.7, 68.4], [66.0, 64.8],
  [67.5, 69.2], [66.1, 65.3], [69.4, 69.2], [65.2, 68.5], [70.6, 72.3], [76.0, 70.3],
  [68.3, 72.2], [65.8, 61.3], [66.3, 66.2], [72.3, 73.6], [68.1, 65.6], [70.0, 69.0],
  [73.5, 75.3], [69.2, 68.7], [65.6, 69.9], [67.2, 69.6], [66.8, 61.4], [69.5, 68.8],
  [68.8, 68.7], [70.2, 67.8], [69.4, 68.8], [65.2, 65.6], [67.0, 66.7], [66.5, 67.7],
  [68.4, 66.1], [71.3, 67.2], [66.8, 69.8], [68.1, 63.9], [68.9, 67.7], [70.3, 68.7],
  [62.0, 61.3], [67.7, 69.4], [65.6, 67.2], [64.3, 66.2], [64.6, 65.8], [69.5, 69.2],
  [68.7, 68.1], [69.3, 70.5], [63.6, 62.2], [65.5, 69.8], [66.4, 65.5], [65.4, 66.9],
  [67.9, 70.4], [72.9, 72.5], [67.7, 68.5], [67.8, 71.1], [66.7, 70.0], [66.6, 69.7],
];

const BINS = [
  {id: 'small', label: '작은 부모', lo: -Infinity, hi: 65.5},
  {id: 'mid', label: '보통 부모', lo: 67.25, hi: 69.25},
  {id: 'big', label: '큰 부모', lo: 71, hi: Infinity},
];

const W = 460;
const H = 380;
const L = 44;
const R = 14;
const T = 12;
const B = 40;
const LO = 61;
const HI = 77;
const X = (v) => L + ((v - LO) / (HI - LO)) * (W - L - R);
const Y = (v) => T + (1 - (v - LO) / (HI - LO)) * (H - T - B);
const mean = (a) => a.reduce((t, v) => t + v, 0) / a.length;
const GRAND = mean(DATA.map((p) => p[1]));
const halo = {paintOrder: 'stroke', stroke: 'var(--ifm-background-color)', strokeWidth: 3, strokeLinejoin: 'round'};

export default function GaltonScatter() {
  const {tipProps, tipLayer} = useSvgTip();
  const [id, setId] = useState('big');
  const bin = BINS.find((b) => b.id === id);
  const inBin = (p) => p[0] >= bin.lo && p[0] < bin.hi;
  const picked = DATA.filter(inBin);
  const mx = mean(picked.map((p) => p[0]));
  const my = mean(picked.map((p) => p[1]));
  const gap = my - mx;
  const show = Math.abs(gap) >= 0.3;
  const dir = gap < 0 ? 1 : -1;
  const x0 = Math.max(bin.lo, LO);
  const x1 = Math.min(bin.hi, HI);
  const ay = Y(my);
  const by = Y(mx);

  let msg;
  if (!show) {
    msg = '부모 키가 전체 평균 근처이면 부모 평균과 자식 평균이 거의 같아서 화살표가 사라집니다.';
  } else if (gap < 0) {
    msg = '이 부모들의 평균은 ' + fmt(mx, 1) + '인치인데 자식 평균은 ' + fmt(my, 1) + '인치입니다. 자식이 부모와 같았다면 점들이 대각선 위에 놓였을 텐데, 평균이 ' + fmt(-gap, 1) + '인치 아래로 내려와 전체 평균 쪽으로 돌아갔습니다.';
  } else {
    msg = '이 부모들의 평균은 ' + fmt(mx, 1) + '인치인데 자식 평균은 ' + fmt(my, 1) + '인치입니다. 평균이 대각선보다 ' + fmt(gap, 1) + '인치 위에 있어서 반대쪽 극단에서도 전체 평균 쪽으로 돌아갔습니다.';
  }

  return (
    <Viz
      title="극단인 부모의 자식은 평균 쪽으로 돌아갑니다"
      caption="설명용 합성 자료입니다. 부모-자식 90쌍의 키를 고정된 난수로 만든 가짜 값이고, 골턴의 실제 자료가 아닙니다. 회색 대각선은 자식 키가 부모 키와 같은 자리(y = x)이고, 점선은 자식 전체의 평균 키입니다."
    >
      <Controls>
        {BINS.map((b) => (
          <Btn key={b.id} on={id === b.id} onClick={() => setId(b.id)}>{b.label}</Btn>
        ))}
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={'0 0 ' + W + ' ' + H} className={s.svg} role="img" aria-label="부모 키와 자식 키 산점도. 고른 구간의 자식 평균이 y = x 선보다 전체 평균 쪽에 있다.">
        <line x1={L} y1={Y(LO)} x2={W - R} y2={Y(LO)} stroke="var(--ifm-color-emphasis-400)" />
        <line x1={L} y1={Y(LO)} x2={L} y2={T} stroke="var(--ifm-color-emphasis-400)" />
        {[62, 66, 70, 74].map((v) => (
          <g key={v}>
            <text x={X(v)} y={H - B + 16} textAnchor="middle" className={s.ts}>{v}</text>
            <text x={L - 6} y={Y(v) + 4} textAnchor="end" className={s.ts}>{v}</text>
          </g>
        ))}
        <rect x={X(x0)} y={T} width={X(x1) - X(x0)} height={Y(LO) - T} fill="color-mix(in srgb, var(--va) 12%, transparent)" {...tipProps('고른 부모 구간입니다. 이 구간에 부모 키가 들어가는 쌍이 파란 점이고, 위 버튼으로 구간을 바꿉니다.')} />
        <g {...tipProps('자식 90명 전체의 평균 키입니다. 극단인 부모의 자식 평균은 부모 쪽이 아니라 이 선 쪽으로 옮겨 갑니다.')}>
          <line x1={L} y1={Y(GRAND)} x2={W - R} y2={Y(GRAND)} stroke="var(--ifm-color-emphasis-500)" strokeDasharray="4 3" />
          <line x1={L} y1={Y(GRAND)} x2={W - R} y2={Y(GRAND)} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          <text x={L + 6} y={Y(GRAND) - 5} className={s.ts}>전체 평균 {fmt(GRAND, 1)}</text>
          <TipMark x={L + 6} y={Y(GRAND) - 5} text={'전체 평균 ' + fmt(GRAND, 1)} size={11.5} anchor="start" />
        </g>
        <g {...tipProps('자식 키가 부모 키와 같은 자리(y = x)입니다. 자식이 부모와 같았다면 점들이 이 선 위에 놓였을 것입니다.')}>
          <line x1={X(LO)} y1={Y(LO)} x2={X(HI)} y2={Y(HI)} stroke="var(--ifm-color-emphasis-500)" strokeWidth="1.5" />
          <line x1={X(LO)} y1={Y(LO)} x2={X(HI)} y2={Y(HI)} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          <text x={X(75.8)} y={Y(75.8) + 4} textAnchor="end" className={s.ts} style={halo}>자식 = 부모</text>
          <TipMark x={X(75.8)} y={Y(75.8) + 4} text="자식 = 부모" size={11.5} anchor="end" />
        </g>
        {DATA.map((p, i) => {
          const on = inBin(p);
          return (
            <circle
              key={i}
              cx={X(p[0])}
              cy={Y(p[1])}
              r={on ? 4 : 3}
              fill={on ? 'color-mix(in srgb, var(--va) 70%, transparent)' : 'color-mix(in srgb, var(--ifm-color-emphasis-500) 45%, transparent)'}
              stroke={on ? 'var(--va)' : 'none'}
              {...tipProps('부모 ' + fmt(p[0], 1) + '인치, 자식 ' + fmt(p[1], 1) + '인치인 한 쌍입니다.' + (on ? ' 고른 구간에 들어 있어 파랗게 칠했습니다.' : ''))}
            />
          );
        })}
        {show ? (
          <g {...tipProps('부모 평균에서 자식 평균까지 평균이 움직인 거리입니다. 화살표가 전체 평균 쪽을 향하면 극단이 평균 쪽으로 돌아간 것입니다.')}>
            <line x1={X(mx)} y1={by} x2={X(mx)} y2={ay - dir * 11} stroke="var(--vb)" strokeWidth="3" />
            <line x1={X(mx)} y1={by} x2={X(mx)} y2={ay - dir * 11} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <polygon
              points={X(mx) + ',' + (ay - dir * 5) + ' ' + (X(mx) - 6) + ',' + (ay - dir * 14) + ' ' + (X(mx) + 6) + ',' + (ay - dir * 14)}
              fill="var(--vb)"
            />
            <text x={X(mx) - 10} y={(by + ay) / 2 + 4} textAnchor="end" className={s.ts} style={halo}>{fmt(Math.abs(gap), 1)} 돌아옴</text>
            <TipMark x={X(mx) - 10} y={(by + ay) / 2 + 4} text={fmt(Math.abs(gap), 1) + ' 돌아옴'} size={11.5} anchor="end" />
          </g>
        ) : null}
        <circle cx={X(mx)} cy={by} r={3.5} fill="var(--ifm-background-color)" stroke="var(--ifm-color-emphasis-700)" strokeWidth="1.5" {...tipProps('고른 부모들의 평균 키(' + fmt(mx, 1) + '인치)를 대각선 위에 놓은 자리입니다. 자식이 부모와 같았다면 자식 평균이 여기 있었을 것입니다.')} />
        <g {...tipProps('고른 부모들의 자식 평균 키(' + fmt(my, 1) + '인치)입니다. 파란 점들의 세로 위치를 평균 낸 값입니다.')}>
          <circle cx={X(mx)} cy={ay} r={9} fill="transparent" pointerEvents="all" />
          <circle cx={X(mx)} cy={ay} r={5.5} fill="var(--vb)" stroke="var(--ifm-font-color-base)" strokeWidth="1.5" />
          <text x={X(mx) + 12} y={ay + 4} className={s.t} style={halo}>자식 평균 {fmt(my, 1)}</text>
          <TipMark x={X(mx) + 12} y={ay + 4} text={'자식 평균 ' + fmt(my, 1)} anchor="start" />
        </g>
        <g {...tipProps('가로축은 부모 키(인치)입니다. 부모 한 쌍의 키가 가로 위치를 정합니다.')}>
          <rect x={(L + W - R) / 2 - 50} y={H - 20} width={100} height={18} fill="none" pointerEvents="all" />
          <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className={s.ts}>부모 키 (인치)</text>
          <TipMark x={(L + W - R) / 2} y={H - 6} text="부모 키 (인치)" size={11.5} />
        </g>
        <g {...tipProps('세로축은 자식 키(인치)입니다. 점 하나가 부모-자식 한 쌍이라 위로 갈수록 자식 키가 큽니다.')}>
          <rect x={2} y={T - 8} width={50} height={18} fill="none" pointerEvents="all" />
          <text x={4} y={T + 4} className={s.ts}>자식 키</text>
          <TipMark x={4} y={T + 4} text="자식 키" size={11.5} anchor="start" />
        </g>
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="고른 부모 수" value={picked.length + '쌍'} />
        <Stat label="부모 평균" value={fmt(mx, 1)} />
        <Stat label="자식 평균" value={fmt(my, 1)} />
        <Stat label="평균 쪽으로 돌아간 양" value={show ? fmt(Math.abs(gap), 1) : '거의 없음'} tone={show ? 'good' : undefined} />
      </Stats>
      <Note>{msg}</Note>
    </Viz>
  );
}
