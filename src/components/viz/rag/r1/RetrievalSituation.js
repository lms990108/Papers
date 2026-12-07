import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, textWidth} from '../../SvgTip';
import {BASE, SURF, LINE, tint, Lbl} from './ragSvg';

// 키워드 일치로 청크를 고를 때와 임베딩으로 고를 때를 같은 질문, 같은 청크 세 개로 비교하는 정적 그림.
// 질문 '휴가 일수가 어떻게 되나요?'와 규정 문장은 한 단어도 겹치지 않는다. 오른쪽 점수는 설명용 값이다(실제 값은 모델마다 다르다).
// 좌표: viewBox 460 x 282. 질문 y 6~40, 열 제목 y 62~76, 행 3개(y 88, 피치 50, 높이 44), 요약 y 252~268.
// 열: 청크 x 8~198, 글자 비교 x 204~322, 임베딩 x 328~452.

const W = 460;
const H = 282;
const ROW0 = 88;
const PITCH = 50;
const ROW_H = 44;
const C0 = 8;
const C0_W = 190;
const C1 = 204;
const C1_W = 118;
const C2 = 328;
const C2_W = 124;
const BAR_X = C2 + 40;
const BAR_W = C2_W - 48;

const QUESTION = ['휴가', '일수가', '어떻게', '되나요?'];
const CHUNKS = [
  {id: 1, lines: ['연차는 15일입니다.'], score: 0.82, rank: 1},
  {id: 2, lines: ['병가는 연차와 별도입니다.'], score: 0.55, rank: 2},
  {id: 3, lines: ['출장비는 출장이 끝난 뒤', '정산합니다.'], score: 0.06, rank: 3},
];
const TIP_CHUNK = [
  '청크 1입니다. 규정집을 자른 조각이고, 이 청크의 임베딩은 질문이 오기 전에 미리 만들어 색인에 넣어 둡니다. 질문과 같은 단어는 하나도 없지만 뜻은 휴가 일수에 대한 답입니다.',
  '청크 2입니다. "연차"라는 말이 들어 있어 휴가와 어느 정도 이어지지만, 병가 이야기라 질문의 답은 아닙니다.',
  '청크 3입니다. 출장비 정산 규정이라 휴가 질문과는 상관이 없습니다.',
];
const TIP_SCORE = [
  '질문 벡터와 청크 1 벡터의 코사인 점수입니다(설명용 값). 두 벡터가 같은 방향에 가까워 가장 높고, 위에서 k개를 고르면 1위인 이 청크가 먼저 남습니다.',
  '질문과 청크 2의 코사인 점수입니다(설명용 값). 휴가와 연차, 병가는 뜻이 이어져 중간쯤 나오지만 청크 1보다는 낮습니다.',
  '질문과 청크 3의 코사인 점수입니다(설명용 값). 뜻이 거의 겹치지 않아 0에 가깝게 나옵니다.',
];

export default function RetrievalSituation() {
  const {tipProps, tipLayer} = useSvgTip();
  let cx = 52;
  const chips = QUESTION.map((w) => {
    const cw = textWidth(w, 13) + 16;
    const chip = {w, x: cx, cw};
    cx += cw + 8;
    return chip;
  });

  return (
    <Viz
      title="같은 질문을 글자 일치와 임베딩으로 비교할 때"
      caption="질문은 '휴가 일수가 어떻게 되나요?'이고 청크는 연차, 병가, 출장 규정 세 개입니다. ① 열은 질문의 단어가 청크에 글자 그대로 있는지 센 값이고, ② 열은 질문과 청크의 뜻이 가까운 정도입니다. 점수는 설명을 위한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="질문 휴가 일수가 어떻게 되나요를 청크 세 개와 두 방식으로 비교한다. 글자 일치로는 연차는 15일입니다, 병가는 연차와 별도입니다, 출장비는 출장이 끝난 뒤 정산합니다 모두 겹치는 단어가 0개라 고를 수 없다. 임베딩으로는 점수가 연차 청크 0.82, 병가 청크 0.55, 출장 청크 0.06이라 뜻이 가장 가까운 연차 청크가 1위로 올라온다."
        >
          {/* 질문 */}
          <rect x={C0} y={6} width={W - 2 * C0} height={36} rx={8} fill={tint(BASE, 4)} stroke={LINE} />
          <Lbl x={20} y={29} text="질문" bold anchor="start" tip={tipProps('사용자가 입력한 질문입니다. 사용자는 규정 문서가 "연차"라고 쓰는지 모르고 "휴가"라고 묻는 것이 보통입니다.')} />
          {chips.map((c) => (
            <g key={c.w} {...tipProps(`질문의 단어 "${c.w}"입니다. 글자 비교는 이 단어가 청크에 그대로 들어 있는지를 봅니다.`)}>
              <rect x={c.x} y={12} width={c.cw} height={24} rx={6} fill={SURF} stroke="var(--va)" strokeWidth={1.2} pointerEvents="all" />
              <text x={c.x + c.cw / 2} y={29} textAnchor="middle" className={s.t}>{c.w}</text>
            </g>
          ))}

          {/* 열 제목 */}
          <Lbl x={C0 + C0_W / 2} y={62} text="청크" bold size={11.5} tip={tipProps('규정집을 미리 잘라 둔 조각입니다. 임베딩도 문서가 바뀔 때만 다시 만들고, 질문이 올 때마다 계산하지 않습니다.')} />
          <Lbl x={C0 + C0_W / 2} y={76} text="(벡터는 미리 계산)" size={11.5} tip={tipProps('청크 벡터는 색인을 만들 때 한 번 계산해 저장합니다. 질문이 오면 질문 벡터 하나만 새로 만듭니다.')} />
          <Lbl x={C1 + C1_W / 2} y={62} text="① 글자 비교" bold size={11.5} tip={tipProps('질문의 단어가 청크에 글자 그대로 있는지로 고르는 키워드 방식입니다. 표현이 다르면 찾지 못합니다.')} />
          <Lbl x={C1 + C1_W / 2} y={76} text="(겹친 단어 수)" size={11.5} tip={tipProps('질문의 단어 4개 중 청크에 그대로 나오는 단어의 수입니다.')} />
          <Lbl x={C2 + C2_W / 2} y={62} text="② 임베딩 비교" bold size={11.5} tip={tipProps('질문과 청크를 같은 임베딩 모델로 벡터로 바꾸고, 두 벡터가 가까운 정도(코사인 유사도)를 비교하는 방식입니다.')} />
          <Lbl x={C2 + C2_W / 2} y={76} text="(코사인, 설명용 값)" size={11.5} tip={tipProps('코사인은 두 벡터의 방향이 같을수록 1에 가깝고 직각이면 0인 값입니다. 여기 숫자는 설명을 위해 정한 값입니다.')} />

          {CHUNKS.map((c, r) => {
            const y = ROW0 + r * PITCH;
            const top = c.rank === 1;
            return (
              <g key={c.id}>
                <g {...tipProps(TIP_CHUNK[r])}>
                  <rect x={C0} y={y} width={C0_W} height={ROW_H} rx={7} fill={SURF} stroke={LINE} strokeWidth={1.2} pointerEvents="all" />
                  <circle cx={C0 + 16} cy={y + ROW_H / 2} r={9} fill={tint('var(--vc)', 22)} stroke="var(--vc)" strokeWidth={1.2} />
                  <text x={C0 + 16} y={y + ROW_H / 2 + 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>{c.id}</text>
                  {c.lines.map((ln, i) => (
                    <text key={ln} x={C0 + 34} y={y + (c.lines.length === 1 ? ROW_H / 2 + 4 : 19 + i * 16)} className={s.ts} style={{fill: BASE}}>{ln}</text>
                  ))}
                </g>

                <g {...tipProps(`질문의 단어 4개 중 청크 ${c.id}에 그대로 나오는 단어는 없습니다. 글자만 비교하는 방식에서는 이 청크를 고를 근거가 없습니다.`)}>
                  <rect x={C1} y={y} width={C1_W} height={ROW_H} rx={7} fill={tint('var(--vbad)', 8)} stroke="var(--vbad)" strokeWidth={1.2} pointerEvents="all" />
                  <text x={C1 + C1_W / 2} y={y + 19} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--vbad)'}}>겹친 단어 0개</text>
                  <text x={C1 + C1_W / 2} y={y + 35} textAnchor="middle" className={s.ts}>고를 근거 없음</text>
                </g>

                <g {...tipProps(TIP_SCORE[r])}>
                  <rect x={C2} y={y} width={C2_W} height={ROW_H} rx={7} fill={top ? tint('var(--vok)', 12) : SURF} stroke={top ? 'var(--vok)' : LINE} strokeWidth={top ? 2 : 1.2} pointerEvents="all" />
                  <text x={C2 + 8} y={y + 19} className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>{c.score.toFixed(2)}</text>
                  <rect x={BAR_X} y={y + 9} width={BAR_W} height={10} rx={3} fill="var(--ifm-color-emphasis-100)" />
                  <rect x={BAR_X} y={y + 9} width={Math.max(2, c.score * BAR_W)} height={10} rx={3} fill={top ? 'var(--vok)' : 'var(--vb)'} />
                  <text x={C2 + 8} y={y + 35} className={s.ts} style={{fontWeight: top ? 700 : 400, fill: top ? 'var(--vok)' : undefined}}>{`${c.rank}위${top ? ' (가장 가까움)' : ''}`}</text>
                </g>
              </g>
            );
          })}

          <Lbl x={C1 + C1_W / 2} y={252} text="겹치는 단어가 없어" size={11.5} bold fill="var(--vbad)" tip={tipProps('휴가와 연차는 사람에게 같은 말이지만 글자는 다릅니다. 글자 비교로는 질문과 청크 1을 이을 수 없습니다.')} />
          <Lbl x={C1 + C1_W / 2} y={268} text="후보로 못 고릅니다" size={11.5} bold fill="var(--vbad)" tip={tipProps('세 청크 모두 겹친 단어가 0개라 점수로 줄을 세울 수도 없습니다.')} />
          <Lbl x={C2 + C2_W / 2} y={252} text="뜻이 가까운 청크 1이" size={11.5} bold fill="var(--vok)" tip={tipProps('임베딩은 뜻이 가까운 글을 가까운 벡터로 만들기 때문에 "휴가 일수"와 "연차는 15일"이 글자가 달라도 가깝게 나옵니다.')} />
          <Lbl x={C2 + C2_W / 2} y={268} text="가장 위로 올라옵니다" size={11.5} bold fill="var(--vok)" tip={tipProps('점수가 큰 순서로 줄을 세워 위에서 k개를 고릅니다. k가 1이어도 청크 1이 남습니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
