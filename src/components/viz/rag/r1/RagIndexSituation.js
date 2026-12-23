import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {BASE, SURF, LINE, tint, TOPIC_COLOR, topicOf, Lbl} from './ragSvg';

// RAG가 필요한 상황: 같은 질문을 (1) 규정 없이 (2) 규정집 전체와 함께 (3) 가까운 조각만 붙여 보낼 때 입력 길이와 결과를 비교하는 정적 그림.
// 막대 길이는 token 수에 비례한다(청크 20개 x 15px = 10,000 token). 청크 번호와 색은 청킹 그림과 같다.
// 좌표: viewBox 460 x 364. 범례 y 14, 행 3개(시작 y 34, 피치 112): 제목 +16, 막대 +26~+46, 결과 상자 +56~+98.

const W = 460;
const H = 364;
const BAR_X = 20;
const SEG = 15; // 청크 하나(500 token)의 폭
const BAR_Y = 26;
const BAR_H = 20;
const ROW0 = 34;
const PITCH = 112;
const RES_Y = 56;
const RES_H = 42;
const Q_W = 4; // 질문 약 20 token의 표시 폭(실제 비례로는 0.6px이라 보이게 키운 값)
const CHOSEN = [4, 5, 6]; // 검색으로 고른 청크

const ROWS = [
  {
    title: '① 규정 없이 질문만 보내기',
    tone: 'var(--vbad)',
    chunks: [],
    label: '질문만 약 20 token',
    res1: 'LLM 답: 보통 15일입니다.',
    res2: '학습에 없던 규정이라 근거 없이 그럴듯하게 이어 쓴 문장입니다',
    tipTitle: '모델은 학습 때 이 회사의 규정을 본 적이 없습니다. 질문만 받으면 일반적인 휴가 일수를 떠올려 그럴듯하게 답합니다.',
    tipRes: '맞을 수도 있지만 규정집 어디에도 근거를 두지 않은 답입니다. 규정이 15일이 아니라 20일이어도 모델은 알 수 없습니다.',
  },
  {
    title: '② 규정집 전체를 붙여 보내기',
    tone: 'var(--vb)',
    chunks: Array.from({length: 20}, (_, i) => i),
    label: '10,000 token',
    res1: '답은 나오지만 질문마다 10,000 token을 보냅니다',
    res2: '규정집이 context window보다 커지면 아예 넣지 못합니다',
    tipTitle: '규정집 한 권(10,000 token)을 질문 앞에 통째로 붙입니다. 답에 필요한 부분은 두어 줄뿐인데, 질문을 보낼 때마다 전체를 다시 보냅니다.',
    tipRes: '입력이 길수록 비용과 지연이 늘고 모델이 엉뚱한 부분에 끌려갈 수도 있습니다. context window는 모델이 한 번에 읽는 입력 길이의 한도입니다.',
  },
  {
    title: '③ 질문과 가까운 조각만 붙여 보내기 (RAG)',
    tone: 'var(--vok)',
    chunks: CHOSEN,
    label: '청크 3개, 1,500 token (15%)',
    res1: 'LLM 답: 연차는 15일입니다. (근거: 연차 청크)',
    res2: '필요한 부분 1,500 token만 읽어서 비용과 지연이 작습니다',
    tipTitle: '규정집을 500 token짜리 조각(청크) 20개로 나눠 두고, 질문과 가까운 조각 3개만 골라 붙입니다. 3 × 500 = 1,500 token이라 문서 전체의 15%입니다.',
    tipRes: '답에 필요한 연차 규정이 입력에 들어 있으니 모델은 그 문장을 읽고 답합니다. 근거가 되는 청크를 함께 보여 줄 수도 있습니다.',
  },
];

export default function RagIndexSituation() {
  const {tipProps, tipLayer} = useSvgTip();
  const legend = [
    {x: 20, c: TOPIC_COLOR[0], t: '연차 규정', tip: '연차에 관한 청크입니다. 이 그림에서 규정집은 연차 6개, 병가 7개, 출장 7개 청크로 나뉩니다.'},
    {x: 112, c: TOPIC_COLOR[1], t: '병가 규정', tip: '병가에 관한 청크입니다. "병가는 연차와 별도입니다"처럼 연차 질문과도 조금 관련이 있습니다.'},
    {x: 204, c: TOPIC_COLOR[2], t: '출장 규정', tip: '출장비와 출장 신청에 관한 청크입니다. 연차 질문과는 상관이 없습니다.'},
    {x: 296, c: BASE, t: '질문', tip: '"연차는 며칠인가요?"는 약 20 token이라 막대에서는 아주 작습니다. 눈에 띄게 4px로 그렸습니다.'},
  ];

  return (
    <Viz
      title="같은 질문을 세 가지 방법으로 보낼 때"
      caption="질문은 '연차는 며칠인가요?'입니다. 막대 하나가 모델에 보내는 입력(prompt)이고, 막대 길이는 token 수에 비례합니다. 칸 하나가 청크 하나(500 token)이며 색은 규정 주제입니다. 규정집 크기와 답은 설명을 위한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="같은 질문을 세 방법으로 보낼 때의 입력 길이와 결과. 첫째는 규정 없이 질문만 보내 모델이 근거 없이 15일이라고 추측한다. 둘째는 10,000 token짜리 규정집 전체를 붙여 비용과 지연이 크고 context window를 넘을 수 있다. 셋째는 질문과 가까운 청크 3개 1,500 token만 붙여 근거가 있는 답을 적은 비용으로 얻는다."
        >
          {legend.map((l) => (
            <g key={l.t}>
              <rect x={l.x} y={5} width={10} height={10} rx={2} fill={l.c} />
              <Lbl x={l.x + 16} y={14} text={l.t} size={11.5} anchor="start" tip={tipProps(l.tip)} />
            </g>
          ))}

          {ROWS.map((r, k) => {
            const top = ROW0 + k * PITCH;
            const barY = top + BAR_Y;
            const qx = BAR_X + r.chunks.length * SEG + (r.chunks.length ? 3 : 0);
            const labX = qx + Q_W + 8;
            return (
              <g key={r.title}>
                <Lbl x={16} y={top + 16} text={r.title} bold anchor="start" tip={tipProps(r.tipTitle)} />

                {r.chunks.length ? (
                  <g {...tipProps(k === 1 ? '청크 20개를 이어 붙인 규정집 전체입니다. 칸 하나가 500 token이고, 20칸이면 10,000 token입니다.' : '검색으로 고른 청크 3개입니다. 연차 청크 둘과, 연차와 별도라고 적힌 병가 청크 하나가 질문과 가까웠습니다.')}>
                    {r.chunks.map((ci, j) => (
                      <rect
                        key={ci}
                        x={BAR_X + j * SEG}
                        y={barY}
                        width={SEG}
                        height={BAR_H}
                        fill={tint(TOPIC_COLOR[topicOf(ci)], 55)}
                        stroke={SURF}
                        strokeWidth={1}
                        pointerEvents="all"
                      />
                    ))}
                  </g>
                ) : null}
                <g {...tipProps('질문 "연차는 며칠인가요?"입니다. 약 20 token이라 실제 비례로는 점 하나보다 작습니다.')}>
                  <rect x={qx} y={barY} width={Q_W} height={BAR_H} fill={BASE} pointerEvents="all" />
                </g>
                <Lbl x={labX} y={barY + 14} text={r.label} size={11.5} anchor="start" tip={tipProps(k === 0 ? '입력에는 질문밖에 없습니다. 규정 내용은 모델에 전달되지 않습니다.' : k === 1 ? '질문 하나를 보낼 때마다 10,000 token이 입력으로 들어갑니다.' : '질문 앞에 청크 3개(3 × 500 = 1,500 token)가 붙습니다. 규정집 전체의 15%입니다.')} />

                <g {...tipProps(r.tipRes)}>
                  <rect x={16} y={top + RES_Y} width={428} height={RES_H} rx={7} fill={tint(r.tone, 9)} stroke={r.tone} strokeWidth={1.5} />
                  <text x={28} y={top + RES_Y + 17} className={s.t} style={{fontWeight: 700}}>{r.res1}</text>
                  <text x={28} y={top + RES_Y + 34} className={s.ts}>{r.res2}</text>
                </g>
              </g>
            );
          })}
          <line x1={16} y1={ROW0 + PITCH - 7} x2={W - 16} y2={ROW0 + PITCH - 7} stroke={LINE} strokeDasharray="4 4" />
          <line x1={16} y1={ROW0 + 2 * PITCH - 7} x2={W - 16} y2={ROW0 + 2 * PITCH - 7} stroke={LINE} strokeDasharray="4 4" />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
