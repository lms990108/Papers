import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, MUTED, tint, Label} from './figkit';

// 같은 w(0.5) 하나를 쓰는 두 자리에서 기울기(-4.0, +4.5)가 따로 나와 하나로 더해지고(0.5), w가 한 번 갱신되는(0.45) 과정을 보이는 정적 그림.
// 숫자는 본문 "계산" 절과 같다: x=(2,3), t=(3,0), w=0.5, learning rate 0.1.
// 색: 자리 1 파랑(--va), 자리 2 주황(--vb), 합과 갱신 초록(--vok).
// 좌표: viewBox 460 x 266. 헤더 y 36~50, 행 y 62~92와 104~134, 합 상자 y 150~180, 갱신 상자 y 202~232.

const W = 460;
const H = 266;
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const CELL_H = 30;
const ROW_Y = [62, 106];
const COLS = [
  {id: 'x', cx: 100, w: 60, h1: '입력', h2: 'x', tip: '각 자리의 입력 값입니다. 자리 1은 2, 자리 2는 3입니다.'},
  {id: 'y', cx: 168, w: 60, h1: '출력', h2: '0.5 × x', tip: '출력 y는 입력에 w를 곱한 값입니다. 두 자리가 같은 w = 0.5를 써서 2는 1.0, 3은 1.5가 됩니다.'},
  {id: 't', cx: 236, w: 56, h1: '목표', h2: 't', tip: '맞히고 싶은 정답 값입니다. 자리 1은 3, 자리 2는 0입니다.'},
  {id: 'e', cx: 304, w: 60, h1: '오차', h2: 'y − t', tip: '출력에서 목표를 뺀 값입니다. 음수면 출력이 목표보다 작습니다.'},
  {id: 'g', cx: 380, w: 72, h1: '기울기', h2: '(y − t)·x', tip: 'w를 조금 키웠을 때 오차가 변하는 정도로, 오차에 입력 x를 곱해서 구합니다. 음수면 w를 키워야 오차가 줄고, 양수면 줄여야 줄어듭니다.'},
];
const ROWS = [
  {name: '자리 1', color: CA, vals: ['2', '1.0', '3', '−2.0', '−4.0'], gradTip: '자리 1의 기울기는 (−2.0) × 2 = −4.0입니다. 출력이 목표보다 작아서 w를 키우라는 신호입니다.'},
  {name: '자리 2', color: CB, vals: ['3', '1.5', '0', '+1.5', '+4.5'], gradTip: '자리 2의 기울기는 (+1.5) × 3 = +4.5입니다. 출력이 목표보다 커서 w를 줄이라는 신호입니다.'},
];
const BOX_X = 200;
const BOX_W = 192;

export default function WeightShareGradSum() {
  const {tipProps, tipLayer} = useSvgTip();
  const rowMid = (r) => ROW_Y[r] + CELL_H / 2;
  const gradRight = COLS[4].cx + COLS[4].w / 2; // 416
  const bus = gradRight + 12;

  return (
    <Viz
      title="w 하나를 두 자리가 쓸 때 기울기가 모이는 모습"
      caption="같은 w = 0.5를 쓰는 두 자리에서 기울기가 따로 나옵니다. 자리 1은 w를 키우라는 −4.0, 자리 2는 줄이라는 +4.5입니다. w는 하나이므로 두 기울기를 더한 0.5 하나로 갱신합니다. learning rate는 0.1입니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="입력 2와 3, w가 0.5일 때 출력은 1.0과 1.5, 목표 3과 0, 오차는 마이너스 2.0과 플러스 1.5, 기울기는 마이너스 4.0과 플러스 4.5이다. w는 하나라서 두 기울기를 더한 0.5가 w의 기울기가 되고, learning rate 0.1로 w는 0.45가 된다.">
          <defs>
            <marker id="wsgArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>
          <Label x={W / 2} y={16} text="w 하나로 두 자리를 계산하고, 기울기를 모아 한 번 고칩니다" bold />

          {COLS.map((c) => (
            <g key={c.id}>
              <Label x={c.cx} y={36} text={c.h1} bold size={12.5} tip={tipProps(c.tip)} />
              <text x={c.cx} y={50} textAnchor="middle" className={s.ts}>
                {c.h2}
              </text>
            </g>
          ))}

          {ROWS.map((row, r) => (
            <g key={row.name}>
              <Label x={14} y={ROW_Y[r] + 20} text={row.name} anchor="start" bold fill={row.color} tip={tipProps(`${row.name}입니다. 같은 w를 쓰는 두 자리 중 ${r === 0 ? '첫 번째' : '두 번째'}입니다.`)} />
              {COLS.map((c, k) => {
                const isGrad = k === 4;
                const tip = isGrad
                  ? row.gradTip
                  : [
                      `${row.name}의 입력은 ${row.vals[0]}입니다.`,
                      `${row.name}의 출력은 0.5 × ${row.vals[0]} = ${row.vals[1]}입니다.`,
                      `${row.name}의 목표는 ${row.vals[2]}입니다.`,
                      `${row.name}의 오차는 ${row.vals[1]} − ${row.vals[2]} = ${row.vals[3]}입니다.`,
                    ][k];
                return (
                  <g key={c.id} {...tipProps(tip)}>
                    <rect x={c.cx - c.w / 2} y={ROW_Y[r]} width={c.w} height={CELL_H} rx={6} fill={isGrad ? tint(row.color, 18) : 'none'} stroke={isGrad ? row.color : LINE} strokeWidth={isGrad ? 2 : 1.2} pointerEvents="all" />
                    <text x={c.cx} y={ROW_Y[r] + 20} textAnchor="middle" className={s.t} style={{fontWeight: isGrad ? 700 : 500, fontVariantNumeric: 'tabular-nums'}}>
                      {row.vals[k]}
                    </text>
                  </g>
                );
              })}
              {COLS.slice(0, 4).map((c, k) => {
                const nx = COLS[k + 1];
                return <line key={c.id} x1={c.cx + c.w / 2 + 1} y1={rowMid(r)} x2={nx.cx - nx.w / 2 - 1} y2={rowMid(r)} stroke={MUTED} strokeWidth={1.2} markerEnd="url(#wsgArrow)" />;
              })}
              {/* 기울기 칸 오른쪽에서 합치는 선으로 */}
              <path d={`M${gradRight + 1} ${rowMid(r)} H${bus}`} fill="none" stroke={row.color} strokeWidth={1.8} />
            </g>
          ))}
          <path d={`M${bus} ${rowMid(0)} V${164} H${BOX_X + BOX_W + 2}`} fill="none" stroke={MUTED} strokeWidth={1.8} markerEnd="url(#wsgArrow)" />
          <path d={`M${bus} ${rowMid(1)} V${164}`} fill="none" stroke={MUTED} strokeWidth={1.8} />

          <g {...tipProps('w 하나가 두 자리의 출력에 모두 쓰였으니, w가 오차에 미치는 영향은 두 길의 합입니다. −4.0 + 4.5 = 0.5가 w가 실제로 받는 기울기입니다.')}>
            <rect x={BOX_X} y={148} width={BOX_W} height={32} rx={8} fill={tint(OK, 12)} stroke={OK} strokeWidth={2} pointerEvents="all" />
            <text x={BOX_X + BOX_W / 2} y={169} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              기울기 합 = −4.0 + 4.5 = 0.5
            </text>
          </g>
          <line x1={BOX_X + BOX_W / 2} y1={181} x2={BOX_X + BOX_W / 2} y2={199} stroke={MUTED} strokeWidth={1.8} markerEnd="url(#wsgArrow)" />
          <g {...tipProps('learning rate 0.1이면 기울기 0.5의 0.1배인 0.05만큼 반대 방향으로 갑니다. w는 0.5에서 0.45가 됩니다. 두 자리가 같은 w 하나를 쓰므로 한 번만 고칩니다.')}>
            <rect x={BOX_X} y={202} width={BOX_W} height={32} rx={8} fill="none" stroke={OK} strokeWidth={1.4} pointerEvents="all" />
            <text x={BOX_X + BOX_W / 2} y={223} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              w = 0.5 − 0.1 × 0.5 = 0.45
            </text>
          </g>

          <text x={14} y={160} className={s.ts}>자리 1은 w를 키우라고,</text>
          <text x={14} y={176} className={s.ts}>자리 2는 줄이라고 합니다.</text>
          <text x={14} y={218} className={s.ts}>learning rate 0.1</text>

          <Label x={W / 2} y={254} text="자리마다 따로 고쳤다면 0.9와 0.05로 갈라집니다" size={12} fill={MUTED} tip={tipProps('w를 자리별로 따로 고치면 자리 1은 0.5 − 0.1 × (−4.0) = 0.9, 자리 2는 0.5 − 0.1 × 4.5 = 0.05가 되어 같은 w 하나를 쓴다는 전제가 깨집니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
