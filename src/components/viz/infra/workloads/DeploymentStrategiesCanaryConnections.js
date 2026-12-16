import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// stable 4 : canary 1 로 띄운 agent-api 앞에서, 클라이언트가 연결을 쓰는 방식에 따라 canary 몫이 어떻게 달라지는지 보여 주는 정적 그림.
// 위: 요청마다 새 연결 20개 → 파드별 연결 수 [4, 5, 3, 4] + canary 4 (평균 근처의 한 예).
// 아래: ingest-api 파드 2개 × worker 4개가 keep-alive 연결 8개를 오래 씀 → 이 예에서는 8개 모두 stable, canary 0.
// 연결 배정은 무작위 결과의 한 예다. 색: stable 파랑(--va), canary 주황(--vb), 호출하는 쪽 회색.

const W = 460;
const H = 356;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const STABLE = 'var(--va)';
const CANARY = 'var(--vb)';

const POD_X = 318;
const POD_W = 130;
const POD_H = 20;
const POD_STEP = 25;
const PODS = ['stable', 'stable', 'stable', 'stable', 'canary'];

// 위 패널
const P1_TITLE = 16;
const P1_POD0 = 30; // 첫 파드 위쪽
const P1_COUNTS = [4, 5, 3, 4, 4];
const P1_NOTE = 168;
const DIV_Y = 178;
// 아래 패널
const P2_TITLE = 196;
const P2_POD0 = 208;
const P2_ASSIGN = [
  [0, 1, 1, 2], // ingest-api 파드 A의 worker 4개가 붙은 agent-api 파드 번호
  [3, 0, 2, 3], // 파드 B
];
const P2_NOTE = 348;

const podCy = (y0, i) => y0 + i * POD_STEP + POD_H / 2;

function PodBox({y0, i, label, tip}) {
  const c = PODS[i] === 'canary' ? CANARY : STABLE;
  const y = y0 + i * POD_STEP;
  return (
    <g {...tip}>
      <rect x={POD_X} y={y} width={POD_W} height={POD_H} rx={5} fill={tint(c, 16)} stroke={c} strokeWidth={1.4} pointerEvents="all" />
      <text x={POD_X + 8} y={y + 14} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
        {label}
      </text>
    </g>
  );
}

export default function DeploymentStrategiesCanaryConnections() {
  const {tipProps, tipLayer} = useSvgTip();

  // 위 패널: 클라이언트 한 곳에서 파드마다 선 하나, 굵기는 연결 수
  const c1x = 136;
  const c1y = podCy(P1_POD0, 2);

  // 아래 패널: worker 점 위치
  const boxX = 16;
  const boxW = 128;
  const boxH = 52;
  const boxY = [P2_POD0, P2_POD0 + 66];
  const workerX = () => boxX + boxW - 12;
  const workerY = (b, k) => boxY[b] + 11 + k * 10;
  const p2Count = [0, 0, 0, 0, 0];
  P2_ASSIGN.forEach((row) => row.forEach((p) => (p2Count[p] += 1)));

  return (
    <Viz
      title="같은 4 : 1이어도 클라이언트가 연결을 쓰는 방식에 따라 canary 몫이 달라진다"
      caption="Service 뒤에 agent-api 파드가 stable 4개(파랑), canary 1개(주황) 있습니다. kube-proxy는 새 연결이 생길 때 파드를 하나 고르고, 그 연결의 요청은 모두 같은 파드로 갑니다. 위: 요청마다 연결을 새로 열면 canary 몫이 20% 근처에 모입니다. 아래: keep-alive 연결 8개를 오래 쓰면 몇 개가 canary에 걸리느냐에 따라 0%에서 38%까지 흔들립니다. 연결 배정은 무작위 결과의 한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 클라이언트 하나가 연결 20개를 열어 stable 파드 넷에 4, 5, 3, 4개, canary 파드에 4개가 걸린 모습이다. 아래 그림은 ingest-api 파드 두 개의 worker 여덟 개가 keep-alive 연결을 하나씩 쥐고 있고, 여덟 개가 모두 stable 파드에 걸려 canary는 연결이 0개인 모습이다."
        >
          {/* ---------- 위: 요청마다 새 연결 ---------- */}
          <text x={12} y={P1_TITLE} className={s.t} style={{fontWeight: 700}}>
            요청마다 연결을 새로 열 때 (연결 20개)
          </text>
          {P1_COUNTS.map((n, i) => (
            <line
              key={`l1-${i}`}
              x1={c1x}
              y1={c1y}
              x2={POD_X}
              y2={podCy(P1_POD0, i)}
              stroke={PODS[i] === 'canary' ? CANARY : STABLE}
              strokeOpacity={0.7}
              strokeWidth={0.9 * n}
            />
          ))}
          <g {...tipProps('요청을 보낼 때마다 연결을 새로 여는 클라이언트입니다. 연결이 생길 때마다 kube-proxy가 다섯 파드 중 하나를 무작위로 고르므로, 연결이 많을수록 canary 몫이 1/5 = 20%에 가까워집니다.')}>
            <rect x={16} y={c1y - 22} width={120} height={44} rx={7} fill={tint(MUTED, 10)} stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={76} y={c1y - 3} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontSize: 12}}>
              짧은 연결 클라이언트
            </text>
            <TipMark x={76} y={c1y - 3} text="짧은 연결 클라이언트" size={12} dy={3} />
            <text x={76} y={c1y + 13} textAnchor="middle" className={s.ts}>
              요청 1건 = 연결 1개
            </text>
          </g>
          {PODS.map((p, i) => (
            <PodBox
              key={`p1-${i}`}
              y0={P1_POD0}
              i={i}
              label={`${p === 'canary' ? 'canary' : `stable ${i + 1}`} · 연결 ${P1_COUNTS[i]}개`}
              tip={tipProps(
                p === 'canary'
                  ? `canary 파드: 연결 20개 중 ${P1_COUNTS[i]}개를 받았습니다. 이번에는 정확히 20%이지만, 무작위라 다음에는 3개나 5개일 수도 있습니다.`
                  : `stable 파드 ${i + 1}: 연결 ${P1_COUNTS[i]}개를 받았습니다. 평균은 20 × 1/5 = 4개입니다.`
              )}
            />
          ))}
          <g {...tipProps('canary 연결 4개 ÷ 전체 20개 = 20%입니다. 연결 수가 많을수록 이 값이 replicas 비율 1/5에 가까워집니다.')}>
            <rect x={W / 2 - 120} y={P1_NOTE - 13} width={240} height={18} fill="none" pointerEvents="all" />
            <text x={W / 2} y={P1_NOTE} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              canary 몫 4 / 20 = 20%
            </text>
            <TipMark x={W / 2} y={P1_NOTE} text="canary 몫 4 / 20 = 20%" size={12.5} bold dy={3} />
          </g>

          <line x1={12} y1={DIV_Y} x2={W - 12} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: keep-alive 연결 8개 ---------- */}
          <text x={12} y={P2_TITLE} className={s.t} style={{fontWeight: 700}}>
            keep-alive 연결 8개를 오래 쓸 때
          </text>
          {P2_ASSIGN.map((row, b) =>
            row.map((p, k) => (
              <line
                key={`l2-${b}-${k}`}
                x1={workerX(k)}
                y1={workerY(b, k)}
                x2={POD_X}
                y2={podCy(P2_POD0, p)}
                stroke={STABLE}
                strokeOpacity={0.55}
                strokeWidth={1.4}
              />
            ))
          )}
          {[0, 1].map((b) => (
            <g key={`ia-${b}`}>
              <g {...tipProps(`ingest-api 파드 ${b === 0 ? 'A' : 'B'}: gunicorn worker 4개가 각자 agent-api로 가는 keep-alive 연결을 하나씩 쥐고 계속 다시 씁니다. 연결이 처음 생길 때 한 번만 파드를 고르고, 그 뒤 요청은 모두 같은 파드로 갑니다.`)}>
                <rect x={boxX} y={boxY[b]} width={boxW} height={boxH} rx={7} fill={tint(MUTED, 10)} stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
                <text x={boxX + 10} y={boxY[b] + 22} className={s.t} style={{fontWeight: 700, fontSize: 12}}>
                  ingest-api {b === 0 ? 'A' : 'B'}
                </text>
                <TipMark x={boxX + 10} y={boxY[b] + 22} text={`ingest-api ${b === 0 ? 'A' : 'B'}`} size={12} bold anchor="start" dy={3} />
                <text x={boxX + 10} y={boxY[b] + 38} className={s.ts}>
                  worker 4개
                </text>
              </g>
              {[0, 1, 2, 3].map((k) => (
                <circle key={k} cx={workerX(k)} cy={workerY(b, k)} r={3.5} fill={MUTED} pointerEvents="none" />
              ))}
            </g>
          ))}
          {PODS.map((p, i) => (
            <PodBox
              key={`p2-${i}`}
              y0={P2_POD0}
              i={i}
              label={`${p === 'canary' ? 'canary' : `stable ${i + 1}`} · 연결 ${p2Count[i]}개`}
              tip={tipProps(
                p === 'canary'
                  ? 'canary 파드: 이번 배정에서는 연결이 하나도 걸리지 않아 요청을 0건 받습니다. 연결 하나가 stable로 갈 확률이 4/5이므로 8개 모두 stable일 확률은 0.8⁸ ≈ 17%입니다. 연결이 끊겨 다시 맺어질 때까지 이 상태가 이어집니다.'
                  : `stable 파드 ${i + 1}: keep-alive 연결 ${p2Count[i]}개가 붙어 있습니다.`
              )}
            />
          ))}
          <g {...tipProps('연결이 8개뿐이면 canary에 걸리는 연결 수가 0개(약 17%), 1개(약 34%), 2개(약 29%), 3개 이상(약 20%)으로 크게 흔들립니다. 몫으로는 0%, 12.5%, 25%, 37.5% 이상입니다.')}>
            <rect x={W / 2 - 150} y={P2_NOTE - 13} width={300} height={18} fill="none" pointerEvents="all" />
            <text x={W / 2} y={P2_NOTE} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5, fill: 'var(--vbad)'}}>
              canary 몫 0 / 8 = 0% (이렇게 될 확률 약 17%)
            </text>
            <TipMark x={W / 2} y={P2_NOTE} text="canary 몫 0 / 8 = 0% (이렇게 될 확률 약 17%)" size={12.5} bold dy={3} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
