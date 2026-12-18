import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// acks 0 / 1 / all에서 프로듀서가 성공 응답을 받는 시점과, 그 뒤 리더가 죽으면 메시지를 잃을 수 있는 구간을 비교하는 정적 그림.
// 가로는 시간 순서(간격은 실제 비율이 아님): ① 프로듀서가 보냄 → ② 리더가 로그에 씀 → ③ ISR 팔로워가 복사.
// 초록 표시는 성공 응답 시점, 빨간 띠는 "응답은 받았지만 아직 복사가 끝나지 않은" 구간.
// 좌표: viewBox 460 x 276.

const W = 460;
const H = 276;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const T = [170, 282, 398]; // ① 보냄, ② 리더 씀, ③ 팔로워 복사
const STEP_LABEL = ['① 보냄', '② 리더가 씀', '③ 팔로워 복사'];
const STEP_TIP = [
  '① 프로듀서가 batch를 리더 브로커에 보냅니다.',
  '② 리더가 자기 로그(OS 페이지 캐시)에 씁니다. 이 순간에는 리더 한 대에만 있습니다.',
  '③ ISR에 든 팔로워들이 리더에게서 복사해 갑니다. 이제 여러 브로커에 있습니다.',
];

const ROWS = [
  {
    name: 'acks=0',
    sub: '응답을 기다리지 않음',
    at: 0,
    risk: [0, 2],
    riskText: '리더가 받았는지도 모름',
    tip: 'acks=0: 프로듀서는 보내는 즉시 성공으로 칩니다. 리더가 받지 못했거나 받은 직후 죽어도 알 길이 없습니다.',
  },
  {
    name: 'acks=1',
    sub: '리더만 쓰면 응답',
    at: 1,
    risk: [1, 2],
    riskText: '응답 뒤 리더가 죽으면 유실',
    tip: 'acks=1: 리더가 자기 로그에 쓰자마자 성공을 답합니다. 팔로워가 복사하기 전에 리더가 죽으면 새 리더에는 이 메시지가 없고, 프로듀서는 성공을 받았으니 다시 보내지 않습니다.',
  },
  {
    name: 'acks=all',
    sub: 'ISR 모두 받으면 응답',
    at: 2,
    risk: null,
    riskText: '',
    tip: 'acks=all: ISR에 든 복제본이 모두 받은 뒤 성공을 답합니다. 응답을 받은 메시지는 ISR의 어느 브로커가 리더를 이어받아도 남아 있습니다. min.insync.replicas와 함께 써야 ISR이 리더 하나로 줄었을 때도 보호됩니다.',
  },
];

const ROW_Y0 = 98;
const ROW_STEP = 66;
const LINE_X0 = 150;
const LINE_X1 = 440;

export default function ProducerAcksTimeline() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="acks 설정별 성공 응답 시점과 잃을 수 있는 구간"
      caption="초록 표시가 프로듀서가 성공 응답을 받는 시점이고, 빨간 띠는 응답은 받았지만 아직 여러 브로커에 복사되지 않은 구간입니다. 이 구간에 리더가 죽으면 성공이라고 들은 메시지가 사라집니다. 가로는 순서만 나타내며 간격은 실제 시간 비율이 아닙니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 줄의 시간 순서 그림이다. 각 줄은 프로듀서가 보냄, 리더가 씀, 팔로워 복사 세 단계로 이뤄진다. acks=0은 보내는 순간 성공으로 치고 세 단계 내내 유실 위험이 있다. acks=1은 리더가 쓴 순간 응답하고 팔로워 복사까지 유실 위험이 있다. acks=all은 팔로워 복사가 끝난 뒤 응답해 유실 위험 구간이 없다."
        >
          {/* 단계 머리글과 세로 안내선 */}
          {T.map((x, i) => (
            <g key={`h-${i}`} {...tipProps(STEP_TIP[i])}>
              <rect x={x - 46} y={26} width={92} height={20} fill="none" pointerEvents="all" />
              <text x={x} y={40} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontSize: 12}}>
                {STEP_LABEL[i]}
              </text>
              <TipMark x={x} y={40} text={STEP_LABEL[i]} size={12} bold dy={3} />
              <line x1={x} y1={50} x2={x} y2={ROW_Y0 + ROW_STEP * 2 + 26} stroke={LINE} strokeDasharray="3 3" />
            </g>
          ))}

          {ROWS.map((r, k) => {
            const y = ROW_Y0 + k * ROW_STEP;
            const ax = T[r.at];
            return (
              <g key={r.name}>
                <g {...tipProps(r.tip)}>
                  <rect x={8} y={y - 18} width={134} height={38} fill="none" pointerEvents="all" />
                  <text x={14} y={y - 2} className={s.t} style={{fontWeight: 700}}>
                    {r.name}
                  </text>
                  <TipMark x={14} y={y - 2} text={r.name} bold anchor="start" dy={3} />
                  <text x={14} y={y + 14} className={s.ts} style={{fontSize: 10.5}}>
                    {r.sub}
                  </text>
                </g>

                <line x1={LINE_X0} y1={y} x2={LINE_X1} y2={y} stroke={MUTED} strokeWidth={1.4} />

                {r.risk ? (
                  <g {...tipProps(`${r.name}에서 위험한 구간입니다. 프로듀서는 이미 성공 응답을 받았지만 메시지가 아직 여러 브로커에 복사되지 않았습니다. 이때 리더가 죽으면 메시지가 사라지고, 프로듀서는 다시 보내지 않습니다.`)}>
                    <rect x={T[r.risk[0]]} y={y - 7} width={T[r.risk[1]] - T[r.risk[0]]} height={14} rx={3} fill={tint(BAD, 30)} stroke={BAD} strokeWidth={1} pointerEvents="all" />
                    <text x={(T[r.risk[0]] + T[r.risk[1]]) / 2} y={y - 13} textAnchor="middle" className={s.ts} style={{fill: BAD, fontSize: 10.5, fontWeight: 600}}>
                      {r.riskText}
                    </text>
                  </g>
                ) : (
                  <g {...tipProps('acks=all은 복사가 끝난 뒤 응답하므로 응답을 받은 메시지가 사라지는 구간이 없습니다. 대신 응답이 그만큼 늦습니다.')}>
                    <rect x={T[0]} y={y - 22} width={T[2] - T[0]} height={16} fill="none" pointerEvents="all" />
                    <text x={(T[0] + T[2]) / 2} y={y - 10} textAnchor="middle" className={s.ts} style={{fill: OK, fontSize: 10.5, fontWeight: 600}}>
                      응답 받은 메시지는 남음 (대신 응답이 늦음)
                    </text>
                  </g>
                )}

                {T.map((x, i) => (
                  <circle key={i} cx={x} cy={y} r={4} fill={SURF} stroke={MUTED} strokeWidth={1.4} />
                ))}

                <g {...tipProps(`${r.name}의 성공 응답 시점입니다. delivery callback이 성공으로 불리는 때이기도 합니다.`)}>
                  <line x1={ax} y1={y + 4} x2={ax} y2={y + 14} stroke={OK} strokeWidth={2} />
                  <rect x={ax - 30} y={y + 14} width={60} height={17} rx={8} fill={tint(OK, 18)} stroke={OK} strokeWidth={1.2} pointerEvents="all" />
                  <text x={ax} y={y + 26.5} textAnchor="middle" className={s.ts} style={{fill: OK, fontSize: 10, fontWeight: 700}}>
                    성공 응답
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
