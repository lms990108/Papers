import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// partition을 6개에서 8개로 늘릴 때 같은 key가 다른 partition으로 가서 순서가 뒤집히는 과정을 보여 주는 정적 그림.
// doc-123의 해시 1004(설명용): 1004 % 6 = 2, 1004 % 8 = 4.
// v7은 늘리기 전에 lag이 쌓인 p2 뒤쪽에, v8은 늘린 뒤 한가한 p4 맨 앞에 들어간다.
// 오른쪽: ES에 v8이 먼저(10:05), v7이 나중(13:40) 반영되어 옛 내용으로 덮임.
// 좌표: viewBox 600 x 290. partition 줄 x 196~420, 줄 높이 30, p0 y 26.

const W = 600;
const H = 290;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-400)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const QX0 = 196;
const QX1 = 420;
const ROW0 = 26;
const RH = 30;
const ry = (p) => ROW0 + p * RH;

// 줄마다 기다리는 이벤트 수(그림용 칸 수)
const WAIT = [2, 1, 7, 2, 0, 1, 0, 0];
const BOXW = 20;
const BOXG = 4;

function Arrow({x1, y1, x2, y2, color}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const px = 4 * Math.sin(a);
  const py = -4 * Math.cos(a);
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.4} />
      <path d={`M ${hx + px} ${hy + py} L ${x2} ${y2} L ${hx - px} ${hy - py} Z`} fill={color} />
    </g>
  );
}

export default function TopicDesignKeyRemap() {
  const {tipProps, tipLayer} = useSvgTip();
  const boxX = (k) => QX1 - 8 - (k + 1) * BOXW - k * BOXG; // k번째로 기다리는 칸(0이 맨 앞)

  return (
    <Viz
      title="partition을 6개에서 8개로 늘린 뒤 같은 문서의 순서"
      caption="doc-123의 해시값이 1004라면(설명용 값) partition 6개일 때는 2번, 8개일 때는 4번으로 갑니다. 늘리기 전에 들어온 U version 7은 lag이 쌓인 p2에서 차례를 기다리고, 늘린 뒤 들어온 U version 8은 비어 있는 p4에서 바로 처리됩니다. ES에는 8이 먼저, 7이 나중에 반영되어 새 내용이 옛 내용으로 덮입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 doc-123 key 상자에서 두 화살표가 나간다. 늘리기 전 화살표는 1004 나누기 6의 나머지 2라서 p2로, 늘린 뒤 화살표는 1004 나누기 8의 나머지 4라서 p4로 간다. p2에는 대기 이벤트가 많이 쌓여 있고 그 뒤쪽에 버전 7이 있다. p4는 비어 있어 버전 8이 맨 앞에 있다. p6과 p7은 새로 생긴 partition이다. 오른쪽 ES 상태는 10시 5분 버전 8 반영, 13시 40분 버전 7 반영으로 옛 내용으로 덮였다."
        >
          {/* key */}
          <g {...tipProps('doc-123: 프로듀서는 key의 해시값을 partition 수로 나눈 나머지로 partition을 고릅니다. 여기서는 해시값을 1004로 둔 설명용 예입니다.')}>
            <rect x={8} y={112} width={112} height={50} rx={8} fill={tint('var(--va)', 12)} stroke="var(--va)" strokeWidth={1.2} />
            <text x={64} y={132} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              doc-123
            </text>
            <TipMark x={64} y={132} text="doc-123" bold />
            <text x={64} y={150} textAnchor="middle" className={s.ts}>
              해시값 1004
            </text>
          </g>
          <Arrow x1={120} y1={126} x2={QX0 + 4} y2={ry(2) + 12} color={MUTED} />
          <Arrow x1={120} y1={150} x2={QX0 + 4} y2={ry(4) + 12} color="var(--vb)" />
          <text x={8} y={102} className={s.ts} style={{fontSize: 10.5}}>
            늘리기 전 % 6 = 2
          </text>
          <text x={8} y={180} className={s.ts} style={{fontSize: 10.5, fill: 'var(--vb)', fontWeight: 600}}>
            늘린 뒤 % 8 = 4
          </text>

          {/* partition 줄 */}
          {WAIT.map((n, p) => {
            const isNew = p >= 6;
            const y = ry(p);
            return (
              <g key={p}>
                <rect
                  x={QX0}
                  y={y}
                  width={QX1 - QX0}
                  height={RH - 6}
                  rx={4}
                  fill={isNew ? 'none' : tint(MUTED, 5)}
                  stroke={isNew ? 'var(--vb)' : 'var(--ifm-color-emphasis-300)'}
                  strokeDasharray={isNew ? '4 3' : undefined}
                />
                <text x={QX0 + 6} y={y + 16} className={s.ts} style={{fontWeight: 600}}>
                  p{p}
                </text>
                {Array.from({length: n}).map((_, k) => (
                  <rect key={k} x={boxX(k)} y={y + 4} width={BOXW} height={RH - 14} rx={2} fill={tint(MUTED, 22)} stroke={MUTED} strokeWidth={0.6} />
                ))}
                {isNew ? (
                  <text x={(QX0 + QX1) / 2} y={y + 16} textAnchor="middle" className={s.ts} style={{fill: 'var(--vb)'}}>
                    새로 생긴 partition
                  </text>
                ) : null}
              </g>
            );
          })}
          {/* p2의 v7 */}
          <g {...tipProps('p2의 U version 7: partition을 늘리기 전에 들어왔습니다. 앞에 다른 문서의 이벤트가 9,000건쯤 쌓여 있어(lag) 몇 시간 뒤에야 처리됩니다.')}>
            <rect x={boxX(7)} y={ry(2) + 2} width={BOXW + 6} height={RH - 10} rx={3} fill={tint('var(--va)', 35)} stroke="var(--va)" strokeWidth={1.6} />
            <text x={boxX(7) + (BOXW + 6) / 2} y={ry(2) + 16} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700, fontSize: 10.5}}>
              v7
            </text>
          </g>
          <text x={QX1 + 6} y={ry(2) + 16} className={s.ts} style={{fontSize: 10.5}}>
            lag 9,000
          </text>
          {/* p4의 v8 */}
          <g {...tipProps('p4의 U version 8: partition을 늘린 뒤 들어왔습니다. p4에는 기다리는 이벤트가 없어 컨슈머가 바로 처리합니다.')}>
            <rect x={boxX(0) - 6} y={ry(4) + 2} width={BOXW + 6} height={RH - 10} rx={3} fill={tint('var(--vb)', 35)} stroke="var(--vb)" strokeWidth={1.6} />
            <text x={boxX(0) - 6 + (BOXW + 6) / 2} y={ry(4) + 16} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700, fontSize: 10.5}}>
              v8
            </text>
          </g>
          <text x={QX1 + 6} y={ry(4) + 16} className={s.ts} style={{fontSize: 10.5}}>
            lag 0
          </text>
          <text x={QX1 - 8} y={ROW0 - 8} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
            컨슈머가 읽는 쪽 →
          </text>

          {/* ES 상태 */}
          <text x={530} y={ROW0 + 4} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            ES의 doc-123
          </text>
          <g {...tipProps('10:05: p4의 version 8이 먼저 처리되어 ES에 새 내용이 들어갑니다.')}>
            <rect x={478} y={ROW0 + 18} width={104} height={50} rx={6} fill={tint('var(--vok)', 14)} stroke="var(--vok)" strokeWidth={1.2} />
            <text x={530} y={ROW0 + 38} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
              10:05 v8 반영
            </text>
            <TipMark x={530} y={ROW0 + 38} text="10:05 v8 반영" size={11.5} bold />
            <text x={530} y={ROW0 + 56} textAnchor="middle" className={s.ts}>
              새 내용
            </text>
          </g>
          <Arrow x1={530} y1={ROW0 + 70} x2={530} y2={ROW0 + 96} color={LINE} />
          <g {...tipProps('13:40: p2의 lag이 풀려 version 7이 처리됩니다. 컨슈머가 버전을 비교하지 않으면 새 내용 위에 옛 내용을 덮어씁니다.')}>
            <rect x={478} y={ROW0 + 98} width={104} height={50} rx={6} fill={tint('var(--vbad)', 16)} stroke="var(--vbad)" strokeWidth={1.4} />
            <text x={530} y={ROW0 + 118} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
              13:40 v7 반영
            </text>
            <TipMark x={530} y={ROW0 + 118} text="13:40 v7 반영" size={11.5} bold />
            <text x={530} y={ROW0 + 136} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              옛 내용으로 덮임
            </text>
          </g>
          <text x={8} y={282} className={s.ts}>
            6개 → 8개로 늘리면 해시값을 24로 나눈 나머지가 0~5인 key만 제자리에 남습니다(25%).
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
