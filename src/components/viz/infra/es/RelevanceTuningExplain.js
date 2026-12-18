import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// explain 출력의 나무를 상자로 다시 그린 정적 그림.
// 숫자(설명용): 청크 A rule-0412#3, shard 0, 점수 16.62 = 연차 6.05 + 이월 10.57.
// 이월: boost 2.2 × idf 9.299 (n 30, N 333,412) × tf 0.5166 (freq 1, dl 150, avgdl 212.4, k1 1.2, b 0.75).
// 연차: 2.2 × 4.034 × 0.6813 (n 5,900, freq 2).
// 색: 단어 점수 파랑(--va), idf 주황(--vb), tf 보라(--vc), boost 회색.
// 좌표: viewBox 560 x 330.

const W = 560;
const H = 330;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, color, lines, tip, tipProps, bold}) {
  const cx = x + w / 2;
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={tint(color, 14)} stroke={color} strokeWidth={1.3} pointerEvents="all" />
      {lines.map((ln, i) => (
        <text
          key={ln}
          x={cx}
          y={y + 18 + i * 16}
          textAnchor="middle"
          className={i === 0 ? s.t : s.ts}
          style={i === 0 && bold ? {fontWeight: 700} : undefined}
        >
          {ln}
        </text>
      ))}
      <TipMark x={cx} y={y + 18} text={lines[0]} bold={bold} />
    </g>
  );
}

const edge = (x1, y1, x2, y2) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={LINE} strokeWidth={1.3} />;

export default function RelevanceTuningExplain() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="explain 나무: 청크 A의 점수 16.62가 나온 길"
      caption="맨 위가 청크의 최종 점수이고, 질문의 토큰마다 점수를 내서 더했습니다(sum of). 토큰 하나의 점수는 boost × idf × tf입니다. 오른쪽 가지 ‘이월’을 끝까지 펼쳤습니다. idf는 이 shard의 통계(n, N)에서, tf는 이 청크 안의 빈도와 길이에서 나옵니다. 숫자는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="나무 그림. 최종 점수 16.62는 연차 6.05와 이월 10.57의 합. 이월 10.57은 boost 2.2 곱하기 idf 9.299 곱하기 tf 0.517. idf는 n 30과 N 333,412에서, tf는 freq 1, dl 150, avgdl 212.4, k1 1.2, b 0.75에서 계산."
        >
          {/* 간선 */}
          {edge(280, 54, 130, 82)}
          {edge(280, 54, 415, 82)}
          {edge(130, 130, 130, 158)}
          {edge(415, 130, 300, 158)}
          {edge(415, 130, 405, 158)}
          {edge(415, 130, 505, 158)}
          {edge(405, 206, 405, 232)}
          {edge(505, 206, 505, 232)}

          <Box
            x={160}
            y={10}
            w={240}
            h={44}
            color={MUTED}
            bold
            lines={['청크 A 점수 16.62', 'sum of: 6.05 + 10.57']}
            tip="최종 점수입니다. match 질의가 토큰마다 만든 점수를 더했습니다(sum of). 청크 A(rule-0412#3)는 shard 0에 있습니다."
            tipProps={tipProps}
          />
          <Box
            x={40}
            y={84}
            w={180}
            h={46}
            color="var(--va)"
            bold
            lines={['연차 6.05', 'weight(body:연차)']}
            tip="토큰 ‘연차’의 점수입니다. 흔한 단어라 idf가 4.034로 작아서, 이 청크에 두 번 나오는데도 점수가 6.05에 그칩니다."
            tipProps={tipProps}
          />
          <Box
            x={325}
            y={84}
            w={180}
            h={46}
            color="var(--va)"
            bold
            lines={['이월 10.57', 'weight(body:이월)']}
            tip="토큰 ‘이월’의 점수입니다. 한 번 나왔지만 드문 단어라 이 청크 점수의 3분의 2를 차지합니다."
            tipProps={tipProps}
          />

          <Box
            x={30}
            y={160}
            w={200}
            h={46}
            color={MUTED}
            lines={['2.2 × 4.034 × 0.681', 'n = 5,900, freq = 2']}
            tip="‘연차’도 같은 식입니다. boost 2.2 × idf 4.034(이 shard에서 5,900개 청크에 나옴) × tf 0.6813(이 청크에 2번) ≈ 6.05."
            tipProps={tipProps}
          />

          <Box
            x={256}
            y={160}
            w={88}
            h={46}
            color={MUTED}
            lines={['boost 2.2', '= k1 + 1']}
            tip="질의에 가중치를 주지 않아도 2.2가 나옵니다. ES가 옛 BM25 식의 (k1 + 1)을 이 자리에 곱해 두기 때문입니다. 모든 토큰에 같이 곱해지므로 순위에는 영향이 없습니다."
            tipProps={tipProps}
          />
          <Box
            x={354}
            y={160}
            w={102}
            h={46}
            color="var(--vb)"
            lines={['idf 9.299', 'shard 통계']}
            tip="idf = log(1 + (N − n + 0.5) ÷ (n + 0.5)) = log(1 + 333,382.5 ÷ 30.5) ≈ 9.299. 드문 단어일수록 큽니다. 인덱스 전체가 아니라 이 shard의 숫자입니다."
            tipProps={tipProps}
          />
          <Box
            x={464}
            y={160}
            w={88}
            h={46}
            color="var(--vc)"
            lines={['tf 0.517', '빈도·길이']}
            tip="tf = freq ÷ (freq + k1 × (1 − b + b × dl ÷ avgdl)) = 1 ÷ (1 + 1.2 × (0.25 + 0.75 × 150 ÷ 212.4)) ≈ 0.5166. 많이 나올수록, 청크가 짧을수록 커지지만 1을 넘지 않습니다."
            tipProps={tipProps}
          />

          <Box
            x={348}
            y={234}
            w={114}
            h={62}
            color="var(--vb)"
            lines={['n = 30', 'N = 333,412', '이 shard 기준']}
            tip="n은 이 shard에서 ‘이월’이 든 청크 수, N은 body 필드가 있는 청크 수입니다. shard 2에는 ‘이월’이 든 청크가 12개뿐이라 같은 단어의 idf가 10.191로 더 큽니다."
            tipProps={tipProps}
          />
          <Box
            x={466}
            y={234}
            w={90}
            h={86}
            color="var(--vc)"
            lines={['freq = 1', 'dl = 150', 'avgdl = 212.4', 'k1 1.2, b 0.75']}
            tip="freq는 이 청크 안의 등장 횟수, dl은 청크 길이(토큰 수), avgdl은 shard 평균 길이입니다. dl은 Lucene이 1바이트로 줄여 저장해 실제 토큰 수와 조금 다를 수 있어 explain에 (approximate)로 표시됩니다."
            tipProps={tipProps}
          />

          <text x={130} y={244} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
            토큰마다 같은 식을 계산해
          </text>
          <text x={130} y={260} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
            맨 위에서 더합니다
          </text>
          <text x={130} y={290} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            2.2 × 9.299 × 0.517 ≈ 10.57
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
