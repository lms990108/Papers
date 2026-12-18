import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// kNN만으로 연 사내 문서 검색에서 사용자가 "틀렸다"고 표시한 질문 네 개를 나란히 놓은 정적 그림.
// 줄마다 왼쪽: 질문, 1위로 나온 청크와 점수, 정답 청크와 점수. 오른쪽: 정답 청크의 순위(1~40위 축, 상위 5개 칸은 초록).
// 숫자(순위·코사인)는 설명용 값이다. 네 줄 모두 1위와 정답의 점수 차가 0.03~0.05로 작다.
// 좌표: viewBox 600 x 340. 줄 높이 74, 첫 줄 위쪽 y 40. 순위축 x 410(1위) ~ 580(40위).

const W = 600;
const H = 340;
const TOP = 40;
const ROW = 74;
const AX0 = 410;
const AX1 = 580;
const MAXR = 40;
const rx = (r) => AX0 + ((r - 1) / (MAXR - 1)) * (AX1 - AX0);

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROWS = [
  {
    tag: '식별자',
    q: 'E-4031 오류 나면 어떻게 해요?',
    top: 'E-4013 통신 오류 조치 절차',
    topScore: 0.84,
    gold: 'E-4031 인증서 만료 오류 조치',
    goldScore: 0.81,
    rank: 14,
    tip: '오류 코드 질문입니다. 1위는 숫자 두 자리만 순서가 바뀐 E-4013 문서입니다. 두 코드는 같은 글자 조각으로 이루어져 벡터가 거의 같고, 둘 다 "오류 조치"라는 같은 주제라 임베딩은 둘을 거의 구별하지 못합니다.',
  },
  {
    tag: '숫자',
    q: '출장비 50만 원 넘으면 누가 결재해요?',
    top: '출장비 30만 원 이하는 팀장 전결',
    topScore: 0.88,
    gold: '50만 원 초과 시 본부장 결재',
    goldScore: 0.85,
    rank: 6,
    tip: '금액 비교 질문입니다. 임베딩은 "출장비·결재·금액"이라는 주제는 잘 잡지만 50만이 30만보다 크다는 비교는 하지 못합니다. 정답은 6위라 상위 5개에서 한 칸 밀렸습니다.',
  },
  {
    tag: '부정',
    q: '재택근무 안 되는 직무가 뭐예요?',
    top: '재택근무 가능 직무 목록',
    topScore: 0.9,
    gold: '재택근무 적용 제외 직무',
    goldScore: 0.86,
    rank: 9,
    tip: '부정 질문입니다. "안 되는"이 빠진 것과 거의 같은 벡터가 되어 정반대 내용인 "가능 직무" 청크가 1위로 올라왔습니다.',
  },
  {
    tag: '사내 용어',
    q: 'GW 결재선 바꾸는 법',
    top: '전자결재 규정 총칙',
    topScore: 0.79,
    gold: '그룹웨어 결재선 설정 방법',
    goldScore: 0.74,
    rank: 31,
    tip: 'GW는 이 회사에서 그룹웨어를 줄여 부르는 말입니다. 모델은 이 약어를 학습한 적이 없어 "결재"라는 단어에 기대 규정 총칙을 1위로 올렸고, 정답은 31위까지 밀렸습니다.',
  },
];

export default function RetrievalFailuresMap() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="kNN만 쓸 때 틀린 질문 네 개: 1위 청크와 정답 청크의 순위"
      caption="왼쪽은 질문과 검색 1위 청크, 사람이 고른 정답 청크입니다. 괄호 안은 질문과의 코사인 유사도입니다. 오른쪽 축은 정답 청크가 몇 위였는지 보여 주고 초록 칸이 LLM에 넘기는 상위 5개입니다. 네 질문 모두 1위와 정답의 점수 차가 0.05 이하인데 정답은 5위 밖에 있습니다. 숫자는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="질문 네 개의 검색 결과. 오류 코드 질문은 비슷한 코드 문서가 1위이고 정답은 14위, 금액 질문은 30만 원 이하 규정이 1위이고 정답은 6위, 부정 질문은 가능 직무 목록이 1위이고 정답은 9위, 사내 약어 질문은 규정 총칙이 1위이고 정답은 31위다. 상위 5개 안에 정답이 든 질문은 없다."
        >
          {/* 순위축 머리글 */}
          <text x={(AX0 + AX1) / 2} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            정답 청크의 순위
          </text>
          <text x={12} y={18} className={s.t} style={{fontWeight: 700}}>
            질문과 검색 결과
          </text>

          {ROWS.map((r, i) => {
            const y0 = TOP + i * ROW;
            const axY = y0 + 32;
            return (
              <g key={r.tag}>
                {/* 줄 구분선 */}
                {i > 0 ? <line x1={8} y1={y0 - 10} x2={W - 8} y2={y0 - 10} stroke={LINE} strokeWidth={1} /> : null}

                {/* 왼쪽: 질문과 결과 */}
                <g {...tipProps(r.tip)}>
                  <rect x={8} y={y0 - 8} width={384} height={ROW - 6} fill="transparent" pointerEvents="all" />
                  <rect x={12} y={y0 - 1} width={62} height={18} rx={9} fill={tint('var(--vc)', 18)} stroke="var(--vc)" strokeWidth={1} />
                  <text x={43} y={y0 + 12} textAnchor="middle" className={s.ts} style={{fill: 'var(--vc)', fontWeight: 700}}>
                    {r.tag}
                  </text>
                  <text x={82} y={y0 + 13} className={s.t} style={{fontWeight: 700}}>
                    {r.q}
                  </text>
                  <TipMark x={82} y={y0 + 13} text={r.q} bold anchor="start" />
                  <text x={20} y={y0 + 36} className={s.ts}>
                    <tspan style={{fill: 'var(--vbad)', fontWeight: 700}}>1위</tspan> {r.top} ({r.topScore.toFixed(2)})
                  </text>
                  <text x={20} y={y0 + 54} className={s.ts}>
                    <tspan style={{fill: 'var(--vok)', fontWeight: 700}}>정답</tspan> {r.gold} ({r.goldScore.toFixed(2)})
                  </text>
                </g>

                {/* 오른쪽: 순위축 */}
                <g
                  {...tipProps(
                    `정답 청크는 ${r.rank}위입니다. 상위 5개만 LLM에 넘기므로 이 질문의 답은 prompt에 들어가지 않습니다. 1위와 점수 차는 ${(r.topScore - r.goldScore).toFixed(2)}입니다.`
                  )}
                >
                  <rect x={AX0 - 6} y={axY - 16} width={AX1 - AX0 + 12} height={36} fill="transparent" pointerEvents="all" />
                  <rect x={rx(1) - 4} y={axY - 8} width={rx(5) - rx(1) + 8} height={16} rx={3} fill={tint('var(--vok)', 25)} stroke="var(--vok)" strokeWidth={1} />
                  <line x1={AX0} y1={axY} x2={AX1} y2={axY} stroke={LINE} strokeWidth={1.5} />
                  {[1, 10, 20, 30, 40].map((t) => (
                    <g key={t}>
                      <line x1={rx(t)} y1={axY - 3} x2={rx(t)} y2={axY + 3} stroke={LINE} strokeWidth={1} />
                      {i === ROWS.length - 1 ? (
                        <text x={rx(t)} y={axY + 30} textAnchor="middle" className={s.ts}>
                          {t}
                        </text>
                      ) : null}
                    </g>
                  ))}
                  <circle cx={rx(r.rank)} cy={axY} r={6} fill="var(--vbad)" />
                  <text x={rx(r.rank)} y={axY - 12} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
                    {r.rank}위
                  </text>
                </g>
              </g>
            );
          })}
          <text x={rx(3)} y={TOP - 6} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 600}}>
            상위 5
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
