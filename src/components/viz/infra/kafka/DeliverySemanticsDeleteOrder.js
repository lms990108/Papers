import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// D가 I보다 먼저 처리되는 경우 두 방식의 결과를 비교하는 정적 그림.
// 사건: 10:00 I v8 실패 → DLQ, 10:02 D v9 처리, 10:12 DLQ 재처리로 I v8.
// 위 줄(흔적 없이 삭제): 마지막에 v8 청크가 생겨 지운 문서가 검색됨(--vbad).
// 아래 줄(docs-state에 마지막 버전과 삭제 표시를 남김): 8 ≤ 9라 버림(--vok).
// 좌표: viewBox 600 x 280. 열 중심 x 200, 355, 510(칸 폭 146).

const W = 600;
const H = 280;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-400)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLS = [200, 355, 510];
const CW = 146;

const EVENTS = [
  {t: '10:00  I v8', sub: '임베딩 실패 → DLQ', color: 'var(--vb)', tip: '10:00 I version 8: 등록 이벤트가 들어왔지만 임베딩 서버 오류로 처리하지 못해 docs.ingest.dlq로 보냈습니다. ES에는 아무것도 쓰지 않았습니다.'},
  {t: '10:02  D v9', sub: '정상 처리', color: 'var(--va)', tip: '10:02 D version 9: 원본에서 문서가 지워졌습니다. 같은 partition 순서대로 정상 처리됩니다.'},
  {t: '10:12  I v8', sub: 'DLQ 재처리', color: 'var(--vb)', tip: '10:12 I version 8: 임베딩 서버가 살아나 DLQ를 재처리합니다. 이 이벤트는 D보다 먼저 만들어졌지만 D보다 늦게 처리됩니다.'},
];

const LANES = [
  {
    y: 104,
    title: '흔적 없이 삭제',
    sub: '청크만 지우고 끝',
    cells: [
      {l1: 'ES: doc-123 없음', l2: '', tone: MUTED, tip: '처리 실패라 ES에는 doc-123 청크가 없습니다.'},
      {l1: '지울 청크 없음', l2: '아무 기록도 안 남음', tone: MUTED, tip: '삭제할 청크가 없으니 아무것도 하지 않습니다. "이 문서는 version 9에서 지워졌다"는 사실도 어디에도 남지 않습니다.'},
      {l1: 'v8 청크 6개 생성', l2: '지운 문서가 검색됨', tone: 'var(--vbad)', strong: true, tip: 'ES에 비교할 버전이 없으니 version 8 청크가 새로 만들어집니다. 원본에서 지운 문서가 검색 결과에 나옵니다. version_type external을 써도 비교할 문서가 없으면 막지 못합니다.'},
    ],
  },
  {
    y: 196,
    title: '마지막 버전을 남김',
    sub: 'docs-state 기록',
    cells: [
      {l1: 'docs-state: 없음', l2: '', tone: MUTED, tip: '처리 실패라 docs-state에도 doc-123 기록이 없습니다.'},
      {l1: 'docs-state: v9', l2: 'deleted: true', tone: 'var(--va)', tip: 'D를 처리하면서 청크는 지우고 docs-state의 doc-123은 version 9, deleted true로 남깁니다. 이 기록은 지우지 않습니다.'},
      {l1: '8 ≤ 9 → 버림', l2: '검색되지 않음', tone: 'var(--vok)', strong: true, tip: 'I version 8은 docs-state의 9보다 크지 않으니 처리하지 않고 넘어갑니다. 몇 분 뒤든 며칠 뒤든 결과가 같습니다.'},
    ],
  },
];

export default function DeliverySemanticsDeleteOrder() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="삭제 뒤에 옛 등록이 처리될 때"
      caption="같은 doc-123의 세 이벤트가 위 순서로 처리됩니다. 위 줄처럼 D를 받고 청크만 지우면 늦게 온 I version 8이 문서를 다시 만듭니다. 아래 줄처럼 문서마다 마지막 버전과 삭제 여부를 지우지 않고 남겨 두면 8이 9보다 작아 버려집니다. 칸에 마우스를 올리면 설명이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위에 세 사건이 시간순으로 있다. 10시 I 버전 8 실패 후 DLQ, 10시 2분 D 버전 9 처리, 10시 12분 DLQ 재처리로 I 버전 8. 첫째 줄 흔적 없이 삭제 방식에서는 마지막에 버전 8 청크 6개가 생겨 지운 문서가 검색된다. 둘째 줄 마지막 버전을 남기는 방식에서는 docs-state에 버전 9 삭제 표시가 있어 버전 8을 버린다."
        >
          {/* 사건 */}
          {EVENTS.map((e, i) => (
            <g key={e.t} {...tipProps(e.tip)}>
              <rect x={COLS[i] - CW / 2} y={14} width={CW} height={44} rx={8} fill={tint(e.color, 14)} stroke={e.color} strokeWidth={1.2} />
              <text x={COLS[i]} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {e.t}
              </text>
              <TipMark x={COLS[i]} y={32} text={e.t} bold />
              <text x={COLS[i]} y={50} textAnchor="middle" className={s.ts}>
                {e.sub}
              </text>
            </g>
          ))}
          {/* 시간 화살표 */}
          <line x1={COLS[0] - CW / 2} y1={74} x2={COLS[2] + CW / 2 - 6} y2={74} stroke={LINE} strokeWidth={1.2} pointerEvents="none" />
          <path d={`M ${COLS[2] + CW / 2 - 7} 70 L ${COLS[2] + CW / 2} 74 L ${COLS[2] + CW / 2 - 7} 78 Z`} fill={LINE} />
          <text x={COLS[2] + CW / 2} y={90} textAnchor="end" className={s.ts}>
            처리 순서
          </text>

          {/* 두 방식 */}
          {LANES.map((lane) => (
            <g key={lane.title}>
              <text x={8} y={lane.y + 24} className={s.t} style={{fontWeight: 700}}>
                {lane.title}
              </text>
              <text x={8} y={lane.y + 42} className={s.ts}>
                {lane.sub}
              </text>
              {lane.cells.map((c, i) => (
                <g key={c.l1} {...tipProps(c.tip)}>
                  <rect
                    x={COLS[i] - CW / 2}
                    y={lane.y}
                    width={CW}
                    height={56}
                    rx={8}
                    fill={tint(c.tone, c.strong ? 22 : 8)}
                    stroke={c.tone}
                    strokeWidth={c.strong ? 1.6 : 1}
                  />
                  <text x={COLS[i]} y={lane.y + (c.l2 ? 24 : 33)} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600, fontSize: 12}}>
                    {c.l1}
                  </text>
                  <TipMark x={COLS[i]} y={lane.y + (c.l2 ? 24 : 33)} text={c.l1} size={12} bold />
                  {c.l2 ? (
                    <text x={COLS[i]} y={lane.y + 42} textAnchor="middle" className={s.ts} style={c.strong ? {fill: c.tone, fontWeight: 600} : undefined}>
                      {c.l2}
                    </text>
                  ) : null}
                </g>
              ))}
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
