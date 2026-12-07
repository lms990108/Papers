import React, {useRef, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, useDrag, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import TipLabel from './TipLabel';
import {clamp, r1, num} from './mlCore';

const W = 480;
const H = 290;
const L = 44;
const R = 16;
const T = 14;
const B = 34;
const XMAX = 3.6;
const YMIN = -1;
const YMAX = 8;
const px = (x) => L + (x / XMAX) * (W - L - R);
const py = (y) => H - B - ((y - YMIN) / (YMAX - YMIN)) * (H - T - B);
const iy = (Y) => YMIN + ((H - B - Y) / (H - T - B)) * (YMAX - YMIN);

const PTS = [
  {x: 1, t: 4, name: '연기가 좋다'},
  {x: 2, t: 4, name: '연기가 좋다, 좋다'},
];
const PRESETS = [
  {k: 'y = x + 3', w: 1, b: 3},
  {k: 'y = 2x + 1', w: 2, b: 1},
  {k: 'y = 3x', w: 3, b: 0},
];

export default function LineFitDrag() {
  const ref = useRef(null);
  const {tipProps, tipLayer} = useSvgTip();
  const [w, setW] = useState(1);
  const [b, setB] = useState(3);

  const {start, svgProps} = useDrag(ref, W, H, (id, p) => {
    const y = r1(iy(p[1]));
    if (id === 'b') setB(clamp(y, -2, 7));
    else setW(clamp(r1((y - b) / 3), -1, 4));
  });

  const rows = PTS.map((p) => {
    const y = w * p.x + b;
    return {...p, y, d: y - p.t, E: (y - p.t) * (y - p.t)};
  });
  const n = rows.length;
  const sumD = rows.reduce((a, r) => a + r.d, 0);
  const sumE = rows.reduce((a, r) => a + r.E, 0);
  const mse = sumE / n;
  const cancel = Math.abs(sumD) < 1e-9 && sumE > 1e-9;
  const lineEnd = w * XMAX + b;
  const yb = py(clamp(b, YMIN, YMAX));
  const y3 = py(clamp(3 * w + b, YMIN, YMAX));

  return (
    <Viz
      title="직선을 움직여 오차를 줄여 보기"
      caption="주황 직선이 y = wx + b입니다(이런 식을 가설이라고 합니다). 직선 양 끝의 동그라미를 끌면 b(x = 0의 높이)와 w(기울기)가 바뀌고, 검은 점이 정답 별점, 주황 점이 직선의 예측, 빨간 세로선이 오차(예측 - 정답)입니다. 리뷰 두 개는 본문 예와 같습니다."
    >
      <Controls>
        {PRESETS.map((p) => (
          <Btn key={p.k} on={Math.abs(w - p.w) < 1e-9 && Math.abs(b - p.b) < 1e-9} onClick={() => {
            setW(p.w);
            setB(p.b);
          }}>
            {p.k}
          </Btn>
        ))}
      </Controls>
      <div className={s.tipWrap}>
      <div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="좋다 횟수에 대한 별점 점들과 직선, 점마다 예측과 정답의 오차 선분" {...svgProps}>
        <clipPath id="m2LineClip">
          <rect x={L} y={T} width={W - L - R} height={H - T - B} />
        </clipPath>
        {[0, 1, 2, 3].map((x) => (
          <g key={x}>
            <line x1={px(x)} y1={T} x2={px(x)} y2={H - B} stroke="var(--vgrid)" />
            <text x={px(x)} y={H - B + 16} className={s.ts} textAnchor="middle">{x}</text>
          </g>
        ))}
        {[0, 2, 4, 6, 8].map((y) => (
          <g key={y}>
            <line x1={L} y1={py(y)} x2={W - R} y2={py(y)} stroke="var(--vgrid)" />
            <text x={L - 6} y={py(y) + 4} className={s.ts} textAnchor="end">{y}</text>
          </g>
        ))}
        <TipLabel x={W - R} y={H - 4} anchor="end" size={11.5} text="좋다 횟수 x" tip={tipProps('가로축입니다. 리뷰에 "좋다"가 나온 횟수 x이고, 직선은 이 수로 별점을 예측합니다.')} />
        <TipLabel x={L + 4} y={T + 10} anchor="start" size={11.5} text="별점" tip={tipProps('세로축입니다. 검은 점이 정답 별점, 주황 점이 직선이 낸 예측 별점입니다.')} />
        <g clipPath="url(#m2LineClip)">
          <line x1={px(0)} y1={py(b)} x2={px(XMAX)} y2={py(lineEnd)} stroke="var(--vb)" strokeWidth="2.5" />
          <g {...tipProps('예측 직선 y = wx + b입니다. 좋다 횟수 x를 넣으면 이 직선 위의 높이가 예측 별점이 됩니다.')}>
            <line x1={px(0)} y1={py(b)} x2={px(XMAX)} y2={py(lineEnd)} stroke="transparent" strokeWidth="14" pointerEvents="stroke" />
          </g>
        </g>
        {rows.map((r) => (
          <g key={r.name}>
            <g {...tipProps('오차(예측 - 정답)를 나타내는 빨간 선입니다. ' + r.name + '(x = ' + r.x + '): 예측 ' + num(r.y, 2) + ' - 정답 ' + r.t + ' = ' + num(r.d, 2) + '입니다.')}>
              <line x1={px(r.x)} y1={py(r.t)} x2={px(r.x)} y2={py(clamp(r.y, YMIN, YMAX))} stroke="var(--vbad)" strokeWidth="2.5" />
              <line x1={px(r.x)} y1={py(r.t)} x2={px(r.x)} y2={py(clamp(r.y, YMIN, YMAX))} stroke="transparent" strokeWidth="14" pointerEvents="stroke" />
            </g>
            <g {...tipProps('직선이 낸 예측입니다. x = ' + r.x + '에서 ' + num(r.y, 2) + '입니다.')}>
              <circle cx={px(r.x)} cy={py(clamp(r.y, YMIN, YMAX))} r="4" fill="var(--vb)" />
              <circle cx={px(r.x)} cy={py(clamp(r.y, YMIN, YMAX))} r="9" fill="transparent" pointerEvents="all" />
            </g>
            <g {...tipProps(r.name + ' 리뷰의 정답 별점 ' + r.t + '입니다.')}>
              <circle cx={px(r.x)} cy={py(r.t)} r="5.5" fill="var(--ifm-font-color-base)" />
              <circle cx={px(r.x)} cy={py(r.t)} r="10" fill="transparent" pointerEvents="all" />
            </g>
            <TipLabel x={px(r.x) + 9} y={py(r.t) + (r.y >= r.t ? 16 : -9)} anchor="start" text={'정답 ' + r.t} tip={tipProps(r.name + ' 리뷰의 정답 별점은 ' + r.t + '입니다. 검은 점의 높이입니다.')} />
            <TipLabel x={px(r.x) - 9} y={py(clamp((r.y + r.t) / 2, YMIN, YMAX)) + 4} anchor="end" size={11.5} text={'오차 ' + num(r.d, 2)} style={{fill: 'var(--vbad)'}} tip={tipProps('오차는 예측 y에서 정답 t를 뺀 값입니다. 양수이면 별점을 높게, 음수이면 낮게 예측했다는 뜻입니다.')} />
          </g>
        ))}
        <circle cx={px(0)} cy={yb} r="11" fill="var(--vb)" fillOpacity="0.15" stroke="var(--vb)" cursor="grab" onPointerDown={start('b')} />
        <circle cx={px(3)} cy={y3} r="11" fill="var(--vb)" fillOpacity="0.15" stroke="var(--vb)" cursor="grab" onPointerDown={start('w')} />
        <TipLabel x={px(0) + 15} y={yb > H - 60 ? yb - 14 : yb + 28} anchor="start" size={11.5} text="끌어서 b 바꾸기" tip={tipProps('b는 바이어스로, x = 0일 때의 높이(좋다가 0번일 때의 시작 별점)입니다. 왼쪽 동그라미를 위아래로 끌면 직선이 통째로 오르내립니다.')} />
        <TipLabel x={px(3) - 15} y={y3 < 40 ? y3 + 24 : y3 - 14} anchor="end" size={11.5} text="끌어서 w 바꾸기" tip={tipProps('w는 가중치로, 직선의 기울기(좋다가 한 번 늘 때 별점이 오르는 양)입니다. 오른쪽 동그라미를 위아래로 끌면 기울기가 바뀝니다.')} />
      </svg>
      </div>
      {tipLayer}
      </div>
      <div style={{overflowX: 'auto'}}>
        <table className={s.grid}>
          <thead>
            <tr>
              <th>리뷰 (좋다 횟수)</th>
              <th>예측 y</th>
              <th>정답 t</th>
              <th>오차 y - t</th>
              <th>제곱</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name} ({r.x})</td>
                <td>{num(r.y, 2)}</td>
                <td>{r.t}</td>
                <td>{num(r.d, 2)}</td>
                <td>{num(r.E, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Stats>
        <Stat label="오차의 합" value={num(sumD, 2)} tone={cancel ? 'bad' : undefined} />
        <Stat label="제곱 오차의 합" value={num(sumE, 2)} />
        <Stat label={'평균 제곱 오차 MSE (n = ' + n + ')'} value={num(mse, 3)} tone={mse < 0.5 ? 'good' : undefined} />
      </Stats>
      <Note>
        {cancel
          ? '오차를 그냥 더하면 0이라 틀린 곳이 없어 보입니다. 하지만 제곱 오차의 합은 ' + num(sumE, 2) + '입니다. 부호가 반대인 오차가 서로 지웠기 때문입니다.'
          : '제곱하면 부호가 사라져서 틀린 만큼이 그대로 쌓입니다. 직선을 끌어 제곱 오차의 합을 줄여 보세요.'}
      </Note>
    </Viz>
  );
}
