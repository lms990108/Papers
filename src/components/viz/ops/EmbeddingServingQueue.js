import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 색인 batch와 질의를 한 서버에 섞으면 질의가 batch 끝날 때까지 줄을 서고, 서버를 나누면 바로 처리된다는 점을 비교하는 정적 그림.
// 설명용 가정: 색인 batch 하나가 GPU를 300ms 쓰고 연달아 들어오며, 질의 임베딩 하나는 15ms.
// 질의는 80ms, 380ms, 650ms에 도착한다. 섞으면 지금 도는 batch가 끝나는 시각(300, 600, 900ms)까지 기다린 뒤 15ms를 쓴다.
// 색: 색인 batch 파랑(--va), 질의 계산 초록(--vok), 기다린 시간 빨강(--vbad).
// 좌표: viewBox 460 x 336. 위 패널(섞은 서버) y 8~148, 아래 패널(나눈 서버) y 160~290, 시간축 y 300~.

const W = 460;
const H = 336;
const X0 = 70; // 시간 0ms
const X1 = 446; // 시간 900ms
const T_MAX = 900;
const BATCH_MS = 300;
const QUERY_MS = 15;
const ARRIVALS = [80, 380, 650];

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const C_BATCH = 'var(--va)';
const C_Q = 'var(--vok)';
const C_WAIT = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const xOf = (t) => X0 + (t / T_MAX) * (X1 - X0);
const ROW_H = 26;

// 섞은 서버에서 각 질의가 끝나는 batch 경계
const batchEnd = (t) => Math.ceil(t / BATCH_MS) * BATCH_MS;

const TIP_BATCH = '색인용 batch입니다. 긴 청크를 많이 묶어서 한 번에 GPU를 약 300ms 쓰는 것으로 가정했습니다. 돌고 있는 batch는 중간에 끊지 못합니다.';
const TIP_ARRIVE = (t) => `질의가 ${t}ms에 도착했습니다. 20 token쯤 되는 짧은 질문이라 계산은 15ms면 끝납니다.`;
const TIP_WAIT = (w) => `GPU가 색인 batch를 도는 중이라 ${w}ms 기다립니다. 계산 15ms보다 훨씬 긴 이 대기가 질의 지연이 튀는 원인입니다.`;
const TIP_RUN = '질의 임베딩을 계산하는 15ms입니다.';

function Row({y, label, tipText, tipProps}) {
  return (
    <g {...tipProps(tipText)}>
      <text x={X0 - 8} y={y + 17} textAnchor="end" className={s.ts}>
        {label}
      </text>
      <TipMark x={X0 - 8} y={y + 17} text={label} size={11.5} anchor="end" dy={2.5} />
    </g>
  );
}

export default function EmbeddingServingQueue() {
  const {tipProps, tipLayer} = useSvgTip();

  // 위 패널
  const A_TITLE = 20;
  const A_GPU = 34;
  const A_Q = 88; // 질의 줄
  // 아래 패널
  const B_TITLE = 156;
  const B_IDX = 170;
  const B_Q = 214;
  const AXIS_Y = 270;

  const batches = [0, 1, 2].map((k) => ({k, t0: k * BATCH_MS}));

  const batchRect = (y, k, dim) => (
    <g key={`b-${y}-${k}`} {...tipProps(TIP_BATCH)}>
      <rect
        x={xOf(batches[k].t0) + 1}
        y={y}
        width={xOf(BATCH_MS) - X0 - 2}
        height={ROW_H}
        rx={5}
        fill={tint(C_BATCH, dim ? 14 : 24)}
        stroke={C_BATCH}
        strokeWidth={1.25}
      />
      <text x={xOf(batches[k].t0) + (xOf(BATCH_MS) - X0) / 2} y={y + 17} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
        {`색인 batch ${k + 1}`}
      </text>
    </g>
  );

  return (
    <Viz
      title="색인 batch와 질의를 한 서버에 섞으면"
      caption="설명용 가정입니다. 색인 batch 하나가 GPU를 300ms 쓰고 계속 이어서 들어오며, 질의 임베딩 하나는 15ms입니다. 질의는 80ms, 380ms, 650ms에 도착합니다. 위쪽은 한 서버에서 돌고 있는 batch가 끝나야 질의를 시작하고, 아래쪽은 질의용 서버가 따로 있어 도착하자마자 계산합니다. 파랑이 색인 batch, 빨강이 기다린 시간, 초록이 질의 계산입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 한 GPU 서버에서 300밀리초짜리 색인 batch가 연달아 돌고, 80, 380, 650밀리초에 도착한 질의가 현재 batch가 끝나는 300, 600, 900밀리초까지 220, 220, 250밀리초를 기다린 뒤 15밀리초 계산해 지연이 235, 235, 265밀리초가 되는 모습이다. 아래 그림은 색인용 서버와 질의용 서버를 나눠, 질의가 도착하자마자 15밀리초에 끝나는 모습이다."
        >
          <defs>
            <marker id="eqArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={BASE} />
            </marker>
          </defs>

          {/* 시간 눈금 보조선 */}
          {[0, 300, 600, 900].map((t) => (
            <line key={`g-${t}`} x1={xOf(t)} y1={A_GPU + ROW_H + 4} x2={xOf(t)} y2={AXIS_Y} stroke={LINE} strokeWidth={1} strokeDasharray="2 3" pointerEvents="none" />
          ))}

          {/* ---------- 위 패널: 한 서버에 섞음 ---------- */}
          <text x={14} y={A_TITLE} className={s.t} style={{fontWeight: 700}}>
            한 서버에 섞을 때
          </text>
          <Row y={A_GPU} label="GPU" tipText="임베딩 모델이 올라간 GPU 한 대입니다. 한 번에 한 batch만 계산합니다." tipProps={tipProps} />
          {batches.map((b) => batchRect(A_GPU, b.k, false))}

          <Row y={A_Q} label="질의" tipText="사용자 질문 하나를 임베딩하는 요청입니다. 색인 batch가 끝날 때까지 줄을 섭니다." tipProps={tipProps} />
          {ARRIVALS.map((t) => {
            const end = batchEnd(t);
            const wait = end - t;
            const x1 = xOf(t);
            const x2 = xOf(end);
            return (
              <g key={`qa-${t}`}>
                <line x1={x1} y1={A_GPU + ROW_H + 6} x2={x1} y2={A_Q - 4} stroke={BASE} strokeWidth={1.5} markerEnd="url(#eqArrow)" pointerEvents="none" />
                <g {...tipProps(TIP_ARRIVE(t))}>
                  <rect x={x1 - 8} y={A_GPU + ROW_H + 2} width={16} height={A_Q - A_GPU - ROW_H - 4} fill="transparent" pointerEvents="all" />
                </g>
                <g {...tipProps(TIP_WAIT(wait))}>
                  <rect x={x1} y={A_Q} width={x2 - x1} height={ROW_H} rx={4} fill={tint(C_WAIT, 22)} stroke={C_WAIT} strokeWidth={1.25} />
                  <text x={(x1 + x2) / 2} y={A_Q + 17} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
                    {`대기 ${wait}ms`}
                  </text>
                </g>
                <g {...tipProps(TIP_RUN)}>
                  <rect x={x2} y={A_Q} width={Math.max((QUERY_MS / T_MAX) * (X1 - X0), 4)} height={ROW_H} fill={C_Q} />
                </g>
                <text x={(x1 + x2) / 2} y={A_Q + 40} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: C_WAIT}}>
                  {`지연 ${wait + QUERY_MS}ms`}
                </text>
              </g>
            );
          })}

          <line x1={14} y1={B_TITLE - 18} x2={W - 14} y2={B_TITLE - 18} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 서버를 나눔 ---------- */}
          <text x={14} y={B_TITLE} className={s.t} style={{fontWeight: 700}}>
            색인과 질의 서버를 나눌 때
          </text>
          <Row y={B_IDX} label="색인 서버" tipText="색인 batch만 돌리는 서버입니다. 질의가 들어오지 않아서 batch를 크게 잡아도 됩니다." tipProps={tipProps} />
          {batches.map((b) => batchRect(B_IDX, b.k, true))}

          <Row y={B_Q} label="질의 서버" tipText="질의만 받는 서버입니다. batch가 작고 대기 시간이 짧아 도착한 질의를 바로 계산합니다." tipProps={tipProps} />
          {ARRIVALS.map((t) => {
            const x1 = xOf(t);
            return (
              <g key={`qb-${t}`}>
                <line x1={x1} y1={B_IDX + ROW_H + 6} x2={x1} y2={B_Q - 4} stroke={BASE} strokeWidth={1.5} markerEnd="url(#eqArrow)" pointerEvents="none" />
                <g {...tipProps(TIP_ARRIVE(t))}>
                  <rect x={x1 - 8} y={B_IDX + ROW_H + 2} width={16} height={B_Q - B_IDX - ROW_H - 4} fill="transparent" pointerEvents="all" />
                </g>
                <g {...tipProps(TIP_RUN)}>
                  <rect x={x1} y={B_Q} width={Math.max((QUERY_MS / T_MAX) * (X1 - X0), 4)} height={ROW_H} fill={C_Q} />
                </g>
                <text x={x1 + 10} y={B_Q + 17} className={s.ts} style={{fontWeight: 700, fill: C_Q}}>
                  {`지연 ${QUERY_MS}ms`}
                </text>
              </g>
            );
          })}

          {/* 시간축 */}
          <line x1={X0} y1={AXIS_Y} x2={X1} y2={AXIS_Y} stroke={MUTED} strokeWidth={1} />
          {[0, 300, 600, 900].map((t) => (
            <g key={`tk-${t}`}>
              <line x1={xOf(t)} y1={AXIS_Y} x2={xOf(t)} y2={AXIS_Y + 4} stroke={MUTED} strokeWidth={1} />
              <text x={xOf(t)} y={AXIS_Y + 17} textAnchor={t === T_MAX ? 'end' : 'middle'} className={s.ts} style={{fontVariantNumeric: 'tabular-nums'}}>
                {`${t}ms`}
              </text>
            </g>
          ))}

          <text x={W / 2} y={H - 18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            질의 지연: 섞으면 235~265ms, 나누면 15ms
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
