import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 1200초 걸리는 ingest-api 요청 하나에 timeout 600s, retries {attempts: 2, perTryTimeout: 200s}가 걸렸을 때의 시간축.
// 프록시는 200초·400초에 시도를 포기하고 다시 보내며 600초에 504를 돌려주지만, 앱은 세 시도를 모두 끝까지 처리한다.
// 색: 프록시가 기다리는 구간은 파랑(--va), 프록시가 포기한 뒤에도 앱이 처리하는 구간은 주황(--vb), 타임아웃 표시는 빨강(--vbad).
// 좌표: viewBox 460 x 330. 시간축 x 96(0초)~440(1600초).

const W = 460;
const H = 330;
const X0 = 96;
const X1 = 440;
const TMAX = 1600;
const tx = (t) => X0 + ((X1 - X0) * t) / TMAX;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TICKS = [0, 200, 400, 600, 1200, 1400, 1600];

const TRIES = [
  {n: 1, start: 0, give: 200, why: 'perTryTimeout 200초'},
  {n: 2, start: 200, give: 400, why: 'perTryTimeout 200초'},
  {n: 3, start: 400, give: 600, why: '전체 timeout 600초'},
];

// 이 요청 하나 때문에 ingest-api 스레드가 몇 개 묶이는지(시도마다 1200초씩 처리).
const BUSY = [
  [0, 200, 1],
  [200, 400, 2],
  [400, 1200, 3],
  [1200, 1400, 2],
  [1400, 1600, 1],
];

export default function IstioRetryTimeline() {
  const {tipProps, tipLayer} = useSvgTip();
  const rowY = (i) => 74 + i * 40;
  const BAR_H = 16;
  const busyBase = 270;
  const busyUnit = 14;

  return (
    <Viz
      title="1200초 요청에 재시도 템플릿이 걸렸을 때"
      caption="VirtualService에 timeout 600s, retries attempts 2, perTryTimeout 200s, retryOn 5xx를 걸었습니다. 프록시는 200초와 400초에 시도를 포기하고 같은 요청을 다시 보내고, 600초에 EAI로 504를 돌려줍니다. 앱은 연결이 끊긴 줄 모르고 세 시도를 모두 1200초씩 처리해 1600초까지 스레드를 붙듭니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="시간축 0초에서 1600초. EAI 요청은 0초에 시작해 600초에 504로 끝난다. 시도 1은 0초에 보내 200초에 프록시가 포기하지만 앱은 1200초까지 처리한다. 시도 2는 200초에 보내 400초에 포기, 앱은 1400초까지 처리한다. 시도 3은 400초에 보내 600초 전체 타임아웃으로 끊기고 앱은 1600초까지 처리한다. 아래 막대는 이 요청 하나가 묶는 ingest-api 스레드 수로 0초 1개, 200초 2개, 400초부터 1200초까지 3개, 1400초 1개다."
        >
          {/* 시간축 눈금 */}
          {TICKS.map((t) => (
            <g key={t}>
              <line x1={tx(t)} y1={40} x2={tx(t)} y2={busyBase + 4} stroke={LINE} strokeWidth={1} strokeDasharray={t === 600 ? '0' : '3 3'} />
              <text x={tx(t)} y={busyBase + 22} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {t}
              </text>
            </g>
          ))}
          <text x={X1} y={busyBase + 38} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
            경과 시간(초)
          </text>

          {/* EAI 줄 */}
          <g
            {...tipProps(
              'EAI가 보낸 요청입니다. 게이트웨이의 Envoy가 VirtualService의 전체 timeout 600초가 지나자 기다림을 끝내고 504 Gateway Timeout을 돌려줍니다. 앱은 1200초가 필요했으니 처음부터 성공할 수 없는 설정입니다.'
            )}
          >
            <text x={X0 - 8} y={rowY(0) - 22 + 12} textAnchor="end" className={s.t} style={{fontWeight: 600}}>
              EAI
            </text>
            <rect x={tx(0)} y={rowY(0) - 22} width={tx(600) - tx(0)} height={BAR_H} rx={3} fill={tint('var(--va)', 30)} stroke="var(--va)" strokeWidth={1.2} pointerEvents="all" />
            <text x={tx(600) + 6} y={rowY(0) - 22 + 12} className={s.t} style={{fill: 'var(--vbad)', fontWeight: 700, fontSize: 12}}>
              504 (600초)
            </text>
            <TipMark x={tx(600) + 6} y={rowY(0) - 22 + 12} text="504 (600초)" size={12} bold anchor="start" dy={3} />
          </g>

          {/* 시도 줄 */}
          {TRIES.map((tr, i) => {
            const y = rowY(i + 1) - 22;
            const end = tr.start + 1200;
            return (
              <g key={tr.n}>
                <text x={X0 - 8} y={y + 12} textAnchor="end" className={s.t}>
                  시도 {tr.n}
                </text>
                <g
                  {...tipProps(
                    `시도 ${tr.n}: 프록시가 ${tr.start}초에 ingest-api로 요청을 보내고 ${tr.give}초까지 기다립니다. ${tr.why}가 지나면 프록시는 이 시도를 끊습니다.${
                      tr.n < 3 ? ' retryOn 5xx에는 응답이 오지 않은 경우가 들어가므로 같은 요청을 다시 보냅니다.' : ' 전체 timeout이 끝났으니 더는 재시도하지 않습니다.'
                    }`
                  )}
                >
                  <rect x={tx(tr.start)} y={y} width={tx(tr.give) - tx(tr.start)} height={BAR_H} rx={3} fill={tint('var(--va)', 30)} stroke="var(--va)" strokeWidth={1.2} pointerEvents="all" />
                  <text x={tx(tr.give)} y={y + 12} textAnchor="middle" className={s.t} style={{fill: 'var(--vbad)', fontWeight: 700}}>
                    ×
                  </text>
                </g>
                <g
                  {...tipProps(
                    `시도 ${tr.n}의 뒷부분: 프록시는 이미 포기했지만 gunicorn 스레드는 연결이 끊긴 것을 응답을 쓸 때에야 압니다. 첨부 다운로드와 덤프 쓰기를 ${end}초까지 끝까지 하고, 결과는 아무에게도 전달되지 않습니다.`
                  )}
                >
                  <rect
                    x={tx(tr.give) + 4}
                    y={y}
                    width={tx(end) - tx(tr.give) - 4}
                    height={BAR_H}
                    rx={3}
                    fill={tint('var(--vb)', 18)}
                    stroke="var(--vb)"
                    strokeDasharray="4 3"
                    strokeWidth={1.1}
                    pointerEvents="all"
                  />
                  <text x={tx(end) - 4} y={y + 12} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
                    앱은 {end}초까지 처리
                  </text>
                </g>
              </g>
            );
          })}

          {/* 스레드 사용 */}
          <g
            {...tipProps(
              '이 요청 하나가 묶는 ingest-api 스레드 수입니다. 400초부터 1200초까지 3개입니다. ingest-api의 자리는 워커 2개 × 스레드 3개 = 6개이므로, EAI 요청 2건이면 자리가 다 찹니다. EAI가 504를 받고 다시 보내면 같은 일이 겹쳐 쌓입니다.'
            )}
          >
            <text x={X0 - 8} y={busyBase - 18} textAnchor="end" className={s.t}>
              묶인 스레드
            </text>
            <TipMark x={X0 - 8} y={busyBase - 18} text="묶인 스레드" anchor="end" dy={3} />
            {BUSY.map(([a, b, n]) => (
              <g key={a}>
                <rect x={tx(a)} y={busyBase - n * busyUnit} width={tx(b) - tx(a)} height={n * busyUnit} fill={tint('var(--vb)', 34)} stroke="var(--vb)" strokeWidth={1} pointerEvents="all" />
                <text x={(tx(a) + tx(b)) / 2} y={busyBase - n * busyUnit - 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
                  {n}
                </text>
              </g>
            ))}
            <line x1={X0} y1={busyBase} x2={X1} y2={busyBase} stroke={MUTED} strokeWidth={1} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
