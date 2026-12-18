import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// topic docs.ingest의 partition 6개를 두 consumer group(indexer, audit)이 따로 읽는 정적 그림.
// 칸 하나가 메시지 하나, 칸 안 숫자가 offset. 점선 칸은 다음 메시지가 들어갈 자리(LOG-END-OFFSET).
// 파란 역삼각형(위)은 indexer가 커밋한 offset, 주황 삼각형(아래)은 audit이 커밋한 offset. 둘 다 "다음에 읽을 위치"를 가리킨다.
// indexer는 컨슈머 3개가 partition을 둘씩 맡고, audit은 컨슈머 1개가 6개를 모두 맡는다.
// 좌표: viewBox 460 x 404.

const W = 460;
const H = 404;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const IDX = 'var(--va)';
const AUD = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const LEN = [10, 12, 9, 11, 12, 10]; // partition별 메시지 수 = LOG-END-OFFSET
const IDX_AT = [8, 11, 9, 9, 10, 7]; // indexer 커밋 offset
const AUD_AT = [3, 4, 2, 5, 3, 4]; // audit 커밋 offset

const ROW0 = 70; // 첫 partition 칸 위쪽
const ROW_H = 44;
const CELL = 17;
const CELL_H = 18;
const LOG_X = 140; // 첫 칸 왼쪽
const LABEL_X = 106;

const IDX_BOX_X = 8;
const IDX_BOX_W = 74;
const AUD_BOX_X = 392;
const AUD_BOX_W = 60;

const rowTop = (p) => ROW0 + p * ROW_H;
const rowMid = (p) => rowTop(p) + CELL_H / 2;
const cellX = (i) => LOG_X + i * CELL;

export default function KafkaBasicsPartitions() {
  const {tipProps, tipLayer} = useSvgTip();
  const lastRowBottom = rowTop(5) + CELL_H;
  const audTop = rowTop(0) - 6;
  const audBottom = lastRowBottom + 6;
  const audMid = (audTop + audBottom) / 2;

  return (
    <Viz
      title="partition 6개를 두 consumer group이 따로 읽는다"
      caption="칸 하나가 메시지 하나이고 칸 안 숫자가 offset입니다. 파란 역삼각형은 indexer가, 주황 삼각형은 audit이 커밋한 offset(다음에 읽을 위치)입니다. 같은 로그를 두 그룹이 각자의 위치에서 읽고, 읽은 메시지도 지워지지 않습니다. 칸 수는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="topic docs.ingest의 partition 0부터 5까지 여섯 줄의 로그가 있다. 왼쪽 indexer 그룹의 컨슈머 세 개가 partition을 둘씩 맡고, 오른쪽 audit 그룹의 컨슈머 하나가 여섯 개를 모두 맡는다. 각 partition에는 indexer가 커밋한 위치와 audit이 커밋한 위치가 따로 표시되어 있고, audit의 위치가 대체로 더 앞쪽이다."
        >
          <text x={W / 2} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            topic docs.ingest
          </text>
          <text x={IDX_BOX_X + IDX_BOX_W / 2} y={44} textAnchor="middle" className={s.ts} style={{fill: IDX, fontWeight: 700}}>
            group indexer
          </text>
          <text x={AUD_BOX_X + AUD_BOX_W / 2} y={44} textAnchor="middle" className={s.ts} style={{fill: AUD, fontWeight: 700}}>
            group audit
          </text>

          {/* indexer 컨슈머와 연결선 */}
          {[0, 1, 2].map((c) => {
            const p1 = c * 2;
            const p2 = c * 2 + 1;
            const top = rowTop(p1) - 4;
            const bottom = rowTop(p2) + CELL_H + 4;
            const mid = (top + bottom) / 2;
            return (
              <g key={`ic-${c}`}>
                {[p1, p2].map((p) => (
                  <line key={p} x1={IDX_BOX_X + IDX_BOX_W} y1={mid} x2={LABEL_X - 14} y2={rowMid(p)} stroke={IDX} strokeOpacity={0.7} strokeWidth={1.4} />
                ))}
                <g {...tipProps(`indexer-${c}: indexer 그룹의 컨슈머(파드) 하나입니다. partition ${p1}과 ${p2}를 맡아 읽습니다. 그룹 안에서 이 두 partition은 다른 컨슈머가 읽지 않습니다.`)}>
                  <rect x={IDX_BOX_X} y={top} width={IDX_BOX_W} height={bottom - top} rx={7} fill={tint(IDX, 14)} stroke={IDX} strokeWidth={1.5} pointerEvents="all" />
                  <text x={IDX_BOX_X + IDX_BOX_W / 2} y={mid - 2} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontSize: 12}}>
                    indexer-{c}
                  </text>
                  <TipMark x={IDX_BOX_X + IDX_BOX_W / 2} y={mid - 2} text={`indexer-${c}`} size={12} bold dy={3} />
                  <text x={IDX_BOX_X + IDX_BOX_W / 2} y={mid + 13} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                    p{p1}, p{p2}
                  </text>
                </g>
              </g>
            );
          })}

          {/* audit 컨슈머와 연결선 */}
          {LEN.map((len, p) => (
            <line key={`al-${p}`} x1={cellX(len + 1) + 2} y1={rowMid(p)} x2={AUD_BOX_X} y2={audMid} stroke={AUD} strokeOpacity={0.55} strokeWidth={1.2} />
          ))}
          <g {...tipProps('audit-0: 변경 이력을 남기는 다른 서비스의 컨슈머입니다. 그룹이 다르므로 partition 6개를 모두 읽고, offset도 indexer와 상관없이 따로 커밋합니다.')}>
            <rect x={AUD_BOX_X} y={audTop} width={AUD_BOX_W} height={audBottom - audTop} rx={7} fill={tint(AUD, 12)} stroke={AUD} strokeWidth={1.5} pointerEvents="all" />
            <text x={AUD_BOX_X + AUD_BOX_W / 2} y={audMid - 2} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontSize: 12}}>
              audit-0
            </text>
            <TipMark x={AUD_BOX_X + AUD_BOX_W / 2} y={audMid - 2} text="audit-0" size={12} bold dy={3} />
            <text x={AUD_BOX_X + AUD_BOX_W / 2} y={audMid + 13} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              p0~p5
            </text>
          </g>

          {/* partition 로그 */}
          {LEN.map((len, p) => {
            const y = rowTop(p);
            const ia = IDX_AT[p];
            const aa = AUD_AT[p];
            return (
              <g key={`p-${p}`}>
                <g {...tipProps(`partition ${p}: 메시지 ${len}개(offset 0~${len - 1})가 있는 로그입니다. 다음 메시지는 offset ${len}에 들어갑니다. indexer는 offset ${ia}부터, audit은 offset ${aa}부터 읽을 차례입니다.`)}>
                  <rect x={LABEL_X - 12} y={y - 2} width={30} height={CELL_H + 4} fill="none" pointerEvents="all" />
                  <text x={LABEL_X + 2} y={y + 13} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 600}}>
                    p{p}
                  </text>
                  <TipMark x={LABEL_X + 2} y={y + 13} text={`p${p}`} size={12} bold dy={3} />
                </g>
                {Array.from({length: len}).map((_, i) => (
                  <g key={i} {...tipProps(`partition ${p}의 offset ${i} 메시지입니다. ${i < ia ? 'indexer는 이미 처리했고' : 'indexer는 아직 처리하지 않았고'}, ${i < aa ? 'audit도 이미 처리했습니다' : 'audit은 아직 처리하지 않았습니다'}. 처리 여부와 상관없이 보관 기간 동안 남아 있습니다.`)}>
                    <rect x={cellX(i) + 1} y={y} width={CELL - 2} height={CELL_H} rx={2} fill={tint(MUTED, 12)} stroke={MUTED} strokeOpacity={0.6} strokeWidth={1} pointerEvents="all" />
                    <text x={cellX(i) + CELL / 2} y={y + 13} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
                      {i}
                    </text>
                  </g>
                ))}
                <g {...tipProps(`LOG-END-OFFSET ${len}: 다음 메시지가 들어갈 자리입니다. 아직 비어 있습니다.`)}>
                  <rect x={cellX(len) + 1} y={y} width={CELL - 2} height={CELL_H} rx={2} fill="none" stroke={MUTED} strokeDasharray="2 2" strokeWidth={1} pointerEvents="all" />
                </g>
                {/* indexer 위치: 위쪽 역삼각형 */}
                <g {...tipProps(`indexer의 커밋 offset ${ia}: indexer는 partition ${p}에서 offset ${ia}부터 읽습니다. 아직 읽지 않은 메시지는 ${len - ia}개(lag)입니다.`)}>
                  <path d={`M${cellX(ia) + CELL / 2 - 5} ${y - 9} h10 l-5 7 z`} fill={IDX} />
                  <rect x={cellX(ia)} y={y - 12} width={CELL} height={11} fill="none" pointerEvents="all" />
                </g>
                {/* audit 위치: 아래쪽 삼각형 */}
                <g {...tipProps(`audit의 커밋 offset ${aa}: audit은 partition ${p}에서 offset ${aa}부터 읽습니다. 아직 읽지 않은 메시지는 ${len - aa}개입니다. indexer의 위치와는 상관이 없습니다.`)}>
                  <path d={`M${cellX(aa) + CELL / 2 - 5} ${y + CELL_H + 9} h10 l-5 -7 z`} fill={AUD} />
                  <rect x={cellX(aa)} y={y + CELL_H + 1} width={CELL} height={11} fill="none" pointerEvents="all" />
                </g>
              </g>
            );
          })}

          {/* 범례 */}
          <line x1={16} y1={lastRowBottom + 26} x2={W - 16} y2={lastRowBottom + 26} stroke={LINE} strokeWidth={1} />
          <g transform={`translate(24, ${lastRowBottom + 46})`}>
            <path d="M0 -8 h10 l-5 7 z" fill={IDX} />
            <text x={16} y={0} className={s.ts}>indexer가 커밋한 offset(다음에 읽을 위치)</text>
            <path d="M0 18 h10 l-5 -7 z" fill={AUD} />
            <text x={16} y={18} className={s.ts}>audit이 커밋한 offset</text>
            <rect x={0} y={26} width={10} height={10} rx={2} fill="none" stroke={MUTED} strokeDasharray="2 2" />
            <text x={16} y={35} className={s.ts}>다음 메시지가 들어갈 자리(LOG-END-OFFSET)</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
