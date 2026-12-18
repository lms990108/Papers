import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// title^5로 바꾸기 전과 뒤의 정답 순위를 질문 네 개에 대해 잇는 기울기 그림(정적).
// 숫자: 전 7·1·2·3위, 뒤 1·4·6·2위. MRR 0.494 → 0.479.
// 색: 좋아진 질문 초록(--vok), 나빠진 질문 빨강(--vbad).
// 좌표: viewBox 460 x 320. 순위 1 = y 58, 한 칸 22px, 10위 = y 256.

const W = 460;
const H = 320;
const LX = 170;
const RX = 330;
const y = (rank) => 58 + (rank - 1) * 22;

const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';

const QS = [
  {
    name: '질문 1 연차 이월 한도',
    before: 7,
    after: 1,
    tip: '질문 1 "연차 이월 한도": 정답 규정 청크의 제목이 "연차휴가 운영 지침"이라 title^5의 덕을 크게 봤습니다. 7위에서 1위로 올랐습니다. 불만이 들어온 질문입니다.',
  },
  {
    name: '질문 2 출장비 정산 기한',
    before: 1,
    after: 4,
    tip: '질문 2 "출장비 정산 기한": 정답은 본문에 기한이 적힌 규정 청크인데, 제목이 "출장 안내"인 일반 공지 세 개가 제목 점수로 앞질러 4위로 밀렸습니다.',
  },
  {
    name: '질문 3 VPN 오류 E-4031',
    before: 2,
    after: 6,
    tip: '질문 3 "VPN 접속 오류 E-4031": 오류 코드는 본문에만 있습니다. 제목에 "VPN"이 들어간 공지들이 위로 올라와 2위에서 6위가 됐습니다.',
  },
  {
    name: '질문 4 육아휴직 신청서',
    before: 3,
    after: 2,
    tip: '질문 4 "육아휴직 신청서 양식": 제목에 질문 단어가 일부 있어 3위에서 2위로 조금 올랐습니다.',
  },
];

export default function RelevanceTuningBoostGuess() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="title^5로 바꾸기 전과 뒤의 정답 순위"
      caption="평가용 질문 네 개에서 정답 청크가 몇 위였는지를 바꾸기 전(왼쪽)과 title^5 뒤(오른쪽)로 이었습니다. 초록은 좋아진 질문, 빨강은 나빠진 질문입니다. 불만이 들어온 질문 1은 1위가 됐지만 질문 2와 3이 크게 밀려 평균(MRR)은 오히려 떨어졌습니다. 숫자는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="기울기 그림. 질문 1은 7위에서 1위, 질문 2는 1위에서 4위, 질문 3은 2위에서 6위, 질문 4는 3위에서 2위. MRR은 0.494에서 0.479로 내려감."
        >
          <text x={LX} y={24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            바꾸기 전
          </text>
          <text x={RX} y={24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            title^5 뒤
          </text>

          {/* 순위 눈금 */}
          {Array.from({length: 10}, (_, i) => i + 1).map((r) => (
            <g key={r}>
              <line x1={LX} y1={y(r)} x2={RX} y2={y(r)} stroke="var(--vgrid)" strokeWidth={1} strokeDasharray="2 4" />
              <text x={(LX + RX) / 2} y={y(r) + 4} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
                {r}위
              </text>
            </g>
          ))}
          <line x1={LX} y1={y(1) - 10} x2={LX} y2={y(10) + 10} stroke={LINE} strokeWidth={1.5} />
          <line x1={RX} y1={y(1) - 10} x2={RX} y2={y(10) + 10} stroke={LINE} strokeWidth={1.5} />

          {QS.map((q) => {
            const good = q.after < q.before;
            const c = good ? 'var(--vok)' : 'var(--vbad)';
            return (
              <g key={q.name} {...tipProps(q.tip)}>
                <line x1={LX} y1={y(q.before)} x2={RX} y2={y(q.after)} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
                <line x1={LX} y1={y(q.before)} x2={RX} y2={y(q.after)} stroke={c} strokeWidth={2.2} />
                <circle cx={LX} cy={y(q.before)} r={5} fill={c} />
                <circle cx={RX} cy={y(q.after)} r={5} fill={c} />
                <text x={LX - 10} y={y(q.before) + 4} textAnchor="end" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                  {q.name}
                </text>
                <TipMark x={LX - 10} y={y(q.before) + 4} text={q.name} size={11.5} anchor="end" />
                <text x={RX + 10} y={y(q.after) + 4} className={s.ts} style={{fill: c, fontWeight: 700}}>
                  {q.after}위 ({good ? '▲' : '▼'}{Math.abs(q.before - q.after)})
                </text>
              </g>
            );
          })}

          {/* MRR */}
          <g
            {...tipProps(
              'MRR은 질문마다 정답 순위의 역수를 내서 평균한 값입니다. 전: (1/7 + 1 + 1/2 + 1/3) ÷ 4 ≈ 0.494. 뒤: (1 + 1/4 + 1/6 + 1/2) ÷ 4 ≈ 0.479. 평균 차이는 작지만 질문 둘이 크게 나빠졌습니다.'
            )}
          >
            <rect x={60} y={276} width={340} height={32} rx={6} fill="none" stroke={LINE} pointerEvents="all" />
            <text x={230} y={297} textAnchor="middle" className={s.t}>
              MRR 0.494 → <tspan style={{fill: 'var(--vbad)', fontWeight: 700}}>0.479</tspan>
            </text>
            <TipMark x={230} y={297} text="MRR 0.494 → 0.479" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
