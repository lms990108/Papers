import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 실패 질문 60개를 정답 청크의 kNN 순위(가로)와 BM25 순위(세로)로 네 칸에 나눈 정적 그림.
// 칸 숫자: 9 + 21 + 17 + 13 = 60. 모두 설명용 값이다.
// 색: 리랭커 파랑(--va), BM25 하이브리드 주황(--vb), 둘 다 가능 초록(--vok), 입력 쪽 손질 보라(--vc).
// 좌표: viewBox 560 x 340. 격자 x 140~540, y 64~304. 칸 200 x 120.

const W = 560;
const H = 340;
const GX = 140;
const GY = 64;
const CW = 200;
const CH = 120;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CELLS = [
  {
    col: 0,
    row: 0,
    n: 9,
    color: 'var(--vok)',
    types: '근접 중복, 숫자',
    fix: '하이브리드나 리랭커',
    tip: '정답이 kNN 6~100위이고 BM25로도 10위 안에 듭니다. 두 검색 모두 정답 근처까지는 갑니다. 하이브리드로 두 순위를 합치거나 리랭커로 다시 줄 세우면 상위 5개 안으로 올라올 가능성이 큽니다.',
  },
  {
    col: 0,
    row: 1,
    n: 21,
    color: 'var(--va)',
    types: '부정, 숫자, 근접 중복',
    fix: '리랭커',
    tip: '정답이 kNN 6~100위에는 있지만 BM25로는 10위 밖입니다. 후보 안에는 들었으니 순서만 바로잡으면 됩니다. 질문과 청크를 함께 읽는 리랭커(cross-encoder)가 맡을 몫입니다.',
  },
  {
    col: 1,
    row: 0,
    n: 17,
    color: 'var(--vb)',
    types: '식별자, 조항 번호, 약어',
    fix: 'BM25 하이브리드',
    tip: '정답이 kNN으로는 100위 안에도 없는데 BM25로는 10위 안에 듭니다. 질문과 정답에 같은 글자(오류 코드, 조항 번호)가 있다는 뜻입니다. 리랭커는 후보에 없는 청크를 살리지 못하니 BM25 결과를 섞어야 합니다.',
  },
  {
    col: 1,
    row: 1,
    n: 13,
    color: 'var(--vc)',
    types: '청크 경계, 사내 용어, 한영',
    fix: '입력·청킹·파인튜닝',
    tip: '두 검색 모두 정답을 찾지 못했습니다. 질문과 정답 청크가 글자도 뜻도 멀리 있거나, 정답이 두 청크로 나뉘어 어느 청크에도 온전히 없습니다. 검색 방식이 아니라 청크와 용어를 고쳐야 합니다.',
  },
];

export default function RetrievalFailuresDiagnosis() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="실패 질문 60개를 정답 청크의 두 순위로 나누기"
      caption="가로는 kNN 검색에서 정답 청크의 순위, 세로는 같은 질문을 BM25로 검색했을 때의 순위입니다. 칸마다 질문 수, 많이 보이는 실패 유형, 먼저 볼 해법을 적었습니다. 리랭커로 고칠 수 있는 칸은 왼쪽 두 칸(30개), 하이브리드로 고칠 수 있는 칸은 위쪽 두 칸(26개)이고 오른쪽 아래 13개는 어느 쪽으로도 안 됩니다. 숫자는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="2행 2열 표. 가로는 kNN 정답 순위 6에서 100위와 100위 밖, 세로는 BM25 정답 순위 10위 안과 밖. 왼쪽 위 9개는 하이브리드나 리랭커, 왼쪽 아래 21개는 리랭커, 오른쪽 위 17개는 BM25 하이브리드, 오른쪽 아래 13개는 입력 다듬기와 청킹과 파인튜닝."
        >
          {/* 가로축 머리글 */}
          <text x={GX + CW} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            kNN 검색에서 정답 청크의 순위
          </text>
          <text x={GX + CW / 2} y={48} textAnchor="middle" className={s.t}>
            6~100위 (후보 안)
          </text>
          <text x={GX + CW * 1.5} y={48} textAnchor="middle" className={s.t}>
            100위 밖 (후보 밖)
          </text>

          {/* 세로축 머리글 */}
          <text x={14} y={GY + CH} textAnchor="middle" className={s.t} style={{fontWeight: 700}} transform={`rotate(-90 14 ${GY + CH})`}>
            BM25에서 정답 순위
          </text>
          <text x={GX - 12} y={GY + CH / 2 + 4} textAnchor="end" className={s.t}>
            10위 안
          </text>
          <text x={GX - 12} y={GY + CH * 1.5 + 4} textAnchor="end" className={s.t}>
            10위 밖
          </text>

          {CELLS.map((c) => {
            const x = GX + c.col * CW;
            const y = GY + c.row * CH;
            const cx = x + CW / 2;
            return (
              <g key={`${c.col}-${c.row}`} {...tipProps(c.tip)}>
                <rect x={x + 3} y={y + 3} width={CW - 6} height={CH - 6} rx={6} fill={tint(c.color, 16)} stroke={c.color} strokeWidth={1.4} pointerEvents="all" />
                <text x={cx} y={y + 42} textAnchor="middle" style={{fill: c.color, fontWeight: 800, fontSize: 28}}>
                  {c.n}
                </text>
                <text x={cx} y={y + 68} textAnchor="middle" className={s.ts}>
                  {c.types}
                </text>
                <text x={cx} y={y + 94} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: c.color}}>
                  → {c.fix}
                </text>
                <TipMark x={cx} y={y + 94} text={`→ ${c.fix}`} bold />
              </g>
            );
          })}
          <line x1={GX} y1={GY + CH * 2 + 14} x2={GX + CW * 2} y2={GY + CH * 2 + 14} stroke={LINE} strokeWidth={1} />
          <text x={GX + CW} y={GY + CH * 2 + 22} textAnchor="middle" className={s.ts} dy={6}>
            합계 60 = 9 + 21 + 17 + 13
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
