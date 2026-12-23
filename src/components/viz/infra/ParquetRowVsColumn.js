import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';

// 같은 표 3행이 CSV(행 순서)와 Parquet(열 순서)로 파일에 놓이는 순서를 비교하는 정적 그림.
// 색: 읽어서 쓰는 status 칸 파랑(--va), 읽지만 안 쓰는 칸 회색 채움, 읽지 않는 칸 점선.
// 좌표: viewBox 460 x 224. 칸 47 x 32, 묶음 사이 틈 10, 시작 x 9. CSV 칸 y 46~78, Parquet 칸 y 156~188.

const W = 460;
const H = 224;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const READ = 'var(--va)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CW = 47;
const GAP = 10;
const X0 = 9;
const cellX = (i) => X0 + i * CW + Math.floor(i / 3) * GAP;

const CSV = ['doc-1', 'mail', 'success', 'doc-2', 'wiki', 'success', 'doc-3', 'mail', 'failed'];
const PARQUET = ['doc-1', 'doc-2', 'doc-3', 'mail', 'wiki', 'mail', 'success', 'success', 'failed'];
const ROWS = ['1행', '2행', '3행'];
const COLS = ['doc_id', 'source', 'status'];

function Cell({i, y, value, need, skip}) {
  const x = cellX(i);
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={CW}
        height={32}
        fill={need ? tint(READ, 24) : skip ? 'none' : tint(MUTED, 14)}
        stroke={need ? READ : MUTED}
        strokeWidth={need ? 1.8 : 1}
        strokeDasharray={skip ? '4 3' : undefined}
        pointerEvents="all"
      />
      <text
        x={x + CW / 2}
        y={y + 20}
        textAnchor="middle"
        className={s.ts}
        style={{fontSize: 11, fontWeight: need ? 700 : 400, fill: skip ? MUTED : 'var(--ifm-font-color-base)'}}
      >
        {value}
      </text>
    </g>
  );
}

export default function ParquetRowVsColumn() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="status 하나만 필요할 때 읽는 범위"
      caption="칸 하나가 값 하나이고, 왼쪽부터 파일에 적힌 순서입니다. 같은 표(3행, 열은 doc_id · source · status)를 두 방식으로 저장한 모습을 단순하게 그렸습니다. 굵은 테두리로 칠한 칸이 필요한 status 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="doc_id, source, status 열이 있는 3행 표에서 status만 필요하다. CSV는 행 순서로 저장해 doc-1, mail, success, doc-2, wiki, success, doc-3, mail, failed가 차례로 놓이고 9칸을 모두 읽는다. Parquet은 열 순서로 저장해 doc_id 3칸, source 3칸, status 3칸이 차례로 놓이고 status 3칸만 읽는다."
        >
          <text x={X0} y={18} className={s.t} style={{fontWeight: 700}}>
            CSV · 행 순서로 저장
          </text>
          <g {...tipProps('CSV는 한 행의 값을 쉼표로 이어 쓰고 줄을 바꿔 다음 행을 씁니다. 값의 길이가 제각각이라 다음 status가 어디 있는지는 앞에서부터 읽어야 알 수 있습니다.')}>
            {ROWS.map((r, k) => (
              <text key={r} x={cellX(k * 3) + (CW * 3) / 2} y={39} textAnchor="middle" className={s.ts}>
                {r}
              </text>
            ))}
            {CSV.map((v, i) => (
              <Cell key={i} i={i} y={46} value={v} need={i % 3 === 2} />
            ))}
          </g>
          <text x={W / 2} y={98} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            줄 끝을 찾아야 하므로 9칸을 모두 읽음
          </text>

          <text x={X0} y={128} className={s.t} style={{fontWeight: 700}}>
            Parquet · 열 순서로 저장
          </text>
          <g {...tipProps('Parquet은 같은 열의 값을 모아서 저장합니다. 파일 끝에 적힌 위치 정보를 보고 status 묶음이 있는 곳만 골라 읽을 수 있습니다.')}>
            {COLS.map((c, k) => (
              <text key={c} x={cellX(k * 3) + (CW * 3) / 2} y={149} textAnchor="middle" className={s.ts} style={{fontWeight: k === 2 ? 700 : 400}}>
                {c}
              </text>
            ))}
            {PARQUET.map((v, i) => (
              <Cell key={i} i={i} y={156} value={v} need={i >= 6} skip={i < 6} />
            ))}
          </g>
          <text x={W / 2} y={210} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            status 3칸만 읽음 (점선 칸은 읽지 않음)
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
