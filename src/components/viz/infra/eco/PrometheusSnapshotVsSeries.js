import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// ingest-api 처리 시간이 오후에 갑자기 늘어난 날, 손에 쥔 도구가 각각 무엇을 보여 주는지 비교하는 정적 그림.
// 선: Prometheus가 모아 둔 p95 처리 시간(09:00~15:00, 10분 간격). 12:10부터 오른다.
// 점선: 같은 시간의 초당 요청 수(오른쪽 눈금). 거의 그대로라 부하 때문이 아님을 보여 준다.
// 오른쪽 끝: kubectl top이 주는 "지금 한 값"과 kubectl logs가 주는 "요청 한 줄씩".
// 색: p95 선 주황(--vb), 요청 수 파랑(--va), 지금 한 점 보라(--vc).

const W = 460;
const H = 300;
const X0 = 44;
const X1 = 330;
const Y0 = 44;
const Y1 = 204;
const SURF = 'var(--ifm-background-surface-color)';
const GRID = 'var(--vgrid)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 09:00부터 10분 간격 37개 점. p95(초)와 초당 요청 수.
const P95 = [
  7.8, 8.1, 7.6, 8.4, 7.9, 8.2, 8.0, 7.7, 8.3, 8.1, 7.9, 8.6, 8.2, 8.0, 7.8, 8.3, 8.1, 8.4, 9.0, 16.5, 27.0, 36.2, 41.8, 44.0,
  45.1, 43.7, 44.6, 46.0, 45.2, 44.1, 45.8, 44.9, 46.3, 45.5, 44.8, 45.9, 45.2,
];
const RPS = [
  1.1, 1.2, 1.0, 1.1, 1.3, 1.2, 1.1, 1.2, 1.0, 1.1, 1.2, 1.3, 1.2, 1.1, 1.0, 1.2, 1.1, 1.2, 1.1, 1.2, 1.1, 1.3, 1.2, 1.1,
  1.2, 1.0, 1.1, 1.2, 1.3, 1.1, 1.2, 1.1, 1.0, 1.2, 1.1, 1.2, 1.1,
];
const N = P95.length;
const xAt = (i) => X0 + ((X1 - X0) * i) / (N - 1);
const yP = (v) => Y1 - ((Y1 - Y0) * v) / 60; // 0~60초
const yR = (v) => Y1 - ((Y1 - Y0) * v) / 3; // 0~3 req/s

export default function PrometheusSnapshotVsSeries() {
  const {tipProps, tipLayer} = useSvgTip();
  const p95Path = P95.map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yP(v).toFixed(1)}`).join(' ');
  const rpsPath = RPS.map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yR(v).toFixed(1)}`).join(' ');
  const iStart = 19; // 12:10
  const hours = ['09', '10', '11', '12', '13', '14', '15'];

  return (
    <Viz
      title="처리 시간이 오른 날, 무엇으로 원인을 좁힐 수 있나"
      caption="주황 선은 Prometheus가 30초마다 모아 둔 ingest-api의 p95 처리 시간, 파란 점선은 같은 시간의 초당 요청 수입니다. 12시 10분부터 처리 시간만 8초에서 45초로 올랐고 요청 수는 그대로라, 부하가 아니라 요청 하나하나가 느려졌다는 것까지 한눈에 보입니다. 오른쪽 끝(지금)의 kubectl top은 지금 이 순간의 CPU·메모리 한 값만, kubectl logs는 요청 한 줄씩만 보여 주므로 이런 흐름은 보이지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="09시부터 15시까지 ingest-api의 p95 처리 시간 선 그래프. 12시 10분까지 8초 안팎이다가 13시까지 45초로 올라 그대로 머문다. 초당 요청 수 점선은 1.1 안팎으로 변화가 없다. 오른쪽 끝 15시에는 kubectl top이 지금 한 값만, kubectl logs가 요청 한 줄씩만 보여 준다는 설명이 붙어 있다."
        >
          {/* 눈금 */}
          {[0, 15, 30, 45, 60].map((v) => (
            <g key={v}>
              <line x1={X0} y1={yP(v)} x2={X1} y2={yP(v)} stroke={GRID} strokeWidth={1} />
              <text x={X0 - 6} y={yP(v) + 4} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
                {v}
              </text>
            </g>
          ))}
          {[0, 1, 2, 3].map((v) => (
            <text key={v} x={X1 + 6} y={yR(v) + 4} className={s.ts} style={{fontSize: 10, fill: 'var(--va)'}}>
              {v}
            </text>
          ))}
          <text x={X0 - 6} y={Y0 - 12} textAnchor="end" className={s.ts} style={{fontSize: 10, fill: 'var(--vb)'}}>
            초
          </text>
          <text x={X1 + 4} y={Y0 - 12} className={s.ts} style={{fontSize: 10, fill: 'var(--va)'}}>
            req/s
          </text>
          {hours.map((h, k) => (
            <text key={h} x={xAt(k * 6)} y={Y1 + 16} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              {h}:00
            </text>
          ))}

          {/* 요청 수 */}
          <g {...tipProps('초당 요청 수: sum(rate(ingest_requests_total[5m]))입니다. 하루 종일 1.1 안팎이라, 처리 시간이 오른 이유가 요청이 몰려서가 아님을 알 수 있습니다.')}>
            <path d={rpsPath} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <path d={rpsPath} fill="none" stroke="var(--va)" strokeWidth={1.6} strokeDasharray="4 3" pointerEvents="none" />
          </g>

          {/* p95 */}
          <g {...tipProps('p95 처리 시간: 요청 100개 중 95번째로 빠른 요청이 걸린 시간입니다. 12:10까지 8초 안팎이다가 13:00에 45초 가까이 올라 그대로 머뭅니다. 바로 이 그래프가 Prometheus에 쌓인 시계열입니다.')}>
            <path d={p95Path} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <path d={p95Path} fill="none" stroke="var(--vb)" strokeWidth={2.2} pointerEvents="none" />
          </g>

          {/* 시작 표시 */}
          <g {...tipProps('12:10: 처리 시간이 오르기 시작한 시각입니다. 시계열이 있으면 "언제부터"를 바로 읽고, 그 시각 전후의 배포나 외부 시스템 변화를 맞춰 볼 수 있습니다.')}>
            <line x1={xAt(iStart - 1)} y1={Y0} x2={xAt(iStart - 1)} y2={Y1} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
            <rect x={xAt(iStart - 1) - 40} y={Y0 - 30} width={80} height={18} rx={4} fill={SURF} pointerEvents="all" />
            <text x={xAt(iStart - 1)} y={Y0 - 17} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              12:10부터 상승
            </text>
            <TipMark x={xAt(iStart - 1)} y={Y0 - 17} text="12:10부터 상승" size={11.5} bold dy={3} />
          </g>

          {/* 지금 한 점 */}
          <g {...tipProps('kubectl top pod: metrics-server가 가진 지금 이 순간의 CPU·메모리 값 하나입니다. 처리 시간은 없고, 지난 값도 남기지 않습니다.')}>
            <line x1={X1} y1={Y0} x2={X1} y2={Y1} stroke="var(--vc)" strokeWidth={1.4} strokeDasharray="2 3" />
            <circle cx={X1} cy={Y1} r={5.5} fill="var(--vc)" stroke={SURF} strokeWidth={2} />
          </g>

          {/* 오른쪽 설명 */}
          <g {...tipProps('kubectl top pod: metrics-server가 가진 지금 이 순간의 CPU·메모리 값 하나입니다. 처리 시간은 없고, 지난 값도 남기지 않습니다.')}>
            <rect x={352} y={52} width={102} height={58} rx={6} fill={tint('var(--vc)', 10)} stroke="var(--vc)" strokeWidth={1.3} pointerEvents="all" />
            <text x={403} y={70} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              kubectl top
            </text>
            <TipMark x={403} y={70} text="kubectl top" size={12} bold dy={3} />
            <text x={403} y={86} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              CPU 120m
            </text>
            <text x={403} y={100} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              메모리 410Mi, 지금만
            </text>
          </g>
          <g {...tipProps('kubectl logs: 요청 하나하나가 남긴 줄입니다. 느린 요청 한 건은 찾을 수 있지만, 수천 줄을 모아 "12:10부터 전체가 느려졌다"는 흐름을 읽기는 어렵습니다. 파드가 지워지면 이 줄도 같이 사라집니다.')}>
            <rect x={352} y={124} width={102} height={76} rx={6} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.3} pointerEvents="all" />
            <text x={403} y={142} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              kubectl logs
            </text>
            <TipMark x={403} y={142} text="kubectl logs" size={12} bold dy={3} />
            {['done 44.1s', 'done 46.8s', 'done 43.9s', '… 수천 줄'].map((ln, k) => (
              <text key={k} x={362} y={158 + k * 12} className={s.ts} style={{fontSize: 10, fontFamily: 'var(--ifm-font-family-monospace)'}}>
                {ln}
              </text>
            ))}
          </g>

          {/* 범례 */}
          <g>
            <line x1={X0} y1={H - 52} x2={X0 + 24} y2={H - 52} stroke="var(--vb)" strokeWidth={2.2} />
            <text x={X0 + 30} y={H - 48} className={s.ts}>
              p95 처리 시간 (왼쪽 눈금, 초)
            </text>
            <line x1={X0} y1={H - 34} x2={X0 + 24} y2={H - 34} stroke="var(--va)" strokeWidth={1.6} strokeDasharray="4 3" />
            <text x={X0 + 30} y={H - 30} className={s.ts}>
              초당 요청 수 (오른쪽 눈금)
            </text>
            <circle cx={X0 + 12} cy={H - 15} r={5} fill="var(--vc)" />
            <text x={X0 + 30} y={H - 11} className={s.ts}>
              지금(15:00): kubectl top과 logs가 보는 시점
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
