import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 두 청크가 모델 A와 모델 B에서 전혀 다른 자리에 놓이는 것을 2차원 장난감 값으로 보여 주는 정적 그림.
// 왼쪽: 모델 A 공간(docs-v1에 저장된 벡터). 오른쪽: 모델 B 공간. 질문은 모델 B로 임베딩(보라).
// 왼쪽에 점선 보라 화살표로 같은 질문 벡터를 겹쳐, 섞인 인덱스에서는 법인카드가 1위가 되는 것을 보인다.
// 좌표: viewBox 460 x 342.

const W = 460;
const H = 342;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const R = 78;
const CY = 156;
const LCX = 118;
const RCX = 342;
const pt = (cx, x, y) => [cx + x * R, CY - y * R];

const LEAVE = 'var(--va)';
const CARD = 'var(--vb)';
const QC = 'var(--vc)';

function Arrow({cx, x, y, color, dash, width = 2.2, id}) {
  const [x2, y2] = pt(cx, x, y);
  return <line x1={cx} y1={CY} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeDasharray={dash} markerEnd={`url(#${id})`} />;
}

function Axes({cx}) {
  return (
    <g>
      <line x1={cx - R - 14} y1={CY} x2={cx + R + 14} y2={CY} stroke={LINE} strokeWidth={1} />
      <line x1={cx} y1={CY + R + 14} x2={cx} y2={CY - R - 14} stroke={LINE} strokeWidth={1} />
      <circle cx={cx} cy={CY} r={R} fill="none" stroke={LINE} strokeWidth={1} strokeDasharray="3 4" />
    </g>
  );
}

export default function MigrationMixedSpace() {
  const {tipProps, tipLayer} = useSvgTip();
  const markers = [
    ['mmsA', LEAVE],
    ['mmsB', CARD],
    ['mmsQ', QC],
  ];
  const [lx, ly] = pt(LCX, 1, 0);
  const [lcx, lcy] = pt(LCX, 0, 1);
  const [rlx, rly] = pt(RCX, 0, 1);
  const [rcx, rcy] = pt(RCX, -1, 0);
  const [qx, qy] = pt(RCX, 0.1, 0.99);
  const [gqx, gqy] = pt(LCX, 0.1, 0.99);

  return (
    <Viz
      title="같은 청크도 모델마다 다른 자리에 놓인다"
      caption="왼쪽은 옛 모델 A로 만들어 docs-v1에 저장된 벡터, 오른쪽은 새 모델 B의 벡터입니다. B로 임베딩한 질문(보라)은 B 공간에서는 연차 이월 청크 바로 옆이지만, 같은 벡터를 A 벡터와 비교하면(왼쪽 점선) 법인카드 청크와 겹칩니다. 2차원 장난감 값이고 실제 모델 공간은 이렇게 단순한 회전 관계가 아닙니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 모델 A 공간에서 연차 이월 청크는 오른쪽 (1, 0), 법인카드 청크는 위쪽 (0, 1)에 있다. 오른쪽 모델 B 공간에서는 연차 이월이 위쪽 (0, 1), 법인카드가 왼쪽 (-1, 0)에 있고, B로 임베딩한 질문 (0.1, 0.99)는 연차 이월 바로 옆이다. 같은 질문 벡터를 왼쪽 A 공간에 겹치면 법인카드 청크와 거의 같은 방향이라 섞인 인덱스에서는 법인카드가 1위가 된다."
        >
          <defs>
            {markers.map(([id, c]) => (
              <marker key={id} id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0 1 L10 5 L0 9 z" fill={c} />
              </marker>
            ))}
          </defs>

          {/* 패널 제목 */}
          <g {...tipProps('옛 모델 A로 임베딩해 docs-v1에 이미 저장된 청크 벡터입니다. 모델을 바꾸면서 indexer 설정만 고치면 청크 대부분이 이 벡터로 남습니다.')}>
            <rect x={LCX - 100} y={6} width={200} height={34} fill="transparent" pointerEvents="all" />
            <text x={LCX} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              모델 A 공간
            </text>
            <TipMark x={LCX} y={20} text="모델 A 공간" bold />
            <text x={LCX} y={36} textAnchor="middle" className={s.ts}>
              docs-v1에 저장된 벡터
            </text>
          </g>
          <g {...tipProps('새 모델 B의 공간입니다. 같은 두 청크가 A와 전혀 다른 방향에 놓입니다. 두 모델은 따로 학습되어 좌표계가 다르고, 차원 수가 같아도 첫 칸의 뜻이 서로 다릅니다.')}>
            <rect x={RCX - 100} y={6} width={200} height={34} fill="transparent" pointerEvents="all" />
            <text x={RCX} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              모델 B 공간
            </text>
            <TipMark x={RCX} y={20} text="모델 B 공간" bold />
            <text x={RCX} y={36} textAnchor="middle" className={s.ts}>
              새 모델로 임베딩한 벡터
            </text>
          </g>
          <line x1={W / 2} y1={50} x2={W / 2} y2={CY + R + 16} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* 왼쪽: A 공간 */}
          <Axes cx={LCX} />
          <g {...tipProps('모델 A의 "연차 이월 규정" 청크 벡터 (1, 0)입니다.')}>
            <Arrow cx={LCX} x={1} y={0} color={LEAVE} id="mmsA" />
            <circle cx={lx} cy={ly} r={9} fill="transparent" pointerEvents="all" />
            <text x={lx - 4} y={ly + 18} textAnchor="end" className={s.ts} style={{fill: LEAVE, fontWeight: 700}}>
              연차 이월 (1, 0)
            </text>
          </g>
          <g {...tipProps('모델 A의 "법인카드 분실 신고" 청크 벡터 (0, 1)입니다. B로 만든 질문 (0.1, 0.99)와 비교하면 코사인이 0.99로 1위가 됩니다. 질문과 아무 관계 없는 청크입니다.')}>
            <circle cx={lcx} cy={lcy} r={16} fill={tint('var(--vbad)', 16)} stroke="var(--vbad)" strokeWidth={1.5} />
            <Arrow cx={LCX} x={0} y={1} color={CARD} id="mmsB" />
            <text x={lcx - 20} y={lcy - 4} textAnchor="end" className={s.ts} style={{fill: CARD, fontWeight: 700}}>
              법인카드
            </text>
            <text x={lcx - 20} y={lcy + 10} textAnchor="end" className={s.ts} style={{fill: CARD}}>
              (0, 1)
            </text>
          </g>
          <g {...tipProps('B로 임베딩한 질문 벡터 (0.1, 0.99)를 A 공간의 벡터와 비교한 경우입니다. 계산은 그대로 돌지만 A 공간에서 이 방향은 법인카드 청크라 엉뚱한 결과가 나옵니다.')}>
            <Arrow cx={LCX} x={0.1} y={0.99} color={QC} dash="4 3" width={2} id="mmsQ" />
            <circle cx={gqx} cy={gqy} r={9} fill="transparent" pointerEvents="all" />
            <text x={gqx + 14} y={gqy + 26} className={s.ts} style={{fill: QC, fontWeight: 700}}>
              B로 만든 질문
            </text>
            <text x={gqx + 14} y={gqy + 40} className={s.ts} style={{fill: QC}}>
              (그대로 비교)
            </text>
          </g>

          {/* 오른쪽: B 공간 */}
          <Axes cx={RCX} />
          <g {...tipProps('모델 B의 "연차 이월 규정" 청크 벡터 (0, 1)입니다. 같은 청크인데 A에서는 (1, 0)이었습니다.')}>
            <Arrow cx={RCX} x={0} y={1} color={LEAVE} id="mmsA" />
            <circle cx={rlx} cy={rly} r={9} fill="transparent" pointerEvents="all" />
            <text x={rlx - 10} y={rly - 4} textAnchor="end" className={s.ts} style={{fill: LEAVE, fontWeight: 700}}>
              연차 이월 (0, 1)
            </text>
          </g>
          <g {...tipProps('모델 B의 "법인카드 분실 신고" 청크 벡터 (−1, 0)입니다. A에서는 (0, 1)이었습니다.')}>
            <Arrow cx={RCX} x={-1} y={0} color={CARD} id="mmsB" />
            <circle cx={rcx} cy={rcy} r={9} fill="transparent" pointerEvents="all" />
            <text x={rcx + 2} y={rcy + 18} className={s.ts} style={{fill: CARD, fontWeight: 700}}>
              법인카드 (−1, 0)
            </text>
          </g>
          <g {...tipProps('직원 질문 "안 쓴 연차 내년으로 넘어가?"를 모델 B로 임베딩한 벡터 (0.1, 0.99)입니다. B 공간의 연차 이월 청크와 코사인 0.99로 가깝습니다.')}>
            <Arrow cx={RCX} x={0.1} y={0.99} color={QC} id="mmsQ" />
            <circle cx={qx} cy={qy} r={9} fill="transparent" pointerEvents="all" />
            <text x={qx + 12} y={qy + 4} className={s.ts} style={{fill: QC, fontWeight: 700}}>
              질문
            </text>
            <text x={qx + 12} y={qy + 18} className={s.ts} style={{fill: QC}}>
              (0.1, 0.99)
            </text>
          </g>

          {/* 아래: 점수 비교 */}
          <g {...tipProps('정상: 질문과 청크가 모두 모델 B 벡터입니다. 연차 이월 청크가 0.99로 1위입니다.')}>
            <rect x={RCX - 104} y={CY + R + 26} width={208} height={52} rx={8} fill={tint('var(--vok)', 10)} stroke="var(--vok)" strokeWidth={1.2} pointerEvents="all" />
            <text x={RCX} y={CY + R + 44} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              B 질문 × B 청크 (정상)
            </text>
            <text x={RCX} y={CY + R + 64} textAnchor="middle" className={s.t}>
              연차 이월 0.99 · 법인카드 −0.10
            </text>
          </g>
          <g {...tipProps('섞인 경우: 질문은 B, 청크는 A 벡터입니다. 법인카드가 0.99로 1위가 되고 연차 이월은 0.10입니다. 오류 없이 점수까지 높게 나와 로그만 봐서는 알아채기 어렵습니다.')}>
            <rect x={LCX - 104} y={CY + R + 26} width={208} height={52} rx={8} fill={tint('var(--vbad)', 10)} stroke="var(--vbad)" strokeWidth={1.2} pointerEvents="all" />
            <text x={LCX} y={CY + R + 44} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              B 질문 × A 청크 (섞인 인덱스)
            </text>
            <text x={LCX} y={CY + R + 64} textAnchor="middle" className={s.t}>
              연차 이월 0.10 · <tspan style={{fill: 'var(--vbad)', fontWeight: 700}}>법인카드 0.99</tspan>
            </text>
          </g>
          <text x={W / 2} y={H - 8} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
            두 모델 모두 같은 차원이라 Elasticsearch는 오류 없이 받아들입니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
