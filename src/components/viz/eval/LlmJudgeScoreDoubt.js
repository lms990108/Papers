import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';
import {BASE, SURF, LINE, MUTED, tint, Lab, Lines, Panel, ArrowDef} from './llmJudgeKit';

// 심판에게 1~5점 채점을 시켰더니 3.1에서 3.8로 올랐지만, 길이·순서·기준 세 가지 때문에 그대로 믿기 어렵다는 정적 상황 그림.
// 좌표: viewBox 460 x 414. 위(y 14~190) 채점 흐름, 구분선 y 208, 아래(y 248~398) 의심 카드 셋.

const W = 460;
const H = 414;
const CA = 'var(--va)';
const CB = 'var(--vb)';

// 위: 버전 상자, 심판, 점수
const VER_Y = 14;
const VER_H = 44;
const VER_W = 170;
const VER_CX = [125, 335];
const JUDGE_Y = 88;
const JUDGE_H = 40;
const SC_Y = 150;
const SC_H = 38;
const SC_W = 130;

// 아래: 카드 셋
const CARD_Y = 250;
const CARD_H = 148;
const CARD_W = 136;
const CARD_X = [18, 162, 306];

const TIP_OLD = '고치기 전 prompt로 만든 답 200개입니다. 환불 문의 질문 200개에 돌렸습니다.';
const TIP_NEW = '고친 prompt로 만든 답 200개입니다. 같은 질문 200개에 돌렸습니다.';
const TIP_JUDGE = '채점 기준(rubric)과 답을 받아 점수를 내는 LLM입니다. 여기서는 기준 없이 "1~5점으로 채점해 줘"만 시켰습니다.';
const TIP_S_OLD = '기존 버전 답의 평균 점수입니다.';
const TIP_S_NEW = '새 버전 답의 평균 점수입니다. 3.1에서 3.8로 올라서 개선처럼 보입니다.';
const TIP_UP = '점수가 3.1에서 3.8로 올랐습니다. 이 상승이 정말 답이 좋아져서인지가 아래 세 가지 의심입니다.';
const TIP_HEAD = '점수가 올랐다고 바로 개선이라고 읽으면 안 되는 이유입니다. 아래 세 가지는 뒤 절에서 편향으로 하나씩 다룹니다.';

const TIP_LEN = '길이: 새 prompt가 답을 길게 만들었고 심판이 긴 답에 점수를 더 줬을 수 있습니다. 뒤에서 verbosity bias라고 부릅니다.';
const TIP_LEN_OLD = '기존 버전의 답 길이입니다(그림 속 길이는 설명용입니다).';
const TIP_LEN_NEW = '새 버전의 답 길이입니다. 내용이 늘지 않았어도 길이만으로 점수가 오를 수 있습니다.';
const TIP_ORD = '순서: 두 답을 나란히 보여 줬다면 먼저 나온 쪽에 끌렸을 수 있습니다. 뒤에서 position bias라고 부릅니다.';
const TIP_ORD_1 = '먼저 나온 답입니다. 내용과 상관없이 이쪽을 고르는 경향이 있을 수 있습니다.';
const TIP_ORD_2 = '나중에 나온 답입니다.';
const TIP_STD = '기준: "1~5점"이 무엇을 뜻하는지 정하지 않았으니 심판이 자기 기준으로 채점했을 수 있습니다. 해법은 뒤의 rubric 쓰기입니다.';
const TIP_STD_PILL = '점수 칸입니다. 3점이 무엇이고 5점이 무엇인지 적어 두지 않아서 심판 마음대로 읽습니다.';

export default function LlmJudgeScoreDoubt() {
  const {tipProps, tipLayer} = useSvgTip();
  const verBottom = VER_Y + VER_H;
  const judgeBottom = JUDGE_Y + JUDGE_H;
  const judgeX = 40;
  const judgeW = W - 80;

  const cards = [
    {title: 'Length', head: '길이', tip: TIP_LEN, lines: ['새 답이 길어지면', '긴 답에 점수를', '더 줬을 수도']},
    {title: 'Order', head: '순서', tip: TIP_ORD, lines: ['두 답을 나란히 보면', '먼저 나온 쪽에', '끌렸을 수도']},
    {title: 'Standard', head: '기준', tip: TIP_STD, lines: ['1~5점의 뜻을', '정하지 않아서', '심판 마음대로']},
  ];

  return (
    <Viz
      title="심판이 준 점수가 3.1에서 3.8로 올랐을 때"
      caption="위: 환불 문의 질문 200개에 두 버전의 prompt를 돌리고 심판에게 1~5점으로 채점시킨 흐름입니다. 아래: 점수 상승을 개선으로 읽기 전에 의심해 볼 세 가지입니다. 그림 속 답 길이는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 기존 prompt의 답 200개와 새 prompt의 답 200개를 심판 LLM에게 1~5점으로 채점시켜 평균 3.1과 3.8을 얻는 흐름이다. 아래쪽은 이 상승을 의심할 세 가지 이유로, 새 답이 길어서 점수를 더 받았을 가능성, 두 답을 나란히 보여 줄 때 먼저 나온 쪽에 끌렸을 가능성, 1~5점의 뜻을 정하지 않아 심판이 자기 기준으로 채점했을 가능성이다."
        >
          <defs>
            <ArrowDef id="jsdArrow" />
          </defs>

          {/* ---------- 위: 두 버전 -> 심판 -> 점수 ---------- */}
          <Panel x={VER_CX[0] - VER_W / 2} y={VER_Y} w={VER_W} h={VER_H} fill={tint(CA, 12)} stroke={CA} tip={tipProps(TIP_OLD)}>
            <Lab x={VER_CX[0]} y={VER_Y + 19} text="기존 prompt" bold />
            <Lab x={VER_CX[0]} y={VER_Y + 35} text="답 200개" small />
          </Panel>
          <Panel x={VER_CX[1] - VER_W / 2} y={VER_Y} w={VER_W} h={VER_H} fill={tint(CB, 14)} stroke={CB} tip={tipProps(TIP_NEW)}>
            <Lab x={VER_CX[1]} y={VER_Y + 19} text="새 prompt" bold />
            <Lab x={VER_CX[1]} y={VER_Y + 35} text="답 200개" small />
          </Panel>

          {VER_CX.map((x) => (
            <line key={`va-${x}`} x1={x} y1={verBottom + 1} x2={x} y2={JUDGE_Y - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#jsdArrow)" />
          ))}

          <Panel x={judgeX} y={JUDGE_Y} w={judgeW} h={JUDGE_H} fill="var(--ifm-color-emphasis-100)" stroke={MUTED} sw={2} tip={tipProps(TIP_JUDGE)}>
            <Lab x={W / 2} y={JUDGE_Y + 17} text="심판 LLM" bold />
            <Lab x={W / 2} y={JUDGE_Y + 32} text="“1~5점으로 채점해 줘”" small />
          </Panel>

          {VER_CX.map((x) => (
            <line key={`vs-${x}`} x1={x} y1={judgeBottom + 1} x2={x} y2={SC_Y - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#jsdArrow)" />
          ))}

          <Panel x={VER_CX[0] - SC_W / 2} y={SC_Y} w={SC_W} h={SC_H} fill={SURF} stroke={CA} tip={tipProps(TIP_S_OLD)}>
            <Lab x={VER_CX[0]} y={SC_Y + 24} text="평균 3.1" bold />
          </Panel>
          <Panel x={VER_CX[1] - SC_W / 2} y={SC_Y} w={SC_W} h={SC_H} fill={SURF} stroke={CB} sw={2.5} tip={tipProps(TIP_S_NEW)}>
            <Lab x={VER_CX[1]} y={SC_Y + 24} text="평균 3.8" bold />
          </Panel>
          <g {...tipProps(TIP_UP)}>
            <line x1={VER_CX[0] + SC_W / 2 + 8} y1={SC_Y + SC_H / 2} x2={VER_CX[1] - SC_W / 2 - 8} y2={SC_Y + SC_H / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#jsdArrow)" />
            <line x1={VER_CX[0] + SC_W / 2 + 8} y1={SC_Y + SC_H / 2} x2={VER_CX[1] - SC_W / 2 - 8} y2={SC_Y + SC_H / 2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <Lab x={W / 2} y={SC_Y + SC_H / 2 - 6} text="올랐다" small />
          </g>

          <line x1={16} y1={210} x2={W - 16} y2={210} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />
          <Lab x={W / 2} y={236} text="그런데 이 상승이 개선이 아닐 수 있는 이유" bold tip={tipProps(TIP_HEAD)} />

          {/* ---------- 아래: 의심 카드 셋 ---------- */}
          {cards.map((c, i) => {
            const x = CARD_X[i];
            const cx = x + CARD_W / 2;
            return (
              <Panel key={c.title} x={x} y={CARD_Y} w={CARD_W} h={CARD_H} fill={SURF} stroke={LINE} tip={tipProps(c.tip)}>
                <Lab x={cx} y={CARD_Y + 22} text={c.head} bold fill={CB} />
                <Lines x={cx} y={CARD_Y + 98} lines={c.lines} step={16} small />
              </Panel>
            );
          })}

          {/* 길이: 짧은 막대와 긴 막대 */}
          <g>
            <Lab x={CARD_X[0] + 10} y={CARD_Y + 52} text="기존" small anchor="start" />
            <Lab x={CARD_X[0] + 10} y={CARD_Y + 72} text="새" small anchor="start" />
            <g {...tipProps(TIP_LEN_OLD)}>
              <rect x={CARD_X[0] + 42} y={CARD_Y + 41} width={38} height={14} rx={3} fill={tint(CA, 35)} stroke={CA} />
            </g>
            <g {...tipProps(TIP_LEN_NEW)}>
              <rect x={CARD_X[0] + 42} y={CARD_Y + 61} width={84} height={14} rx={3} fill={tint(CB, 40)} stroke={CB} />
            </g>
          </g>

          {/* 순서: 먼저 나온 답에 굵은 테두리 */}
          <g>
            <Panel x={CARD_X[1] + 12} y={CARD_Y + 40} w={52} h={34} rx={6} fill={tint(CB, 14)} stroke={CB} sw={2.5} tip={tipProps(TIP_ORD_1)}>
              <Lab x={CARD_X[1] + 38} y={CARD_Y + 61} text="먼저" small />
            </Panel>
            <Panel x={CARD_X[1] + 72} y={CARD_Y + 40} w={52} h={34} rx={6} fill="none" stroke={MUTED} sw={1} dash="4 3" tip={tipProps(TIP_ORD_2)}>
              <Lab x={CARD_X[1] + 98} y={CARD_Y + 61} text="나중" small />
            </Panel>
          </g>

          {/* 기준: 뜻이 없는 점수 칸 */}
          <g>
            {[1, 2, 3, 4, 5].map((n, j) => {
              const px = CARD_X[2] + 15 + j * 22;
              return (
                <Panel key={`pill-${n}`} x={px} y={CARD_Y + 46} w={18} h={24} rx={5} fill="none" stroke={MUTED} sw={1} dash="3 2" tip={tipProps(TIP_STD_PILL)}>
                  <Lab x={px + 9} y={CARD_Y + 62} text={String(n)} small />
                </Panel>
              );
            })}
            <Lab x={CARD_X[2] + CARD_W / 2} y={CARD_Y + 40} text="각 점수 = ?" small fill={CB} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
