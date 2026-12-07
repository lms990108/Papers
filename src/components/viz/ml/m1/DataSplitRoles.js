import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 리뷰 열 개를 학습 6, 검증 2, 시험 2로 나누고, 집합마다 언제 쓰는지(1 학습, 2 검증, 3 시험)를 보여 주는 정적 그림.
// 색: 학습 파랑(--va), 검증 주황(--vb), 시험 보라(--vc).
// 좌표: viewBox 460 x 330. 칸 10개 x 36 + 간격 4, 시작 x 32. 아래에 역할 행 세 개.

const W = 460;
const H = 328;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const GROUPS = [
  {
    id: 'train',
    name: '학습',
    n: 6,
    color: 'var(--va)',
    title: '파라미터(가중치)를 움직일 때',
    l1: '가중치는 이 6개로만 고칩니다.',
    l2: '여기서 오류가 0이어도 잘 배웠다는 뜻은 아닙니다.',
    tip: '학습 6개입니다. 모델이 가중치를 맞추려고 보는 데이터라서 여기서 잰 오류는 새 입력에서의 성능이 아닙니다.',
  },
  {
    id: 'val',
    name: '검증',
    n: 2,
    color: 'var(--vb)',
    title: '사람이 고르는 값을 정할 때',
    l1: 'learning rate, 정칙화 계수 같은 값.',
    l2: '둘 다 틀리면 검증 오류율 1, 외운 것으로 봅니다.',
    tip: '검증 2개입니다. 하이퍼파라미터를 고를 때 점수를 봅니다. 학습 오류가 0이어도 검증 2개를 모두 틀리면 검증 오류율은 1이고, 보고할 값은 이쪽입니다.',
  },
  {
    id: 'test',
    name: '시험',
    n: 2,
    color: 'var(--vc)',
    title: '모든 선택이 끝난 뒤 딱 한 번',
    l1: '점수를 본 뒤에는 값을 다시 고르지 않습니다.',
    l2: '이 점수가 새 입력에서의 실제 수준입니다.',
    tip: '시험 2개입니다. 값을 모두 정한 뒤에 한 번만 잽니다. 점수를 보고 또 바꾸면 이 데이터도 검증 데이터가 됩니다.',
  },
];

const N = 10;
const CELL_W = 36;
const CELL_GAP = 4;
const X0 = (W - (N * CELL_W + (N - 1) * CELL_GAP)) / 2;
const cellX = (i) => X0 + i * (CELL_W + CELL_GAP);

const HEAD_Y = 18;
const CELL_Y = 30;
const CELL_H = 32;
const LAB_Y = 93;

const ROW_Y0 = 108;
const ROW_H = 64;
const ROW_GAP = 8;
const rowY = (i) => ROW_Y0 + i * (ROW_H + ROW_GAP);
const ROW_X = 14;
const ROW_W = W - 28;

export default function DataSplitRoles() {
  const {tipProps, tipLayer} = useSvgTip();
  let idx = 0;
  const bounds = GROUPS.map((g) => {
    const start = idx;
    idx += g.n;
    return {start, end: idx - 1};
  });

  return (
    <Viz
      title="리뷰 열 개를 6, 2, 2로 나눠 쓰는 순서"
      caption="리뷰 열 개를 학습 6개, 검증 2개, 시험 2개로 나눈 예입니다. 아래 줄은 집합마다 언제 쓰는지를 1, 2, 3번 순서로 적은 것입니다. 6, 2, 2는 예일 뿐 정해진 비율이 아닙니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="리뷰 열 개 중 1번부터 6번이 학습, 7번과 8번이 검증, 9번과 10번이 시험이다. 학습 6개는 파라미터를 움직일 때, 검증 2개는 learning rate 같은 사람이 고르는 값을 정할 때, 시험 2개는 모든 선택이 끝난 뒤 딱 한 번 쓴다. 학습 오류가 0이어도 검증 2개를 모두 틀리면 검증 오류율이 1이다."
        >
          <g {...tipProps('데이터 한 건이 리뷰 한 개입니다. 열 개를 겹치지 않게 세 집합으로 나눕니다.')}>
            <rect x={X0 - 6} y={HEAD_Y - 15} width={150} height={20} fill="none" pointerEvents="all" />
            <text x={X0} y={HEAD_Y} className={s.t} style={{fontWeight: 700}}>리뷰 열 개</text>
            <TipMark x={X0} y={HEAD_Y} text="리뷰 열 개" bold anchor="start" />
          </g>

          {Array.from({length: N}, (_, i) => {
            const gi = bounds.findIndex((b) => i >= b.start && i <= b.end);
            const g = GROUPS[gi];
            return (
              <g key={`c-${i}`} {...tipProps(`리뷰 ${i + 1}번입니다. ${g.name} 집합에 들어 있습니다.`)}>
                <rect x={cellX(i)} y={CELL_Y} width={CELL_W} height={CELL_H} rx={6} fill={tint(g.color, 18)} stroke={g.color} strokeWidth={1.5} pointerEvents="all" />
                <text x={cellX(i) + CELL_W / 2} y={CELL_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 500}}>{i + 1}</text>
              </g>
            );
          })}

          {/* 집합별 괄호와 이름 */}
          {GROUPS.map((g, gi) => {
            const x1 = cellX(bounds[gi].start);
            const x2 = cellX(bounds[gi].end) + CELL_W;
            const label = `${g.name} ${g.n}개`;
            return (
              <g key={`b-${g.id}`} {...tipProps(g.tip)}>
                <path d={`M${x1} ${CELL_Y + CELL_H + 6} L${x1} ${CELL_Y + CELL_H + 12} L${x2} ${CELL_Y + CELL_H + 12} L${x2} ${CELL_Y + CELL_H + 6}`} fill="none" stroke={g.color} strokeWidth={2} strokeLinejoin="round" />
                <rect x={x1} y={LAB_Y - 14} width={x2 - x1} height={20} fill="none" pointerEvents="all" />
                <text x={(x1 + x2) / 2} y={LAB_Y} textAnchor="middle" className={s.ts} style={{fill: g.color, fontWeight: 700}}>{label}</text>
                <TipMark x={(x1 + x2) / 2} y={LAB_Y} text={label} size={11.5} bold />
              </g>
            );
          })}

          {/* 역할 행 */}
          {GROUPS.map((g, i) => {
            const y = rowY(i);
            return (
              <g key={`r-${g.id}`}>
                <g {...tipProps(g.tip)}>
                  <rect x={ROW_X} y={y} width={ROW_W} height={ROW_H} rx={9} fill={SURF} stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
                  <circle cx={ROW_X + 20} cy={y + ROW_H / 2} r={11} fill={g.color} />
                  <text x={ROW_X + 20} y={y + ROW_H / 2 + 4.5} textAnchor="middle" className={s.t} style={{fill: '#fff', fontWeight: 700}}>{i + 1}</text>
                  <rect x={ROW_X + 40} y={y + 14} width={64} height={36} rx={8} fill={tint(g.color, 18)} stroke={g.color} strokeWidth={1.5} />
                  <text x={ROW_X + 72} y={y + 29} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{g.name}</text>
                  <text x={ROW_X + 72} y={y + 44} textAnchor="middle" className={s.ts}>{`${g.n}개`}</text>
                  <text x={ROW_X + 118} y={y + 20} className={s.t} style={{fontWeight: 700}}>{g.title}</text>
                  <TipMark x={ROW_X + 118} y={y + 20} text={g.title} bold anchor="start" />
                  <text x={ROW_X + 118} y={y + 39} className={s.ts}>{g.l1}</text>
                  <text x={ROW_X + 118} y={y + 55} className={s.ts} style={{fontWeight: 600}}>{g.l2}</text>
                </g>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
