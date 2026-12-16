import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 문제 상황 그림. agent-api는 Ready까지 60초, ingest-api는 기동 3초 뒤 agent-api 연결을 확인하고 실패하면 종료한다(예제 가정).
// kubelet의 재시작 back-off: 첫 종료 뒤 곧바로, 그다음 10초, 20초, 40초 … (최대 300초).
// init 없음: 실행 0-3, 3-6, 16-19, 39-42 모두 실패. 82초에 다시 떠 성공, readiness 첫 검사(initialDelaySeconds 5)인 87초에 Ready.
// init 있음: wait-agent-api가 2초마다 확인하다 62초에 끝나고, ingest-api가 62초에 떠 67초에 Ready.

const W = 460;
const H = 236;
const X0 = 112;
const X1 = 446;
const TMAX = 100;
const x = (t) => X0 + ((X1 - X0) * t) / TMAX;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const Y_AG = 58;
const Y_NO = 112;
const Y_INIT = 168;
const Y_AXIS = 200;

const FAILS = [
  {t0: 0, t1: 3, wait: 0},
  {t0: 3, t1: 6, wait: 0},
  {t0: 16, t1: 19, wait: 10},
  {t0: 39, t1: 42, wait: 20},
  {t0: 82, t1: 100, wait: 40, last: true},
];

function RowLabel({y, text, sub, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={4} y={y - 18} width={X0 - 10} height={36} fill="none" pointerEvents="all" />
      <text x={8} y={y - 2} className={s.t} style={{fontWeight: 600, fontSize: 12}}>
        {text}
      </text>
      <TipMark x={8} y={y - 2} text={text} size={12} bold anchor="start" dy={3} />
      <text x={8} y={y + 13} className={s.ts} style={{fontSize: 10}}>
        {sub}
      </text>
    </g>
  );
}

function ReadyMark({t, y, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <circle cx={x(t)} cy={y} r={9} fill="transparent" pointerEvents="all" />
      <circle cx={x(t)} cy={y} r={5} fill="var(--vok)" stroke={SURF} strokeWidth={1.5} />
      <text x={x(t)} y={y - 12} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: 'var(--vok)', fontWeight: 600}}>
        {`Ready ${t}초`}
      </text>
    </g>
  );
}

export default function MultiContainerStartupRace() {
  const {tipProps, tipLayer} = useSvgTip();
  const bad = 'var(--vbad)';
  const ok = 'var(--vok)';
  return (
    <Viz
      title="agent-api보다 먼저 뜬 ingest-api: 재시작 네 번과 20초 지연"
      caption="가운데 줄: ingest-api가 3초 만에 종료하고, kubelet은 곧바로 한 번, 그다음 10초·20초·40초를 기다려 다시 띄웁니다. agent-api는 60초에 준비됐지만 ingest-api는 82초에야 다시 떠 87초에 Ready가 됩니다. 아래 줄: init 컨테이너가 agent-api를 기다렸다가 62초에 끝나면 ingest-api가 한 번에 떠 67초에 Ready가 됩니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가로축은 0초부터 100초다. agent-api는 0에서 60초까지 로딩하고 60초부터 Ready다. init 컨테이너 없는 ingest-api는 0~3, 3~6, 16~19, 39~42초에 떴다가 실패하고 사이사이 10, 20, 40초를 기다린 뒤 82초에 다시 떠 87초에 Ready가 된다. init 컨테이너가 있는 ingest-api는 0에서 62초까지 init 컨테이너가 agent-api를 기다리고 62초에 앱이 떠 67초에 Ready가 된다."
        >
          <g {...tipProps('60초: agent-api가 Ready가 되어 Service가 요청을 보내기 시작합니다. 이 뒤로 ingest-api의 연결 확인은 성공합니다.')}>
            <line x1={x(60)} y1={26} x2={x(60)} y2={Y_AXIS} stroke="var(--va)" strokeWidth={1.2} strokeDasharray="3 3" />
            <rect x={x(60) - 50} y={8} width={100} height={20} fill="none" pointerEvents="all" />
            <text x={x(60)} y={20} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 600, fill: 'var(--va)'}}>
              agent-api 준비 60초
            </text>
          </g>

          {/* agent-api */}
          <RowLabel y={Y_AG} text="agent-api" sub="Ready까지 60초" tipProps={tipProps} tip="agent-api: 모델과 색인 설정을 읽느라 Ready까지 60초가 걸립니다. 그 전에는 Service에 들어 있지 않아 연결하면 실패합니다." />
          <line x1={X0} y1={Y_AG} x2={X1} y2={Y_AG} stroke={LINE} />
          <g {...tipProps('0~60초: agent-api 로딩 중. 아직 요청을 받지 못합니다.')}>
            <rect x={x(0)} y={Y_AG - 9} width={x(60) - x(0)} height={18} fill={tint(MUTED, 16)} stroke={MUTED} pointerEvents="all" />
            <text x={x(30)} y={Y_AG + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              로딩
            </text>
          </g>
          <g {...tipProps('60초부터: agent-api가 요청을 받습니다.')}>
            <rect x={x(60)} y={Y_AG - 9} width={x(100) - x(60)} height={18} fill={tint(ok, 22)} stroke={ok} pointerEvents="all" />
            <text x={x(80)} y={Y_AG + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              Ready
            </text>
          </g>

          {/* ingest-api, init 없음 */}
          <RowLabel y={Y_NO} text="ingest-api" sub="init 없음" tipProps={tipProps} tip="ingest-api가 기동 3초 뒤 agent-api에 연결해 보고, 실패하면 종료하도록 만든 경우입니다. 재시작은 kubelet이 back-off를 두고 합니다." />
          <line x1={X0} y1={Y_NO} x2={X1} y2={Y_NO} stroke={LINE} />
          {FAILS.map((f, i) => f.last ? (
            <g key={f.t0}>
              <g {...tipProps(`${f.t0 - f.wait}~${f.t0}초: kubelet이 ${f.wait}초를 기다립니다. agent-api는 60초에 이미 준비됐지만 대기가 끝나야 다시 띄웁니다. STATUS는 CrashLoopBackOff.`)}>
                <line x1={x(f.t0 - f.wait)} y1={Y_NO} x2={x(f.t0)} y2={Y_NO} stroke={bad} strokeWidth={2} strokeDasharray="2 2" />
                <line x1={x(f.t0 - f.wait)} y1={Y_NO} x2={x(f.t0)} y2={Y_NO} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                <text x={x(f.t0 - f.wait / 2)} y={Y_NO + 18} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fill: bad}}>
                  {`대기 ${f.wait}초`}
                </text>
              </g>
            </g>
          ) : (
            <g key={f.t0}>
              {f.wait > 0 ? (
                <g {...tipProps(`${f.t0 - f.wait}~${f.t0}초: kubelet이 ${f.wait}초를 기다립니다. 이 동안 STATUS는 CrashLoopBackOff로 보입니다.`)}>
                  <line x1={x(f.t0 - f.wait)} y1={Y_NO} x2={x(f.t0)} y2={Y_NO} stroke={bad} strokeWidth={2} strokeDasharray="2 2" />
                  <line x1={x(f.t0 - f.wait)} y1={Y_NO} x2={x(f.t0)} y2={Y_NO} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                  <text x={x(f.t0 - f.wait / 2)} y={Y_NO + 18} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fill: bad}}>
                    {`${f.wait}초`}
                  </text>
                </g>
              ) : null}
              <g {...tipProps(`${f.t0}~${f.t1}초: ingest-api가 떠서 agent-api 연결을 확인했지만 실패해 종료합니다.${i === 0 ? ' 첫 종료라 kubelet이 곧바로 다시 띄웁니다.' : ` RESTARTS ${i}.`}`)}>
                <rect x={x(f.t0) + 0.5} y={Y_NO - 8} width={x(f.t1) - x(f.t0) - 1} height={16} fill={tint(bad, 30)} stroke={bad} pointerEvents="all" />
              </g>
            </g>
          ))}
          <text x={x(21)} y={Y_NO - 12} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fill: bad}}>
            3초 만에 종료 × 4
          </text>
          <g {...tipProps('82초: 40초 대기를 마치고 다섯 번째로 뜹니다. agent-api가 이미 준비되어 연결 확인이 성공합니다. RESTARTS는 4입니다.')}>
            <rect x={x(82)} y={Y_NO - 8} width={x(100) - x(82)} height={16} fill={tint(ok, 22)} stroke={ok} pointerEvents="all" />
          </g>
          <ReadyMark t={87} y={Y_NO} tipProps={tipProps} tip="87초: readiness probe 첫 검사(시작 5초 뒤)가 성공해 Ready. agent-api가 준비된 지 27초 뒤입니다." />

          {/* ingest-api, init 있음 */}
          <RowLabel y={Y_INIT} text="ingest-api" sub="init 컨테이너 있음" tipProps={tipProps} tip="initContainers에 wait-agent-api를 넣은 경우입니다. init 컨테이너가 0으로 끝나야 ingest-api 컨테이너가 시작됩니다." />
          <line x1={X0} y1={Y_INIT} x2={X1} y2={Y_INIT} stroke={LINE} />
          <g {...tipProps('0~62초: wait-agent-api가 2초마다 agent-api의 /health를 확인합니다. 실패해도 종료하지 않고 계속 기다리므로 재시작도 CrashLoopBackOff도 없습니다. STATUS는 Init:0/1.')}>
            <rect x={x(0)} y={Y_INIT - 8} width={x(62) - x(0)} height={16} fill={tint('var(--vc)', 20)} stroke="var(--vc)" pointerEvents="all" />
            <text x={x(31)} y={Y_INIT + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              wait-agent-api
            </text>
          </g>
          <g {...tipProps('62초: init 컨테이너가 끝나고 ingest-api 컨테이너가 한 번에 뜹니다. RESTARTS 0.')}>
            <rect x={x(62)} y={Y_INIT - 8} width={x(100) - x(62)} height={16} fill={tint(ok, 22)} stroke={ok} pointerEvents="all" />
          </g>
          <ReadyMark t={67} y={Y_INIT} tipProps={tipProps} tip="67초: readiness 첫 검사가 성공해 Ready. init이 없을 때보다 20초 빠릅니다." />

          {/* 시간축 */}
          <line x1={X0} y1={Y_AXIS} x2={X1} y2={Y_AXIS} stroke={MUTED} />
          {[0, 20, 40, 60, 80, 100].map((t) => (
            <g key={t}>
              <line x1={x(t)} y1={Y_AXIS} x2={x(t)} y2={Y_AXIS + 4} stroke={MUTED} />
              <text x={x(t)} y={Y_AXIS + 17} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {t}
              </text>
            </g>
          ))}
          <text x={X0 - 8} y={Y_AXIS + 17} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
            초
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
