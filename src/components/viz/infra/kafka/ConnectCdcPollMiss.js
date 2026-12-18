import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 10:00~10:06 사이 게시판 테이블에서 일어난 변경을 세 줄로 비교하는 정적 그림.
// 1줄: 테이블에서 실제로 일어난 일. 2줄: 5분 주기 조회(updated_at > watermark)가 본 것. 3줄: CDC가 WAL에서 읽은 것.
// 사건: 10:01:10 INSERT id7, 10:02:30 UPDATE id3, 10:03:00 DELETE id5, 10:04:20 UPDATE id7,
//       id9는 10:03:50에 수정 시작(updated_at 10:03:50), 10:05:03 커밋.
// 10:05:00 조회 결과는 id3, id7. watermark는 결과의 최대 updated_at인 10:04:20.
// 좌표: viewBox 460 x 318. 시간축 x = 64 + 분 × 60.

const W = 460;
const H = 318;
const tx = (min) => 64 + min * 60;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROW1 = 74;
const ROW2 = 170;
const ROW3 = 268;

const EVENTS = [
  {t: 1 + 10 / 60, label: 'INSERT 7', cdc: 'c 7', color: 'var(--va)', tip: '10:01:10 id 7 글이 새로 올라옵니다.', cdcTip: 'c 7 (10:01:10): INSERT가 커밋되자마자 WAL에서 읽혀 이벤트가 됩니다.'},
  {t: 2.5, label: 'UPDATE 3', cdc: 'u 3', color: 'var(--va)', tip: '10:02:30 id 3의 제목이 바뀝니다. updated_at도 10:02:30이 됩니다.', cdcTip: 'u 3 (10:02:30): 바뀐 행의 after 값과 WAL 위치(lsn)가 담깁니다.'},
  {t: 3, label: 'DELETE 5', cdc: 'd 5', color: 'var(--vbad)', tip: '10:03:00 id 5 글이 지워집니다. 행 자체가 사라집니다.', cdcTip: 'd 5 (10:03:00): 삭제도 WAL에 남으므로 이벤트로 나옵니다. indexer는 이것을 받아 id 5의 청크를 지웁니다.'},
  {t: 4 + 20 / 60, label: 'UPDATE 7', cdc: 'u 7', color: 'var(--va)', tip: '10:04:20 방금 올라온 id 7을 작성자가 고칩니다.', cdcTip: 'u 7 (10:04:20): INSERT와 UPDATE가 각각 따로 나옵니다.'},
];
const TX9 = {start: 3 + 50 / 60, commit: 5 + 3 / 60};

export default function ConnectCdcPollMiss() {
  const {tipProps, tipLayer} = useSvgTip();

  const rowLabel = (y, text, tip) => (
    <g {...tipProps(tip)}>
      <rect x={4} y={y - 46} width={200} height={16} fill="none" pointerEvents="all" />
      <text x={8} y={y - 34} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
        {text}
      </text>
      <TipMark x={8} y={y - 34} text={text} size={11.5} bold anchor="start" dy={3} />
    </g>
  );

  return (
    <Viz
      title="5분 주기 조회와 CDC가 보는 것"
      caption="위: 10:00~10:06 사이 게시판 테이블에서 일어난 변경입니다. id 9는 10:03:50에 수정을 시작해 10:05:03에 커밋했습니다. 가운데: 10:05 조회는 id 3과 id 7의 마지막 상태만 돌려받고, 지운 id 5와 아직 커밋되지 않은 id 9는 보지 못합니다. 아래: CDC는 WAL에서 커밋된 순서대로 다섯 건을 모두 읽습니다. 시각은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="시간축 위 세 줄. 테이블에서는 INSERT 7, UPDATE 3, DELETE 5, UPDATE 7과 늦게 커밋된 id 9 수정이 있다. 10시 5분 조회는 id 3과 id 7만 받고 id 5 삭제와 id 9를 놓친다. CDC는 c 7, u 3, d 5, u 7, u 9를 커밋 순서대로 모두 받는다."
        >
          {/* 시간축 눈금 */}
          {[0, 1, 2, 3, 4, 5, 6].map((m) => (
            <g key={m}>
              <line x1={tx(m)} y1={30} x2={tx(m)} y2={ROW3 + 18} stroke="var(--vgrid)" strokeWidth={1} strokeDasharray="2 4" />
              <text x={tx(m)} y={22} textAnchor="middle" className={s.ts}>
                10:0{m}
              </text>
            </g>
          ))}

          {/* 1줄: 테이블 */}
          {rowLabel(ROW1, '테이블에서 일어난 일', '게시판 DB의 board_posts 테이블에서 실제로 커밋된 변경입니다. 뷰 board_posts_v는 이 테이블을 그대로 보여 줍니다.')}
          <line x1={tx(0)} y1={ROW1} x2={tx(6)} y2={ROW1} stroke={LINE} strokeWidth={1.2} />
          {EVENTS.map((e, i) => (
            <g key={e.label} {...tipProps(e.tip)}>
              <circle cx={tx(e.t)} cy={ROW1} r={6} fill={tint(e.color, 35)} stroke={e.color} strokeWidth={1.5} pointerEvents="all" />
              <text x={tx(e.t)} y={ROW1 - (i % 2 === 0 ? 12 : 24)} textAnchor="middle" className={s.ts} style={{fill: e.color, fontWeight: 600}}>
                {e.label}
              </text>
            </g>
          ))}
          <g {...tipProps('id 9 수정 트랜잭션: 10:03:50에 시작해 updated_at이 10:03:50으로 찍혔지만, 커밋은 10:05:03에 됩니다. 커밋 전에는 다른 연결의 조회에 보이지 않습니다.')}>
            <rect
              x={tx(TX9.start)}
              y={ROW1 + 12}
              width={tx(TX9.commit) - tx(TX9.start)}
              height={14}
              rx={3}
              fill={tint('var(--vb)', 25)}
              stroke="var(--vb)"
              strokeWidth={1.2}
              pointerEvents="all"
            />
            <text x={452} y={ROW1 + 40} textAnchor="end" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 600}}>
              id 9 수정 · 커밋 10:05:03
            </text>
            <TipMark x={452} y={ROW1 + 40} text="id 9 수정 · 커밋 10:05:03" size={11.5} anchor="end" dy={3} />
          </g>

          {/* 2줄: 5분 조회 */}
          {rowLabel(ROW2, '5분 주기 조회 (pull)', 'WHERE updated_at > watermark로 5분마다 뷰를 읽습니다. watermark는 이번 결과의 가장 큰 updated_at으로 바꿉니다.')}
          <line x1={tx(0)} y1={ROW2} x2={tx(6)} y2={ROW2} stroke={LINE} strokeWidth={1.2} />
          {[0, 5].map((m) => (
            <g key={m} {...tipProps(m === 0 ? '10:00 조회: 여기까지는 모두 반영돼 있다고 칩니다.' : '10:05 조회: updated_at > 10:00:00인 행을 읽습니다. 커밋된 id 3(10:02:30)과 id 7(10:04:20)이 나옵니다.')}>
              <rect x={tx(m) - 6} y={ROW2 - 9} width={12} height={18} rx={2} fill={tint('var(--vc)', 30)} stroke="var(--vc)" strokeWidth={1.5} pointerEvents="all" />
            </g>
          ))}
          <g {...tipProps('10:05 조회 결과: id 3, id 7 두 행의 마지막 상태입니다. id 7의 INSERT와 UPDATE는 하나로 합쳐집니다. 다음 watermark는 이 중 가장 큰 updated_at인 10:04:20입니다.')}>
            <rect x={tx(5) - 55} y={ROW2 - 38} width={110} height={22} rx={5} fill={tint('var(--vc)', 12)} stroke="var(--vc)" strokeWidth={1.2} pointerEvents="all" />
            <text x={tx(5)} y={ROW2 - 23} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              결과: id 3, id 7
            </text>
            <TipMark x={tx(5)} y={ROW2 - 23} text="결과: id 3, id 7" size={11.5} bold dy={3} />
          </g>
          <g {...tipProps('id 5는 행이 사라졌으므로 어떤 WHERE 조건으로도 돌아오지 않습니다. ES에 남은 id 5의 청크는 계속 검색됩니다.')}>
            <rect x={tx(3) - 70} y={ROW2 + 14} width={140} height={18} fill="none" pointerEvents="all" />
            <text x={tx(3)} y={ROW2 + 27} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              ✕ DELETE 5 안 보임
            </text>
            <TipMark x={tx(3)} y={ROW2 + 27} text="✕ DELETE 5 안 보임" size={11.5} dy={3} />
          </g>
          <g {...tipProps('10:05:00 조회 때 id 9는 커밋 전이라 보이지 않았습니다. 다음 조회 조건은 updated_at > 10:04:20인데 id 9의 updated_at은 10:03:50이라 이후에도 걸리지 않습니다.')}>
            <rect x={tx(3) - 70} y={ROW2 + 32} width={220} height={18} fill="none" pointerEvents="all" />
            <text x={tx(3) - 64} y={ROW2 + 45} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              ✕ id 9: 다음 조건 &gt; 10:04:20에도 안 걸림
            </text>
            <TipMark x={tx(3) - 64} y={ROW2 + 45} text="✕ id 9: 다음 조건 > 10:04:20에도 안 걸림" size={11.5} anchor="start" dy={3} />
          </g>

          {/* 3줄: CDC */}
          {rowLabel(ROW3, 'CDC (WAL을 읽음)', 'Debezium이 PostgreSQL WAL을 읽어 커밋된 변경을 한 건씩 이벤트로 냅니다. 조회가 아니라 로그를 따라가므로 삭제와 늦은 커밋도 나옵니다.')}
          <line x1={tx(0)} y1={ROW3} x2={tx(6)} y2={ROW3} stroke={LINE} strokeWidth={1.2} />
          {EVENTS.map((e) => (
            <g key={e.cdc} {...tipProps(e.cdcTip)}>
              <circle cx={tx(e.t)} cy={ROW3} r={6} fill={tint('var(--vok)', 35)} stroke="var(--vok)" strokeWidth={1.5} pointerEvents="all" />
              <text x={tx(e.t)} y={ROW3 - 12} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 600}}>
                {e.cdc}
              </text>
            </g>
          ))}
          <g {...tipProps('u 9 (10:05:03): 커밋된 순간 WAL에 기록되므로 그때 이벤트가 나옵니다. updated_at 값이 얼마든 상관없습니다.')}>
            <circle cx={tx(TX9.commit)} cy={ROW3} r={6} fill={tint('var(--vok)', 35)} stroke="var(--vok)" strokeWidth={1.5} pointerEvents="all" />
            <text x={tx(TX9.commit)} y={ROW3 - 12} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 600}}>
              u 9
            </text>
          </g>
          <text x={tx(0)} y={ROW3 + 30} className={s.ts} style={{fill: MUTED}}>
            커밋 순서대로 다섯 건: c 7 → u 3 → d 5 → u 7 → u 9
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
