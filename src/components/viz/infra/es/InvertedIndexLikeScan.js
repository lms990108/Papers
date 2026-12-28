import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 위: DB의 LIKE '%연차%'는 모든 행의 본문을 끝까지 훑는다.
// 아래: 역색인은 정렬된 단어 표에서 "연차" 줄 하나를 찾는다.
// 좌표: viewBox 600 x 466.

const W = 600;
const H = 466;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SCAN = [
  {y: 58, id: '1', body: '휴가 신청 방법', hit: false},
  {y: 86, id: '2', body: '연차 휴가 일수', hit: true},
  {y: 114, id: '3', body: '연차 신청 절차', hit: true},
  {y: 142, id: '4', body: '출장 신청 방법 출장 신청 서식', hit: false},
  {y: 190, id: '200,000', body: '200,000번 글의 본문', hit: false},
];

const WORDS = [
  ['방법', '1, 4'],
  ['서식', '4'],
  ['신청', '1, 3, 4'],
  ['연차', '2, 3'],
  ['일수', '2'],
  ['절차', '3'],
  ['출장', '4'],
  ['휴가', '1, 2'],
];

export default function InvertedIndexLikeScan() {
  return (
    <Viz
      title="'연차'가 든 글 찾기: 모두 읽기와 역색인"
      caption="위는 글을 하나씩 처음부터 끝까지 읽어 확인하고, 아래는 미리 만들어 둔 단어 표에서 한 줄을 찾습니다. 초록이 '연차'가 든 글입니다."
    >
      <div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽 DB의 LIKE 검색은 1번부터 200,000번까지 모든 행의 본문을 끝까지 읽고 2번과 3번 글을 찾는다. 아래쪽 역색인은 가나다순 단어 표에서 연차 줄 하나만 읽고 문서 목록 2, 3을 바로 얻는다."
        >
          <defs>
            <marker id="es-likescan-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--vb)" />
            </marker>
          </defs>

          <rect x={8} y={6} width={584} height={204} rx={8} fill="none" stroke={LINE} />
          <text x={20} y={28} className={s.t} style={{fontWeight: 700}}>DB: 본문 LIKE '%연차%'</text>
          <text x={578} y={28} textAnchor="end" className={s.t} style={{fontWeight: 700, fill: 'var(--vbad)'}}>글 20만 건을 모두 읽음</text>
          {SCAN.map((r) => (
            <g key={r.id}>
              <text x={80} y={r.y - 1} textAnchor="end" className={s.ts}>{r.id}</text>
              <rect x={92} y={r.y - 17} width={300} height={24} rx={4} fill={r.hit ? tint('var(--vok)', 18) : SURF} stroke={r.hit ? 'var(--vok)' : LINE} />
              <text x={102} y={r.y - 2} className={s.t} style={{fontSize: 12}}>{r.body}</text>
              {/* 본문 처음부터 끝까지 훑는 선 */}
              <line x1={100} y1={r.y + 3} x2={386} y2={r.y + 3} stroke="var(--vb)" strokeWidth={1.4} markerEnd="url(#es-likescan-arrow)" />
              <text x={406} y={r.y - 1} className={s.ts} style={r.hit ? {fill: 'var(--vok)', fontWeight: 700} : undefined}>
                {r.hit ? '끝까지 읽음, 맞음' : '끝까지 읽음, 아님'}
              </text>
            </g>
          ))}
          <text x={242} y={166} textAnchor="middle" className={s.t}>⋮</text>

          <rect x={8} y={222} width={584} height={238} rx={8} fill="none" stroke={LINE} />
          <text x={20} y={244} className={s.t} style={{fontWeight: 700}}>역색인: 단어 → 문서 목록</text>
          <text x={578} y={244} textAnchor="end" className={s.t} style={{fontWeight: 700, fill: 'var(--vok)'}}>단어 한 줄만 읽음</text>
          <text x={132} y={264} textAnchor="middle" className={s.ts}>단어 (가나다순)</text>
          <text x={282} y={264} textAnchor="middle" className={s.ts}>문서 목록</text>
          {WORDS.map(([w, list], i) => {
            const y = 270 + i * 23;
            const on = w === '연차';
            const style = {fontSize: 12, fill: on ? 'var(--ifm-font-color-base)' : MUTED, fontWeight: on ? 700 : 400};
            return (
              <g key={w}>
                <rect x={92} y={y} width={80} height={23} fill={on ? tint('var(--vok)', 20) : SURF} stroke={on ? 'var(--vok)' : LINE} />
                <rect x={172} y={y} width={220} height={23} fill={on ? tint('var(--vok)', 20) : SURF} stroke={on ? 'var(--vok)' : LINE} />
                <text x={132} y={y + 16} textAnchor="middle" className={s.t} style={style}>{w}</text>
                <text x={282} y={y + 16} textAnchor="middle" className={s.t} style={style}>[{list}]</text>
              </g>
            );
          })}
          <text x={406} y={355} className={s.t} style={{fontWeight: 700, fill: 'var(--vok)'}}>→ 문서 2, 3</text>
        </svg>
      </div>
    </Viz>
  );
}
