import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// token이 같고 자리만 다른 두 문장에서, 위치 정보가 없으면 어텐션이 '개'에게 같은 비율과 같은 새 벡터를 준다는 점을 보여 주는 정적 그림.
// 예: query, key, value가 모두 입력과 같고 개 [1, 0], 사람 [0, 1], 물었다 [1, 1]. 조사는 떼고 단어로 줄였다.
// '개' 기준 읽는 비율은 점수를 √2로 나눈 뒤 소프트맥스한 값: 개 0.40, 사람 0.20, 물었다 0.40. 새 벡터는 0.40×[1,0] + 0.20×[0,1] + 0.40×[1,1] = [0.80, 0.60].
// 색: 개 파랑(--va), 사람 주황(--vb), 물었다 보라(--vc), 새 벡터 초록(--vok).
// 좌표: viewBox 460 x 288. 문장 열은 x 0~220과 240~460. 제목 y16, token y28~56, 자리 y72, 라벨 y96, 비율 y104~130, 선 y132~190, 결과 y190~236, 비교 띠 y250~276.

const W = 460;
const H = 288;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const CO = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TOK = {
  개: {color: 'var(--va)', vec: '[1, 0]', ratio: '0.40'},
  사람: {color: 'var(--vb)', vec: '[0, 1]', ratio: '0.20'},
  물었다: {color: 'var(--vc)', vec: '[1, 1]', ratio: '0.40'},
};
const COLS = [
  {x0: 0, title: '문장 A: 개가 사람을 물었다', order: ['개', '사람', '물었다']},
  {x0: 240, title: '문장 B: 사람이 개를 물었다', order: ['사람', '개', '물었다']},
];

const TOK_Y = 28;
const TOK_H = 28;
const TOK_W = 62;
const CX = (i) => 40 + 70 * i;
const POS_Y = 72;
const LAB_Y = 96;
const RAT_Y = 104;
const RAT_H = 26;
const RES_Y = 190;
const RES_W = 150;
const RES_H = 46;
const RES_CX = 110;

function Box({cx, y, w, h, fill, stroke, sw = 1.5, label, size = 13, bold = false, tip}) {
  return (
    <g {...tip}>
      <rect x={cx - w / 2} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      <text x={cx} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontSize: size, fontWeight: bold ? 700 : 500}}>{label}</text>
      <TipMark x={cx} y={y + h / 2 + 4.5} text={label} size={size} bold={bold} />
    </g>
  );
}

export default function PositionBlind() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="자리 정보가 없으면 어텐션은 두 문장을 구분하지 못한다"
      caption="두 문장은 token이 같고 개와 사람의 자리만 바뀌었습니다(조사는 떼고 단어로 줄였습니다). query, key, value가 모두 입력과 같고 개는 [1, 0], 사람은 [0, 1], 물었다는 [1, 1]이라고 두었습니다. 비율은 '개'가 읽는 비율이고, 어텐션은 query와 key의 내용만 곱하므로 자리가 바뀌어도 token마다 같은 비율과 같은 새 벡터가 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="문장 A는 개, 사람, 물었다 순서이고 문장 B는 사람, 개, 물었다 순서다. 두 문장 모두 개가 읽는 비율은 개 0.40, 사람 0.20, 물었다 0.40이고, 개의 새 벡터는 0.80, 0.60으로 같다. 어텐션은 자리를 보지 않아서 누가 누구를 물었는지 구분하지 못한다."
        >
          <line x1={230} y1={6} x2={230} y2={RES_Y - 8} stroke={LINE} strokeDasharray="3 3" />
          {COLS.map((col, ci) => (
            <g key={col.title} transform={`translate(${col.x0} 0)`}>
              <g {...tipProps(ci === 0 ? '개가 사람을 문 문장입니다.' : '사람이 개를 문 문장입니다. 뜻은 반대인데 token은 A와 같습니다.')}>
                <rect x={5} y={2} width={210} height={20} fill="transparent" pointerEvents="all" />
                <text x={110} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{col.title}</text>
                <TipMark x={110} y={16} text={col.title} bold />
              </g>

              {col.order.map((t, i) => (
                <g key={`tok-${t}`}>
                  <Box
                    cx={CX(i)}
                    y={TOK_Y}
                    w={TOK_W}
                    h={TOK_H}
                    label={t}
                    fill={tint(TOK[t].color, 20)}
                    stroke={TOK[t].color}
                    bold={t === '개'}
                    tip={tipProps(`token '${t}'입니다. 이 예에서 벡터는 ${TOK[t].vec}이고 query, key, value가 모두 같습니다.`)}
                  />
                  <g {...tipProps(`문장에서 ${i + 1}번째 자리입니다. 어텐션 계산에는 이 번호가 들어가지 않습니다.`)}>
                    <rect x={CX(i) - 26} y={POS_Y - 12} width={52} height={16} fill="transparent" pointerEvents="all" />
                    <text x={CX(i)} y={POS_Y} textAnchor="middle" className={s.ts}>{i + 1}번 자리</text>
                    <TipMark x={CX(i)} y={POS_Y} text={`${i + 1}번 자리`} size={11.5} dy={2.5} />
                  </g>
                </g>
              ))}

              <g {...tipProps("'개'를 query로 두고 세 token의 key와 견줘 얻은 비율입니다. 점수를 소프트맥스에 통과시켜 합이 1이 됩니다.")}>
                <rect x={30} y={LAB_Y - 12} width={160} height={16} fill="transparent" pointerEvents="all" />
                <text x={110} y={LAB_Y} textAnchor="middle" className={s.ts}>'개'가 읽는 비율</text>
                <TipMark x={110} y={LAB_Y} text="'개'가 읽는 비율" size={11.5} dy={2.5} />
              </g>

              {col.order.map((t, i) => (
                <Box
                  key={`rat-${t}`}
                  cx={CX(i)}
                  y={RAT_Y}
                  w={TOK_W}
                  h={RAT_H}
                  label={TOK[t].ratio}
                  fill={tint(TOK[t].color, 12)}
                  stroke={TOK[t].color}
                  bold={t === '개'}
                  tip={tipProps(
                    t === '개'
                      ? "'개'가 자기 자신을 읽는 비율 0.40입니다. query와 key의 내용으로만 정해지고 자리는 들어가지 않습니다."
                      : `'개'가 '${t}'${t === '사람' ? '을' : '를'} 읽는 비율 ${TOK[t].ratio}입니다. 내용으로만 정해지므로 자리가 바뀌어도 같습니다.`
                  )}
                />
              ))}

              {col.order.map((t, i) => {
                const x1 = CX(i);
                const x2 = RES_CX + (i - 1) * 40;
                return <line key={`ln-${t}`} x1={x1} y1={RAT_Y + RAT_H + 2} x2={x2} y2={RES_Y - 1} stroke={TOK[t].color} strokeWidth={1 + Number(TOK[t].ratio) * 6} strokeLinecap="round" opacity={0.7} pointerEvents="none" />;
              })}

              <g {...tipProps("세 벡터를 비율대로 섞은 '개'의 새 벡터입니다. 0.40 × [1, 0] + 0.20 × [0, 1] + 0.40 × [1, 1] = [0.80, 0.60]. 문장 A와 B에서 같습니다.")}>
                <rect x={RES_CX - RES_W / 2} y={RES_Y} width={RES_W} height={RES_H} rx={8} fill={tint(CO, 18)} stroke={CO} strokeWidth={2.5} pointerEvents="all" />
                <text x={RES_CX} y={RES_Y + 17} textAnchor="middle" className={s.ts}>섞은 뒤 '개'</text>
                <TipMark x={RES_CX} y={RES_Y + 17} text="섞은 뒤 '개'" size={11.5} dy={2.5} />
                <text x={RES_CX} y={RES_Y + 36} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>[0.80, 0.60]</text>
              </g>
            </g>
          ))}

          <g {...tipProps("두 문장에서 '개'의 새 벡터가 [0.80, 0.60]으로 같습니다. 사람과 물었다도 마찬가지여서, 어텐션만으로는 누가 누구를 물었는지 구분할 수 없습니다.")}>
            <text x={W / 2} y={RES_Y + RES_H / 2 + 12} textAnchor="middle" style={{fill: CO, fontSize: 30, fontWeight: 700}}>=</text>
            <rect x={W / 2 - 14} y={RES_Y + RES_H / 2 - 16} width={28} height={36} fill="transparent" pointerEvents="all" />
          </g>

          <g {...tipProps('자리를 알려 주는 정보가 없으면 token이 같은 두 문장은 어텐션에게 같은 입력입니다. 놓이는 줄만 바뀝니다.')}>
            <rect x={30} y={H - 40} width={W - 60} height={28} rx={8} fill={tint(MUTED, 8)} stroke={MUTED} pointerEvents="all" />
            <text x={W / 2} y={H - 22} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: BASE}}>token마다 같은 결과: 자리는 어텐션이 모른다</text>
            <TipMark x={W / 2} y={H - 22} text="token마다 같은 결과: 자리는 어텐션이 모른다" bold />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
