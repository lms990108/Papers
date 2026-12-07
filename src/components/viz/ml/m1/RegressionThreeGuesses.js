import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 부모 키 71.25인치(평균 68.25보다 3인치 큼)일 때 세 방법이 내놓는 자식 키 예측을 같은 수직선에 놓고, 실제 평균 70.25와 얼마나 어긋나는지 보여 주는 정적 그림.
// 방법: 자식 = 부모(기울기 1) 71.25, 자식 = 평균(기울기 0) 68.25, 기울기 2/3 70.25.
// 색: 예측 점 주황(--vb), 실제 평균 파랑(--va), 어긋남 빨강(--vbad), 딱 맞음 초록(--vok).
// 좌표: viewBox 460 x 322. 가로축 67.5~72인치를 x 150~440에 대응시킨다.

const W = 460;
const H = 322;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const COK = 'var(--vok)';
const CBAD = 'var(--vbad)';
const halo = {paintOrder: 'stroke', stroke: SURF, strokeWidth: 3, strokeLinejoin: 'round'};

const LO = 67.5;
const HI = 72;
const AX0 = 150;
const AX1 = 440;
const X = (v) => AX0 + ((v - LO) / (HI - LO)) * (AX1 - AX0);

const MEAN = 68.25;
const ACTUAL = 70.25;

const HEAD_Y = 18;
const TOP_LAB_Y = 54; // 세로선 이름표
const ROW_Y0 = 100; // 첫 행 가운데
const ROW_STEP = 66;
const AXIS_Y = ROW_Y0 + 2 * ROW_STEP + 44;

const METHODS = [
  {name: '자식 = 부모', sub: '기울기 1', pred: 71.25, err: '+1 (너무 큼)', tone: CBAD, tip: '자식이 부모와 같다고 보는 방법입니다. 부모가 1인치 크면 자식도 1인치 크다고 예측합니다. 부모 71.25인치이면 자식도 71.25인치입니다.'},
  {name: '자식 = 평균', sub: '기울기 0', pred: 68.25, err: '−2 (너무 작음)', tone: CBAD, tip: '부모와 상관없이 자식은 평균이라고 보는 방법입니다. 부모가 크다는 정보를 통째로 버리고 평균 68.25인치를 예측합니다.'},
  {name: '기울기 2/3', sub: '자료가 가리키는 답', pred: 70.25, err: '0 (딱 맞음)', tone: COK, tip: '부모가 평균보다 1인치 클 때 자식이 2/3인치 크다고 보는 방법입니다. 3인치 큰 부모이면 2인치만 커서 70.25인치입니다.'},
];

const TICKS = [68, 69, 70, 71, 72];

export default function RegressionThreeGuesses() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="부모 키가 71.25인치일 때 세 방법의 예측"
      caption="어른 키의 평균은 68.25인치이고, 평균보다 3인치 큰 부모 71.25인치의 자식은 평균 70.25인치입니다. 파란 점선이 이 실제 평균이고, 주황 점이 방법마다 내놓은 예측입니다. 점과 파란 선 사이의 거리가 예측의 어긋남입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="부모 키 71.25인치의 자식 실제 평균은 70.25인치이다. 자식이 부모와 같다고 보면 71.25로 예측해 1인치 크고, 자식이 평균이라고 보면 68.25로 예측해 2인치 작다. 기울기 2/3로 보면 70.25로 예측해 정확히 맞는다."
        >
          <g {...tipProps('부모 키가 평균보다 3인치 큰 71.25인치일 때 자식 키를 맞히는 문제입니다. 부모 키가 입력이고 자식 키가 레이블입니다.')}>
            <rect x={14} y={HEAD_Y - 15} width={240} height={20} fill="none" pointerEvents="all" />
            <text x={16} y={HEAD_Y} className={s.t} style={{fontWeight: 700}}>부모 71.25인치의 자식 키는?</text>
            <TipMark x={16} y={HEAD_Y} text="부모 71.25인치의 자식 키는?" bold anchor="start" />
          </g>

          {/* 세로선: 전체 평균, 실제 평균 */}
          <g {...tipProps('어른 전체의 평균 키 68.25인치입니다. 부모 키 71.25는 이보다 3인치 큽니다.')}>
            <line x1={X(MEAN)} y1={TOP_LAB_Y + 6} x2={X(MEAN)} y2={AXIS_Y} stroke={MUTED} strokeWidth={1.5} strokeDasharray="2 4" />
            <line x1={X(MEAN)} y1={TOP_LAB_Y + 6} x2={X(MEAN)} y2={AXIS_Y} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <text x={X(MEAN)} y={TOP_LAB_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>전체 평균 68.25</text>
            <TipMark x={X(MEAN)} y={TOP_LAB_Y} text="전체 평균 68.25" size={11.5} bold />
          </g>
          <g {...tipProps('이런 부모를 둔 자식들의 실제 평균 키 70.25인치입니다. 예측이 이 선에 가까울수록 잘 맞힌 것입니다.')}>
            <line x1={X(ACTUAL)} y1={TOP_LAB_Y + 6} x2={X(ACTUAL)} y2={AXIS_Y} stroke={CA} strokeWidth={2.5} strokeDasharray="6 4" />
            <line x1={X(ACTUAL)} y1={TOP_LAB_Y + 6} x2={X(ACTUAL)} y2={AXIS_Y} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <text x={X(ACTUAL)} y={TOP_LAB_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CA}}>실제 평균 70.25</text>
            <TipMark x={X(ACTUAL)} y={TOP_LAB_Y} text="실제 평균 70.25" size={11.5} bold />
          </g>

          {/* 방법 세 줄 */}
          {METHODS.map((m, i) => {
            const cy = ROW_Y0 + i * ROW_STEP;
            const px = X(m.pred);
            const ax = X(ACTUAL);
            const gap = Math.abs(px - ax);
            const lo = Math.min(px, ax);
            const mid = (px + ax) / 2;
            return (
              <g key={m.name}>
                <line x1={AX0} y1={cy} x2={AX1} y2={cy} stroke={LINE} strokeWidth={1} />
                <g {...tipProps(m.tip)}>
                  <rect x={12} y={cy - 22} width={128} height={44} fill="none" pointerEvents="all" />
                  <text x={16} y={cy - 2} className={s.t} style={{fontWeight: 700}}>{m.name}</text>
                  <TipMark x={16} y={cy - 2} text={m.name} bold anchor="start" />
                  <text x={16} y={cy + 15} className={s.ts}>{m.sub}</text>
                </g>

                {gap > 1 ? (
                  <line x1={lo + (px < ax ? 8 : 0)} y1={cy} x2={lo + gap - (px < ax ? 0 : 8)} y2={cy} stroke={m.tone} strokeWidth={3} strokeLinecap="round" />
                ) : null}

                <g {...tipProps(`${m.name}의 예측입니다. 자식 키를 ${m.pred}인치로 내놓습니다.`)}>
                  <circle cx={px} cy={cy} r={12} fill="transparent" pointerEvents="all" />
                  <circle cx={px} cy={cy} r={7} fill={CB} stroke={BASE} strokeWidth={1.5} />
                  <text x={px} y={cy - 14} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CB, ...halo}}>{`예측 ${m.pred}`}</text>
                  <TipMark x={px} y={cy - 14} text={`예측 ${m.pred}`} size={11.5} bold />
                </g>

                <g {...tipProps(`예측에서 실제 평균을 뺀 값입니다. ${m.err.startsWith('0') ? '예측과 실제 평균이 같아 어긋남이 없습니다.' : m.err.startsWith('+') ? '+이면 너무 크게 예측한 것입니다.' : '−이면 너무 작게 예측한 것입니다.'}`)}>
                  <rect x={mid - 52} y={cy + 8} width={104} height={20} fill="none" pointerEvents="all" />
                  <text x={mid} y={cy + 23} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: m.tone, ...halo}}>{m.err}</text>
                  <TipMark x={mid} y={cy + 23} text={m.err} size={11.5} bold />
                </g>
              </g>
            );
          })}

          {/* 가로축 */}
          <line x1={AX0} y1={AXIS_Y} x2={AX1} y2={AXIS_Y} stroke="var(--ifm-color-emphasis-400)" strokeWidth={1.5} />
          {TICKS.map((v) => (
            <g key={`tk-${v}`}>
              <line x1={X(v)} y1={AXIS_Y} x2={X(v)} y2={AXIS_Y + 5} stroke="var(--ifm-color-emphasis-400)" strokeWidth={1.5} />
              <text x={X(v)} y={AXIS_Y + 19} textAnchor="middle" className={s.ts}>{v}</text>
            </g>
          ))}
          <g {...tipProps('가로축은 자식 키(인치)입니다. 오른쪽일수록 키가 큽니다.')}>
            <rect x={AX0} y={AXIS_Y + 24} width={AX1 - AX0} height={20} fill="none" pointerEvents="all" />
            <text x={(AX0 + AX1) / 2} y={AXIS_Y + 38} textAnchor="middle" className={s.ts}>자식 키 (인치)</text>
            <TipMark x={(AX0 + AX1) / 2} y={AXIS_Y + 38} text="자식 키 (인치)" size={11.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
