import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 같은 청크 하나가 pgvector, Qdrant, Milvus에 어떤 모양으로 들어가는지 나란히 보여 준다.
// 좌표: viewBox 600 x 430.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const VEC = '[0.12, -0.03, 0.88, …]';

function Cells({x, y, cols, rows, color}) {
  let cx = x;
  return cols.map(([name, w, isVec], i) => {
    const left = cx;
    cx += w;
    return (
      <g key={name}>
        <rect x={left} y={y} width={w} height={24} fill={tint(color, 18)} stroke={LINE} />
        <text x={left + w / 2} y={y + 16} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: isVec ? 'var(--vb)' : undefined}}>{name}</text>
        {rows.map((r, j) => (
          <g key={r[0]}>
            <rect x={left} y={y + 24 + j * 24} width={w} height={24} fill={isVec ? tint('var(--vb)', 12) : SURF} stroke={LINE} />
            <text x={left + w / 2} y={y + 40 + j * 24} textAnchor="middle" className={s.ts}>{r[i]}</text>
          </g>
        ))}
      </g>
    );
  });
}

const COLS = [['id', 50], ['doc_id', 70], ['dept', 60], ['body', 200], ['embedding', 160, true]];
const ROWS = [
  ['1', '10', 'HR', '연차는 3일 전에 신청한다', VEC],
  ['2', '20', 'IT', '메신저는 사내망에서만 된다', '[-0.40, 0.71, 0.05, …]'],
];
const JSON_LINES = [
  ['id: 1', false],
  [`vector: ${VEC}`, true],
  ['payload: {"doc_id": 10, "dept": "HR",', false],
  ['          "body": "연차는 3일 전에 신청한다"}', false],
];

export default function ChunkInThreeDbs() {
  const heads = [
    {y: 6, h: 122, name: 'pgvector: 테이블의 행', side: 'PostgreSQL 테이블 chunks', c: 'var(--va)'},
    {y: 140, h: 138, name: 'Qdrant: point', side: 'collection chunks', c: 'var(--vc)'},
    {y: 290, h: 124, name: 'Milvus: entity', side: 'collection chunks, 필드는 schema로 정의', c: 'var(--vok)'},
  ];
  return (
    <Viz
      title="같은 청크가 세 DB에 들어간 모습"
      caption="주황색이 벡터입니다. 벡터 옆에 필터와 표시에 쓸 값을 함께 두는 점은 같고, 담는 틀이 다릅니다. 벡터 값은 설명용입니다."
    >
      <div>
        <svg viewBox="0 0 600 430" className={s.svg} role="img" aria-label="연차 규정 청크 하나를 세 DB에 넣은 모습. pgvector는 PostgreSQL 테이블의 행이고 embedding 열에 벡터가 있다. Qdrant는 id, vector, JSON payload를 가진 point다. Milvus는 schema로 정한 필드를 가진 entity다.">
          {heads.map((b) => (
            <g key={b.name}>
              <rect x={8} y={b.y} width={584} height={b.h} rx={8} fill="none" stroke={LINE} />
              <text x={20} y={b.y + 22} className={s.t} style={{fontWeight: 700, fill: b.c}}>{b.name}</text>
              <text x={580} y={b.y + 22} textAnchor="end" className={s.ts}>{b.side}</text>
            </g>
          ))}
          <Cells x={30} y={42} cols={COLS} rows={ROWS} color="var(--va)" />
          <rect x={30} y={174} width={540} height={92} rx={6} fill={tint('var(--vc)', 8)} stroke={LINE} />
          {JSON_LINES.map(([t, vec], i) => (
            <text key={t} x={44} y={195 + i * 20} className={s.t} xmlSpace="preserve" style={{fontSize: 12, fontFamily: 'var(--ifm-font-family-monospace)', fill: vec ? 'var(--vb)' : undefined}}>{t}</text>
          ))}
          <Cells x={30} y={326} cols={[['id INT64', 62], ['doc_id INT64', 88], ['dept VARCHAR', 94], ['body VARCHAR', 126], ['embedding FLOAT_VECTOR', 170, true]]} rows={[['1', '10', 'HR', '연차는 3일 전에…', '[0.12, -0.03, …]'], ['2', '20', 'IT', '메신저는 사내망…', '[-0.40, 0.71, …]']]} color="var(--vok)" />
        </svg>
      </div>
    </Viz>
  );
}
