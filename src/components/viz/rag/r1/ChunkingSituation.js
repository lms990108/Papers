import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {BASE, SURF, LINE, MUTED, tint, TOPIC_COLOR, TOPIC_NAME, topicOf, Lbl} from './ragSvg';

// 문서를 통째로 임베딩할 때와 청크로 나눠 임베딩할 때를 비교하는 정적 그림.
// 같은 규정집(token 10,000개 = 청크 20개 x 500)과 같은 질문 '연차는 며칠인가요?'를 쓴다. 색과 번호는 RAG 소개 그림과 같다.
// 좌표: viewBox 460 x 326. 위 패널 y 0~150(막대 y 26~48), 구분선 y 158, 아래 패널 y 168~326(막대 y 194~216).

const W = 460;
const H = 326;
const BX = 20;
const NEED = 5; // 필요한 문장이 들어 있는 청크
const CHOSEN = [4, 5, 6];
const N = 20;

const topicRange = (t) => {
  const idx = Array.from({length: N}, (_, i) => i).filter((i) => topicOf(i) === t);
  return [idx[0], idx[idx.length - 1]];
};

export default function ChunkingSituation() {
  const {tipProps, tipLayer} = useSvgTip();
  const stripeW = 70 / 3;

  return (
    <Viz
      title="문서를 통째로 쓸 때와 청크로 나눌 때"
      caption="위: 규정집(token 10,000개)을 벡터 하나로 만들면 세 주제가 한 점에 섞입니다. 아래: 500 token씩 나눠 청크 20개를 따로 임베딩하면 질문과 가까운 청크만 골라 붙일 수 있습니다. 칸 하나가 청크 하나이고, 칸 안의 굵은 세로 막대가 질문의 답이 있는 문장입니다. 규정집 크기와 고른 청크는 설명을 위한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 token 10,000개짜리 규정집을 통째로 임베딩 하나로 만드는 모습이다. 연차, 병가, 출장 세 주제가 한 벡터에 섞여 연차 질문과의 유사도가 낮기 쉽고, 찾아도 10,000 token이 전부 prompt에 붙는다. 아래쪽은 500 token씩 청크 20개로 나눠 각각 임베딩하는 모습이다. 연차 질문과 가까운 청크 3개만 골라 1,500 token, 문서 전체의 15퍼센트만 prompt에 붙인다."
        >
          <defs>
            <marker id="chArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill="var(--vok)" />
            </marker>
          </defs>

          {/* ---------- 위: 통째로 ---------- */}
          <Lbl x={16} y={16} text="① 문서 통째로: 임베딩 1개, prompt에 10,000 token" bold anchor="start" tip={tipProps('규정집 한 권을 자르지 않고 벡터 하나로 만들고, 질문과 가까우면 문서 전체를 prompt에 붙이는 방식입니다.')} />
          <g {...tipProps('규정집 전체입니다. 칸 하나가 500 token이고 20칸이면 10,000 token입니다. 색은 연차, 병가, 출장 규정입니다.')}>
            {Array.from({length: N}, (_, i) => (
              <rect key={i} x={BX + i * 20} y={26} width={20} height={22} fill={tint(TOPIC_COLOR[topicOf(i)], 55)} stroke={SURF} strokeWidth={1} pointerEvents="all" />
            ))}
          </g>
          <g {...tipProps('질문의 답이 적힌 문장입니다. "연차는 15일입니다." 한 줄뿐이라 약 10 token인데, 문서 전체를 붙이면 이 앞뒤 10,000 token이 같이 들어갑니다.')}>
            <rect x={BX + NEED * 20 + 7} y={26} width={6} height={22} fill={BASE} pointerEvents="all" />
            <line x1={BX + NEED * 20 + 10} y1={48} x2={BX + NEED * 20 + 10} y2={73} stroke={BASE} strokeWidth={1.5} />
            <line x1={BX + NEED * 20 + 10} y1={48} x2={BX + NEED * 20 + 10} y2={73} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          </g>
          {[0, 1, 2].map((t) => {
            const [a, b] = topicRange(t);
            return (
              <Lbl
                key={t}
                x={BX + ((a + b + 1) / 2) * 20}
                y={64}
                text={`${TOPIC_NAME[t]} 규정`}
                size={11.5}
                tip={tipProps(`${TOPIC_NAME[t]} 규정이 이어지는 구간입니다. 청크 ${b - a + 1}개, 약 ${(b - a + 1) * 500} token입니다.`)}
              />
            );
          })}
          <Lbl x={BX + NEED * 20 + 10} y={86} text="필요한 문장은 두어 줄뿐 (약 10 token)" size={11.5} tip={tipProps('답에 쓸 문장은 "연차는 15일입니다." 같은 한두 줄입니다. 나머지 거의 전부는 이 질문과 상관없는 내용입니다.')} />

          <g {...tipProps('문서 전체를 임베딩 하나로 만든 벡터입니다. 연차, 병가, 출장 내용이 한 점에 섞여서, 연차 질문의 방향과는 조금씩 어긋납니다.')}>
            {[0, 1, 2].map((t) => (
              <rect key={t} x={BX + t * stripeW} y={102} width={stripeW} height={24} fill={tint(TOPIC_COLOR[t], 60)} stroke={SURF} pointerEvents="all" />
            ))}
            <rect x={BX} y={102} width={70} height={24} rx={4} fill="none" stroke={MUTED} strokeWidth={1.2} />
          </g>
          <Lbl x={BX + 35} y={142} text="벡터 1개" size={11.5} tip={tipProps('임베딩은 글의 뜻을 담은 숫자 묶음(벡터)입니다. 문서가 통째로 하나면 벡터도 하나입니다.')} />
          <Lbl x={108} y={112} text="세 주제가 한 점에 섞여서" size={11.5} anchor="start" tip={tipProps('벡터 하나가 연차, 병가, 출장을 모두 안고 있으면 어느 한 주제의 방향과도 딱 맞지 않습니다.')} />
          <Lbl x={108} y={128} text="연차 질문과의 유사도가 낮기 쉽습니다" size={11.5} anchor="start" tip={tipProps('유사도는 질문 벡터와 문서 벡터가 같은 방향을 얼마나 가리키는지입니다. 연차만 다룬 짧은 글보다 낮게 나오기 쉽습니다.')} />
          <Lbl x={108} y={144} text="찾아도 prompt에 10,000 token이 전부 붙습니다" size={11.5} anchor="start" tip={tipProps('질문과 함께 규정집 전체가 입력으로 들어갑니다. 비용과 지연이 늘고, 모델이 엉뚱한 부분에 끌려갈 수도 있습니다.')} />

          <line x1={16} y1={158} x2={W - 16} y2={158} stroke={LINE} strokeDasharray="4 4" />

          {/* ---------- 아래: 청크로 나눠서 ---------- */}
          <Lbl x={16} y={184} text="② 500 token씩 자르기: 청크 20개, 임베딩 20개" bold anchor="start" tip={tipProps('규정집을 500 token쯤의 조각 20개로 나누고, 조각마다 벡터를 따로 만듭니다.')} />
          {Array.from({length: N}, (_, i) => {
            const chosen = CHOSEN.includes(i);
            const t = topicOf(i);
            return (
              <g
                key={i}
                {...tipProps(
                  `청크 ${i + 1}: ${TOPIC_NAME[t]} 규정, 약 500 token입니다.${i === NEED ? ' 질문의 답이 적힌 문장이 이 청크에 들어 있습니다.' : ''}${chosen ? ' 질문과 가까워 prompt에 붙을 청크로 골라졌습니다.' : ''}`
                )}
              >
                <rect x={BX + i * 20} y={194} width={18} height={22} fill={tint(TOPIC_COLOR[t], chosen ? 70 : 38)} stroke={chosen ? 'var(--vok)' : 'none'} strokeWidth={2.5} pointerEvents="all" />
                {i === NEED ? <rect x={BX + i * 20 + 6} y={194} width={6} height={22} fill={BASE} /> : null}
                <circle cx={BX + i * 20 + 9} cy={230} r={4} fill={TOPIC_COLOR[t]} stroke={chosen ? 'var(--vok)' : 'none'} strokeWidth={2} />
              </g>
            );
          })}
          <Lbl x={440} y={252} text="점 하나가 청크 하나의 임베딩 (20개)" size={11.5} anchor="end" tip={tipProps('청크마다 벡터를 따로 만들어 두므로, 연차 청크의 벡터는 연차 쪽을 가리키고 출장 청크의 벡터는 출장 쪽을 가리킵니다.')} />

          {CHOSEN.map((i) => (
            <line key={i} x1={BX + i * 20 + 9} y1={237} x2={BX + i * 20 + 9} y2={262} stroke="var(--vok)" strokeWidth={1.5} />
          ))}
          <line x1={BX + CHOSEN[0] * 20 + 9} y1={262} x2={BX + CHOSEN[2] * 20 + 9} y2={262} stroke="var(--vok)" strokeWidth={1.5} />
          <line x1={BX + NEED * 20 + 9} y1={262} x2={BX + NEED * 20 + 9} y2={281} stroke="var(--vok)" strokeWidth={1.5} markerEnd="url(#chArrow)" />
          <Lbl x={BX + CHOSEN[2] * 20 + 26} y={270} text="질문과 가까운 3개" size={11.5} bold anchor="start" fill="var(--vok)" tip={tipProps('질문 벡터와 가까운 순서대로 3개를 골랐습니다. 연차 청크 둘과, 연차와 별도라고 적힌 병가 청크 하나입니다.')} />

          <g {...tipProps('고른 청크 3개와 질문이 prompt가 됩니다. 3 × 500 = 1,500 token으로, 문서 전체의 15%입니다.')}>
            <rect x={16} y={282} width={428} height={40} rx={7} fill={tint('var(--vok)', 9)} stroke="var(--vok)" strokeWidth={1.5} />
            <text x={28} y={299} className={s.t} style={{fontWeight: 700}}>prompt: 청크 3개 × 500 = 1,500 token</text>
            <text x={28} y={315} className={s.ts}>문서 전체의 15%이고, 필요한 문장이 들어 있습니다</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
