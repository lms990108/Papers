import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// limits를 넘을 때 CPU와 메모리가 어떻게 다르게 반응하는지 두 칸으로 보여 주는 정적 그림.
// 위: CPU 200ms가 필요한 단일 스레드 일. limits 없음이면 200ms, limits 500m이면 100ms마다 50ms만 돌아 400ms.
// 아래: 메모리 limits 1280Mi인 ingest-api. 사용량이 7분에 1280Mi를 넘어 OOMKilled, 컨테이너가 다시 떠 450Mi에서 시작.
// 색: 실행 파랑(--va), 대기(throttled) 회색, 메모리 선 보라(--vc), limits 빨강(--vbad), requests 파랑 점선.
// 좌표: viewBox 460 x 336. 위 칸 y 0~150, 구분선 y 160, 아래 칸 y 170부터.

const W = 460;
const H = 336;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 위 칸: 0~400ms
const CX0 = 112;
const CX1 = 428;
const cx = (ms) => CX0 + ((CX1 - CX0) * ms) / 400;
const ROW1 = 46;
const ROW2 = 86;
const ROW_H = 22;
const CAXIS = 128;

// 아래 칸: 0~10분, 0~1600Mi
const MX0 = 112;
const MX1 = 444;
const mx = (min) => MX0 + ((MX1 - MX0) * min) / 10;
const MY0 = 306; // 0Mi
const MTOP = 206; // 1600Mi
const my = (mi) => MY0 - ((MY0 - MTOP) * mi) / 1600;

const BEFORE = [
  [0, 650],
  [2, 700],
  [4, 900],
  [6, 1150],
  [7, 1280],
];
const AFTER = [
  [7.3, 450],
  [8.5, 560],
  [10, 690],
];
const pts = (arr) => arr.map(([t, v]) => `${mx(t)},${my(v)}`).join(' ');

export default function ResourcesLimitEffects() {
  const {tipProps, tipLayer} = useSvgTip();
  const slices = Array.from({length: 8}, (_, i) => ({t0: i * 50, run: i % 2 === 0}));

  return (
    <Viz
      title="limits를 넘으려 할 때: CPU는 기다리고 메모리는 끝난다"
      caption="위: CPU 시간이 200ms 필요한 단일 스레드 일입니다. limits가 없으면 200ms에 끝나지만, limits 500m이면 100ms마다 50ms만 돌고 나머지는 기다려(throttling) 400ms 걸립니다. 아래: 메모리 limits 1280Mi인 ingest-api입니다. 큰 첨부 요청이 겹쳐 사용량이 1280Mi를 넘는 순간 컨테이너가 OOMKilled로 끝나고 같은 파드 안에서 다시 뜹니다. 시각과 사용량은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 CPU 일 하나가 limits가 없을 때 200밀리초에 끝나고, limits 500m일 때 50밀리초 실행과 50밀리초 대기를 번갈아 400밀리초에 끝나는 모습이다. 아래 그림은 메모리 사용량이 650Mi에서 올라 7분에 limits 1280Mi에 접근해 OOMKilled로 끝난 뒤 450Mi에서 다시 시작하는 선 그래프다."
        >
          {/* ---------- 위: CPU ---------- */}
          <text x={12} y={20} className={s.t} style={{fontWeight: 700}}>
            CPU: limits 500m = 100ms마다 50ms만 실행
          </text>

          {[100, 200, 300].map((ms) => (
            <line key={ms} x1={cx(ms)} y1={ROW1 - 6} x2={cx(ms)} y2={CAXIS} stroke={LINE} strokeWidth={1} strokeDasharray="3 3" />
          ))}

          <g {...tipProps('limits가 없으면 다른 파드와 다투지 않는 한 CPU를 쉬지 않고 써서 200ms에 끝납니다.')}>
            <text x={CX0 - 8} y={ROW1 + 15} textAnchor="end" className={s.ts} style={{fontWeight: 600}}>
              limits 없음
            </text>
            <rect x={cx(0)} y={ROW1} width={cx(200) - cx(0)} height={ROW_H} rx={3} fill={tint('var(--va)', 45)} stroke="var(--va)" strokeWidth={1.2} pointerEvents="all" />
            <text x={cx(200) + 6} y={ROW1 + 15} className={s.ts}>
              200ms에 끝
            </text>
          </g>

          <text x={CX0 - 8} y={ROW2 + 15} textAnchor="end" className={s.ts} style={{fontWeight: 600}}>
            limits 500m
          </text>
          {slices.map((sl) => (
            <g
              key={sl.t0}
              {...tipProps(
                sl.run
                  ? `${sl.t0}~${sl.t0 + 50}ms: 이번 100ms 주기의 몫 50ms를 씁니다.`
                  : `${sl.t0}~${sl.t0 + 50}ms: 이번 주기 몫을 다 써서 다음 주기가 올 때까지 멈춰 있습니다. 이것이 CPU throttling입니다.`
              )}
            >
              <rect
                x={cx(sl.t0)}
                y={ROW2}
                width={cx(sl.t0 + 50) - cx(sl.t0)}
                height={ROW_H}
                fill={sl.run ? tint('var(--va)', 45) : tint(MUTED, 12)}
                stroke={sl.run ? 'var(--va)' : MUTED}
                strokeWidth={1}
                strokeDasharray={sl.run ? undefined : '3 2'}
                pointerEvents="all"
              />
            </g>
          ))}
          <text x={cx(25)} y={ROW2 + 15} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
            실행
          </text>
          <text x={cx(75)} y={ROW2 + 15} textAnchor="middle" className={s.ts}>
            대기
          </text>
          <text x={cx(400) - 2} y={ROW2 - 5} textAnchor="end" className={s.ts}>
            400ms에 끝
          </text>

          <line x1={CX0} y1={CAXIS} x2={CX1} y2={CAXIS} stroke={MUTED} strokeWidth={1} />
          {[0, 100, 200, 300, 400].map((ms) => (
            <text key={ms} x={cx(ms)} y={CAXIS + 14} textAnchor="middle" className={s.ts}>
              {ms}ms
            </text>
          ))}

          <line x1={12} y1={160} x2={W - 12} y2={160} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 메모리 ---------- */}
          <text x={12} y={184} className={s.t} style={{fontWeight: 700}}>
            메모리: limits 1280Mi를 넘으면 OOMKilled
          </text>

          {/* limits, requests 선 */}
          <g {...tipProps('limits 1280Mi: 이 컨테이너가 쓸 수 있는 메모리 상한입니다. 넘으면 커널의 OOM killer가 컨테이너 프로세스를 끝냅니다.')}>
            <line x1={MX0} y1={my(1280)} x2={MX1} y2={my(1280)} stroke="var(--vbad)" strokeWidth={1.5} strokeDasharray="5 4" />
            <line x1={MX0} y1={my(1280)} x2={MX1} y2={my(1280)} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={MX0 - 8} y={my(1280) + 4} textAnchor="end" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              limits 1280Mi
            </text>
          </g>
          <g {...tipProps('requests 768Mi: 스케줄러가 자리를 잡을 때 쓴 값입니다. 사용량이 이보다 많아도 되지만, 그동안 노드 메모리 압박이 오면 축출 순서의 앞쪽에 섭니다.')}>
            <line x1={MX0} y1={my(768)} x2={MX1} y2={my(768)} stroke="var(--va)" strokeWidth={1.2} strokeDasharray="2 4" />
            <line x1={MX0} y1={my(768)} x2={MX1} y2={my(768)} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={MX0 - 8} y={my(768) + 4} textAnchor="end" className={s.ts} style={{fill: 'var(--va)', fontWeight: 600}}>
              requests 768Mi
            </text>
          </g>

          {/* 사용량 선 */}
          <g {...tipProps('0~7분: 큰 첨부를 처리하는 요청이 하나둘 겹치면서 사용량이 650Mi에서 1280Mi까지 오릅니다.')}>
            <polyline points={pts(BEFORE)} fill="none" stroke="var(--vc)" strokeWidth={2.2} />
            <polyline points={pts(BEFORE)} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          <line x1={mx(7)} y1={my(1280)} x2={mx(7)} y2={MY0} stroke="var(--vc)" strokeWidth={1.2} strokeDasharray="2 3" />
          <g {...tipProps('7.3분 이후: kubelet이 컨테이너를 다시 띄웠습니다. 파드 이름과 IP는 그대로이고 RESTARTS가 1 늘었습니다. 처리 중이던 요청은 모두 끊겼고 메모리는 앱을 다시 불러온 450Mi에서 시작합니다.')}>
            <polyline points={pts(AFTER)} fill="none" stroke="var(--vc)" strokeWidth={2.2} />
            <polyline points={pts(AFTER)} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={mx(8.6)} y={my(560) + 18} textAnchor="middle" className={s.ts}>
              재시작 후
            </text>
          </g>

          {/* OOMKilled 표시 */}
          <g {...tipProps('7분: 사용량이 limits에 도달하는 순간 커널이 컨테이너를 끝냅니다. describe pod의 Last State에 Reason OOMKilled, Exit Code 137(128 + SIGKILL 9)이 남습니다.')}>
            <circle cx={mx(7)} cy={my(1280)} r={10} fill="transparent" pointerEvents="all" />
            <g stroke="var(--vbad)" strokeWidth={2.6} strokeLinecap="round">
              <line x1={mx(7) - 6} y1={my(1280) - 6} x2={mx(7) + 6} y2={my(1280) + 6} />
              <line x1={mx(7) + 6} y1={my(1280) - 6} x2={mx(7) - 6} y2={my(1280) + 6} />
            </g>
            <text x={mx(7)} y={my(1280) - 12} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              OOMKilled (137)
            </text>
            <TipMark x={mx(7)} y={my(1280) - 12} text="OOMKilled (137)" size={11.5} bold />
          </g>

          {/* 시간축 */}
          <line x1={MX0} y1={MY0} x2={MX1} y2={MY0} stroke={MUTED} strokeWidth={1} />
          {[0, 2, 4, 6, 8, 10].map((t) => (
            <text key={t} x={mx(t)} y={MY0 + 14} textAnchor="middle" className={s.ts}>
              {t}분
            </text>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
