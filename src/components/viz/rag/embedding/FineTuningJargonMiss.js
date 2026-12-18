import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 사내 용어 질문 하나를 원래 임베딩 모델로 검색했을 때의 kNN 순위를 보여 주는 정적 그림.
// 위: 질문 상자. 아래: 1~9위 청크 목록과 코사인 막대. 상위 5개(LLM에 넘기는 범위)는 파랑, 정답(9위)은 초록.
// 좌표: viewBox 460 x 404.

const W = 460;
const H = 404;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROWS = [
  {t: '해외 출장 경비 정산 기준', v: 0.61, why: '질문의 "해외 출장"과 같은 말이 들어 있어 1위입니다. 경비 정산 규정이라 노트북 반출과는 관계없습니다.'},
  {t: '출장 신청과 승인 절차', v: 0.59, why: '"출장"이 겹칩니다. 출장 자체를 신청하는 절차이지 장비를 가져가는 절차가 아닙니다.'},
  {t: '해외 출장 시 보안 유의사항', v: 0.57, why: '출장과 보안이라는 주제가 가까워 높게 나왔습니다. 반출 신청 방법은 적혀 있지 않습니다.'},
  {t: '노트북 교체 주기와 신청', v: 0.55, why: '"노트북"이 겹칩니다. 새 노트북을 받는 절차라 회사 밖으로 가져가는 일과는 다릅니다.'},
  {t: '출장 숙박비 한도', v: 0.54, why: '"출장"이 겹치는 또 다른 경비 규정입니다.'},
  {t: '개인 노트북 업무 사용 금지', v: 0.52, why: '"노트북"이 겹칩니다. 여기서부터는 LLM에 넘기는 상위 5개 밖입니다.'},
  {t: '출장 중 사고 보고', v: 0.51, why: '"출장"이 겹치는 안전 규정입니다.'},
  {t: '해외 로밍 요금 지원', v: 0.50, why: '해외 출장과 주제가 가까운 통신비 규정입니다.'},
  {t: '전산 자산 사외 반출 신청', v: 0.49, ok: true, why: '정답입니다. 이 회사에서 노트북은 "전산 자산", 회사 밖으로 가져가는 일은 "반출"이라 질문과 겹치는 단어가 하나도 없습니다. 원래 모델은 이 둘이 같은 이야기라는 것을 몰라 9위에 놓았습니다.'},
];

const Q_Y = 14;
const Q_H = 50;
const LIST_Y = 100;
const ROW_H = 30;
const RANK_X = 30;
const TITLE_X = 48;
const BAR_X = 262;
const BAR_W = 140;
const VMIN = 0.4;
const VMAX = 0.65;
const barLen = (v) => ((v - VMIN) / (VMAX - VMIN)) * BAR_W;

export default function FineTuningJargonMiss() {
  const {tipProps, tipLayer} = useSvgTip();
  const top5Bottom = LIST_Y + 5 * ROW_H;

  return (
    <Viz
      title="사내 용어가 들어간 질문을 원래 모델로 검색한 순위"
      caption="질문의 단어(출장, 노트북)가 들어간 청크가 위를 차지하고, 정답인 전산 자산 반출 청크는 9위입니다. LLM에는 상위 5개만 넘어가므로 정답은 답에 쓰이지 않습니다. 순위와 점수는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="질문 '해외 출장 갈 때 노트북 가져가려면 뭘 해야 해?'를 검색한 결과 목록이다. 1위부터 8위까지는 출장 경비 정산, 출장 신청, 보안 유의사항, 노트북 교체처럼 출장이나 노트북이 들어간 청크이고 점수는 0.61에서 0.50이다. 정답인 전산 자산 사외 반출 신청은 0.49로 9위이며, 상위 5개만 LLM에 넘어간다."
        >
          <g {...tipProps('직원이 agent-api에 보낸 질문입니다. 질문은 BGE-M3로 임베딩되고 docs-v1의 청크 벡터와 코사인으로 비교됩니다.')}>
            <rect x={16} y={Q_Y} width={W - 32} height={Q_H} rx={8} fill={tint('var(--vc)', 12)} stroke="var(--vc)" strokeWidth={1.5} pointerEvents="all" />
            <text x={32} y={Q_Y + 21} className={s.ts}>
              질문
            </text>
            <text x={32} y={Q_Y + 40} className={s.t} style={{fontWeight: 600}}>
              해외 출장 갈 때 노트북 가져가려면 뭘 해야 해?
            </text>
          </g>

          <text x={TITLE_X} y={LIST_Y - 10} className={s.ts}>
            검색된 청크 (kNN 순위)
          </text>
          <text x={BAR_X} y={LIST_Y - 10} className={s.ts}>
            코사인 유사도
          </text>

          <g {...tipProps('agent-api는 상위 5개 청크만 LLM에게 넘깁니다. 이 안에 정답이 없으면 LLM은 출장 경비나 보안 규정을 근거로 엉뚱하게 답하거나 모른다고 답합니다.')}>
            <rect x={16} y={LIST_Y - 2} width={W - 32} height={5 * ROW_H + 4} rx={6} fill={tint('var(--va)', 8)} stroke="var(--va)" strokeWidth={1.2} strokeDasharray="5 3" pointerEvents="all" />
          </g>
          <text x={W - 22} y={top5Bottom + 16} textAnchor="end" className={s.ts} style={{fill: 'var(--va)'}}>
            ↑ LLM에 넘기는 상위 5개
          </text>

          {ROWS.map((r, i) => {
            const y = LIST_Y + i * ROW_H + (i >= 5 ? 26 : 0);
            const cy = y + ROW_H / 2;
            const color = r.ok ? 'var(--vok)' : i < 5 ? 'var(--va)' : MUTED;
            return (
              <g key={r.t} {...tipProps(`${i + 1}위, 코사인 ${r.v.toFixed(2)}. ${r.why}`)}>
                {r.ok ? <rect x={16} y={y + 1} width={W - 32} height={ROW_H - 2} rx={6} fill={tint('var(--vok)', 14)} stroke="var(--vok)" strokeWidth={1.5} /> : null}
                <rect x={16} y={y} width={W - 32} height={ROW_H} fill="transparent" pointerEvents="all" />
                <text x={RANK_X} y={cy + 4.5} textAnchor="end" className={s.ts}>
                  {i + 1}
                </text>
                <text x={TITLE_X} y={cy + 4.5} className={s.t} style={{fontWeight: r.ok ? 700 : 400}}>
                  {r.t}
                </text>
                <TipMark x={TITLE_X} y={cy + 4.5} text={r.t} anchor="start" bold={!!r.ok} />
                <rect x={BAR_X} y={cy - 6} width={barLen(r.v)} height={12} rx={3} fill={color} fillOpacity={r.ok ? 0.9 : 0.7} />
                <text x={BAR_X + barLen(r.v) + 6} y={cy + 4} className={s.ts}>
                  {r.v.toFixed(2)}
                </text>
              </g>
            );
          })}
          <line x1={16} y1={top5Bottom + 24} x2={W - 16} y2={top5Bottom + 24} stroke={LINE} strokeWidth={1} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
