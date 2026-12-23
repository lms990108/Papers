import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark, textWidth} from '../../SvgTip';

// compact topic docs.latest의 한 partition이 정리 전·후·tombstone 만료 뒤 어떻게 보이는지 비교하는 정적 그림.
// 정리 전 offset 0~8: doc-1 v1, doc-2 v1, doc-3 v1, doc-1 v2, doc-2 null, doc-4 v1, doc-1 v3, doc-5 v1, doc-5 v2.
// 7, 8은 active segment라 정리하지 않는다.
// 정리 뒤: 0, 1, 3이 빠지고 나머지는 offset 그대로. delete.retention.ms 뒤: 4(tombstone)도 빠짐.
// 색: 문서별 --va(doc-1) --vc(doc-2) --vb(doc-3) --vok(doc-4) 회색(doc-5), tombstone --vbad.
// 좌표: viewBox 600 x 270. 칸 폭 56, 간격 4, x 46부터.

const W = 600;
const H = 270;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X0 = 46;
const CW = 56;
const GAP = 4;
const cx = (o) => X0 + o * (CW + GAP);
const CH = 46;

const KEY_COLOR = {'doc-1': 'var(--va)', 'doc-2': 'var(--vc)', 'doc-3': 'var(--vb)', 'doc-4': 'var(--vok)', 'doc-5': MUTED};

const LOG = [
  {o: 0, k: 'doc-1', v: 'v1'},
  {o: 1, k: 'doc-2', v: 'v1'},
  {o: 2, k: 'doc-3', v: 'v1'},
  {o: 3, k: 'doc-1', v: 'v2'},
  {o: 4, k: 'doc-2', v: null},
  {o: 5, k: 'doc-4', v: 'v1'},
  {o: 6, k: 'doc-1', v: 'v3'},
  {o: 7, k: 'doc-5', v: 'v1'},
  {o: 8, k: 'doc-5', v: 'v2'},
];

const AFTER = new Set([2, 4, 5, 6, 7, 8]);
const LATER = new Set([2, 5, 6, 7, 8]);

function tipFor(m, stage) {
  if (m.v === null) {
    if (stage === 0) return 'offset 4: doc-2의 tombstone(값이 null인 메시지)입니다. "doc-2는 지워졌다"는 뜻입니다.';
    return 'offset 4: tombstone은 정리 뒤에도 delete.retention.ms 동안 남아, 뒤따르는 컨슈머가 삭제를 볼 수 있게 합니다.';
  }
  if (m.k === 'doc-5') return `offset ${m.o}: doc-5 ${m.v}. 지금 쓰고 있는 active segment에 있어 같은 key가 두 번 있어도 정리하지 않습니다.`;
  if (stage === 0) {
    if (m.o === 0 || m.o === 3) return `offset ${m.o}: doc-1 ${m.v}. 뒤에 doc-1의 더 새 값(offset 6)이 있어 정리 대상입니다.`;
    if (m.o === 1) return 'offset 1: doc-2 v1. 뒤에 doc-2의 tombstone(offset 4)이 있어 정리 대상입니다.';
  }
  return `offset ${m.o}: ${m.k} ${m.v}. 이 key의 마지막 값이라 남습니다. offset 번호는 정리 전과 같습니다.`;
}

function Row({y, title, sub, keep, stage, tipProps}) {
  return (
    <g>
      <text x={8} y={y - 8} className={s.t} style={{fontWeight: 700}}>
        {title}
      </text>
      {sub ? (
        <text x={8 + textWidth(title, 13, true) + 8} y={y - 8} className={s.ts}>
          {sub}
        </text>
      ) : null}
      {LOG.map((m) => {
        const x = cx(m.o);
        if (!keep.has(m.o)) {
          return (
            <g key={m.o}>
              <rect x={x} y={y} width={CW} height={CH} rx={5} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeDasharray="3 3" />
              <text x={x + 5} y={y + 12} className={s.ts} style={{opacity: 0.6, fontSize: 9.5}}>
                {m.o}
              </text>
              <text x={x + CW / 2} y={y + 30} textAnchor="middle" className={s.ts} style={{opacity: 0.7, fontSize: 10.5}}>
                정리됨
              </text>
            </g>
          );
        }
        const tomb = m.v === null;
        const color = tomb ? 'var(--vbad)' : KEY_COLOR[m.k];
        return (
          <g key={m.o} {...tipProps(tipFor(m, stage))}>
            <rect x={x} y={y} width={CW} height={CH} rx={5} fill={tint(color, tomb ? 14 : 22)} stroke={color} strokeWidth={1.1} strokeDasharray={tomb ? '5 2' : undefined} />
            <text x={x + 5} y={y + 12} className={s.ts} style={{fontSize: 9.5}}>
              {m.o}
            </text>
            <text x={x + CW / 2} y={y + 26} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600, fontSize: 11}}>
              {m.k}
            </text>
            <TipMark x={x + CW / 2} y={y + 26} text={m.k} size={11} bold />
            <text x={x + CW / 2} y={y + 40} textAnchor="middle" className={s.ts} style={tomb ? {fill: 'var(--vbad)', fontWeight: 600, fontSize: 10.5} : {fontSize: 10.5}}>
              {tomb ? 'null' : m.v}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export default function TopicDesignCompaction() {
  const {tipProps, tipLayer} = useSvgTip();
  const R = [34, 118, 202];
  const actX = cx(7) - 3;
  const actW = cx(8) + CW - cx(7) + 6;

  return (
    <Viz
      title="compact topic이 정리되는 모습"
      caption="docs.latest 한 partition의 offset 0~8입니다. 위: 정리 전 로그. 가운데: 정리 뒤 key마다 마지막 메시지만 남고 offset 번호는 바뀌지 않습니다. offset 7, 8은 지금 쓰고 있는 세그먼트(active segment)라 정리하지 않습니다. 아래: delete.retention.ms가 지나면 tombstone(값이 null인 삭제 표시)도 사라집니다. 칸에 마우스를 올리면 설명이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 줄. 정리 전에는 offset 0부터 8까지 doc-1 v1, doc-2 v1, doc-3 v1, doc-1 v2, doc-2 null, doc-4 v1, doc-1 v3, doc-5 v1, doc-5 v2가 있다. 정리 뒤에는 0, 1, 3이 비고 2, 4, 5, 6, 7, 8이 남는다. delete.retention.ms가 지난 뒤에는 4번 tombstone까지 비어 2, 5, 6, 7, 8이 남는다. 7과 8은 active segment로 표시되어 있다."
        >
          {/* active segment 표시 */}
          <g {...tipProps('active segment: 지금 쓰고 있는 세그먼트 파일입니다. 정리(compaction)도, 보관 기간 삭제도 이 파일은 건드리지 않습니다. segment.ms나 segment.bytes에 도달해 다음 파일로 넘어가야 정리 대상이 됩니다.')}>
            <rect x={actX} y={R[0] - 4} width={actW} height={R[2] + CH + 4 - (R[0] - 4)} rx={6} fill={tint(MUTED, 6)} stroke={MUTED} strokeDasharray="2 3" pointerEvents="all" />
            <text x={actX + actW / 2} y={R[0] - 10} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
              active segment
            </text>
            <TipMark x={actX + actW / 2} y={R[0] - 10} text="active segment" size={11.5} bold />
          </g>
          <Row y={R[0]} title="정리 전" stage={0} keep={new Set(LOG.map((m) => m.o))} tipProps={tipProps} />
          <Row y={R[1]} title="정리 뒤" sub="key마다 마지막 값만" stage={1} keep={AFTER} tipProps={tipProps} />
          <Row y={R[2]} title="delete.retention.ms 뒤" sub="tombstone도 정리" stage={2} keep={LATER} tipProps={tipProps} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
