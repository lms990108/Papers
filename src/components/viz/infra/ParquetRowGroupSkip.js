import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';

// Parquet 파일 하나에서 3월 1일의 status를 찾을 때 footer와 row group 5의 두 열만 읽는 것을 보여 주는 정적 그림.
// 색: 읽는 칸 파랑(--va) 굵은 테두리, 건너뛰는 칸 점선 회색.
// 좌표: viewBox 460 x 270. 순서 번호 x 16. 파일 상자 x 32~320. row group y 8, 78, 148(높이 64), footer y 218~262.
//   오른쪽 설명 x 330~456.

const W = 460;
const H = 270;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const READ = 'var(--va)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLS = [
  {name: 'doc_id', x: 40, w: 56},
  {name: 'received_at', x: 100, w: 84},
  {name: 'status', x: 188, w: 60},
  {name: 'title', x: 252, w: 60},
];

const GROUPS = [
  {n: 4, y: 8, range: '2월 10일 ~ 2월 20일', read: false},
  {n: 5, y: 78, range: '2월 20일 ~ 3월 2일', read: true},
  {n: 6, y: 148, range: '3월 2일 ~ 3월 12일', read: false},
];

function Step({y, n}) {
  return (
    <g>
      <circle cx={16} cy={y} r={10} fill={READ} />
      <text x={16} y={y + 4.5} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700, fill: SURF}}>
        {n}
      </text>
    </g>
  );
}

export default function ParquetRowGroupSkip() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="3월 1일의 status를 찾을 때 읽는 곳"
      caption="전체 10개 row group 중 3개만 그렸습니다. row group 번호는 0부터 셉니다. 날짜 범위는 각 row group에 든 received_at의 최솟값과 최댓값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="Parquet 파일에서 먼저 맨 아래 footer를 읽는다. row group 4(2월 10일부터 2월 20일)와 row group 6(3월 2일부터 3월 12일)은 범위에 3월 1일이 없어 건너뛴다. row group 5(2월 20일부터 3월 2일)에서는 received_at과 status 두 열만 읽는다."
        >
          {GROUPS.map((g) => (
            <g
              key={g.n}
              {...tipProps(
                g.read
                  ? '범위에 3월 1일이 들어 있습니다. received_at으로 날짜가 맞는 행을 고르고 그 행의 status를 읽으면 되므로 두 열만 필요합니다.'
                  : 'footer에 적힌 received_at의 최솟값과 최댓값만 봐도 3월 1일 데이터가 없다는 것을 알 수 있어 통째로 건너뜁니다.'
              )}
            >
              <rect x={32} y={g.y} width={288} height={64} rx={8} fill={g.read ? tint(READ, 6) : 'none'} stroke={g.read ? READ : MUTED} strokeWidth={g.read ? 1.8 : 1} pointerEvents="all" />
              <text x={40} y={g.y + 19} className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                <tspan style={{fontWeight: 700}}>row group {g.n}</tspan> · received_at {g.range}
              </text>
              {COLS.map((c) => {
                const on = g.read && (c.name === 'received_at' || c.name === 'status');
                return (
                  <g key={c.name}>
                    <rect x={c.x} y={g.y + 28} width={c.w} height={28} rx={4} fill={on ? tint(READ, 26) : 'none'} stroke={on ? READ : MUTED} strokeWidth={on ? 1.8 : 1} strokeDasharray={on ? undefined : '4 3'} />
                    <text x={c.x + c.w / 2} y={g.y + 46} textAnchor="middle" className={s.ts} style={{fontSize: 11, fontWeight: on ? 700 : 400, fill: on ? 'var(--ifm-font-color-base)' : MUTED}}>
                      {c.name}
                    </text>
                  </g>
                );
              })}
              {g.read ? (
                <>
                  <text x={330} y={g.y + 36} className={s.ts} style={{fontWeight: 700}}>
                    ② row group 5의
                  </text>
                  <text x={330} y={g.y + 52} className={s.ts} style={{fontWeight: 700}}>
                    두 열만 읽음
                  </text>
                </>
              ) : (
                <>
                  <text x={330} y={g.y + 36} className={s.ts}>
                    범위에 3월 1일이
                  </text>
                  <text x={330} y={g.y + 52} className={s.ts}>
                    없어 건너뜀
                  </text>
                </>
              )}
            </g>
          ))}

          <g {...tipProps('footer는 파일 맨 끝에 있는 목차입니다. 읽는 쪽은 여기를 먼저 보고 어느 row group의 어느 열을 가져올지 정합니다.')}>
            <rect x={32} y={218} width={288} height={44} rx={8} fill={tint(READ, 18)} stroke={READ} strokeWidth={1.8} />
            <text x={176} y={237} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700}}>
              footer: row group마다
            </text>
            <text x={176} y={254} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
              열의 위치, 최솟값, 최댓값
            </text>
            <text x={330} y={244} className={s.ts} style={{fontWeight: 700}}>
              ① 먼저 읽음
            </text>
          </g>

          <Step y={240} n={1} />
          <Step y={120} n={2} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
