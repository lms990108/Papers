import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 시간축 위에 readiness·liveness 검사 시점과 결과를 찍는 정적 그림.
// 예제 값: readiness initialDelaySeconds 5 / periodSeconds 10, liveness initialDelaySeconds 30 / periodSeconds 30,
// 공통 기본값 timeoutSeconds 1, failureThreshold 3.
// 줄거리: 0~20초 설정 로딩, 20~100초 정상, 100초에 워커 6자리가 모두 1200초 요청으로 참, 180초 liveness 세 번째 실패로 재시작.
// 검사 시점은 문서의 정의대로 initialDelaySeconds + periodSeconds × n 으로 그린 이상적인 값이다.
// 색: 성공 초록(--vok), 실패 빨강(--vbad), Service 연결 파랑(--va), 바쁜 구간 주황(--vb).

const W = 460;
const H = 262;
const X0 = 98; // 0초
const X1 = 446; // 210초
const TMAX = 210;
const x = (t) => X0 + ((X1 - X0) * t) / TMAX;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const Y_APP = 66;
const Y_READY = 108;
const Y_SVC = 146;
const Y_LIVE = 190;
const Y_AXIS = 226;

const APP = [
  {t0: 0, t1: 20, label: '기동', color: MUTED, tip: '0~20초: gunicorn이 뜨고 앱이 config.xml을 읽는 중입니다. 아직 요청을 받을 수 없습니다.'},
  {t0: 20, t1: 100, label: '정상', color: 'var(--vok)', tip: '20~100초: 요청을 받고 /health에도 바로 답합니다. 이 사이에 1200초짜리 요청이 하나둘 들어와 스레드를 차지해 갑니다.'},
  {t0: 100, t1: 180, label: '6자리 모두 바쁨', color: 'var(--vb)', tip: '100초: 여섯 번째 1200초 요청이 들어와 워커 2개 × 스레드 3개가 모두 찼습니다. 프로세스는 멀쩡하지만 /health를 실행할 스레드가 없습니다.'},
  {t0: 180, t1: 210, label: '종료', color: 'var(--vbad)', tip: '180초: liveness가 세 번 연속 실패해 kubelet이 컨테이너에 SIGTERM을 보냅니다. 기본 유예 30초 안에 끝나지 않으면 SIGKILL로 끝냅니다. 처리 중이던 요청 6개는 모두 끊깁니다.'},
];

const READY_T = Array.from({length: 18}, (_, i) => 5 + i * 10); // 5, 15, ..., 175
const readyOk = (t) => t > 20 && t < 100;
const LIVE_T = [30, 60, 90, 120, 150, 180];
const liveOk = (t) => t < 100;

function Mark({cx, cy, ok, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <circle cx={cx} cy={cy} r={8} fill="transparent" pointerEvents="all" />
      {ok ? (
        <circle cx={cx} cy={cy} r={5} fill="var(--vok)" />
      ) : (
        <g stroke="var(--vbad)" strokeWidth={2.2} strokeLinecap="round">
          <line x1={cx - 4.5} y1={cy - 4.5} x2={cx + 4.5} y2={cy + 4.5} />
          <line x1={cx - 4.5} y1={cy + 4.5} x2={cx + 4.5} y2={cy - 4.5} />
        </g>
      )}
    </g>
  );
}

function RowLabel({y, text, sub, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={4} y={y - 16} width={X0 - 12} height={32} fill="none" pointerEvents="all" />
      <text x={8} y={sub ? y - 2 : y + 4} className={s.t} style={{fontWeight: 600, fontSize: 12.5}}>
        {text}
      </text>
      <TipMark x={8} y={sub ? y - 2 : y + 4} text={text} size={12.5} bold anchor="start" dy={3} />
      {sub ? (
        <text x={8} y={y + 12} className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

export default function ProbeTimeline() {
  const {tipProps, tipLayer} = useSvgTip();
  let liveFail = 0;
  let readyFail = 0;

  return (
    <Viz
      title="검사 시점과 결과: 기동부터 재시작까지 210초"
      caption="동그라미는 성공, ×는 실패입니다. readiness는 5초부터 10초마다, liveness는 30초부터 30초마다 검사합니다. 100초에 스레드 6자리가 다 차자 readiness는 세 번째 실패(125초)에서 파드를 Service에서 빼고, liveness는 세 번째 실패(180초)에서 컨테이너를 재시작합니다. 검사 시각은 설정값대로 그린 값이고 실제로는 몇 초씩 밀릴 수 있습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가로축은 0초부터 210초까지의 시간이다. 앱 상태는 0에서 20초 기동, 20에서 100초 정상, 100에서 180초 여섯 자리 모두 바쁨, 180초부터 종료다. readiness 검사는 5초와 15초에 실패, 25초부터 95초까지 성공, 105초부터 175초까지 실패한다. Service 연결은 25초부터 125초까지다. liveness 검사는 30, 60, 90초에 성공하고 120, 150, 180초에 실패해 180초에 재시작된다."
        >
          {/* 세로 기준선: 100초, 180초 */}
          <g {...tipProps('100초: 여섯 번째 1200초 요청이 들어와 스레드가 모두 찼습니다. 이 뒤로 /health는 1초(timeoutSeconds) 안에 답하지 못해 실패합니다.')}>
            <line x1={x(100)} y1={30} x2={x(100)} y2={Y_AXIS} stroke="var(--vb)" strokeWidth={1.2} strokeDasharray="3 3" />
            <rect x={x(100) - 52} y={8} width={104} height={20} fill="none" pointerEvents="all" />
            <text x={x(100)} y={22} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
              100초 자리가 다 참
            </text>
          </g>
          <g {...tipProps('180초: liveness가 120초, 150초, 180초 세 번 연속 실패했습니다(failureThreshold 3). kubelet이 컨테이너를 재시작합니다. 멈춘 지 80초 뒤입니다.')}>
            <line x1={x(180)} y1={30} x2={x(180)} y2={Y_AXIS} stroke="var(--vbad)" strokeWidth={1.2} strokeDasharray="3 3" />
            <rect x={x(180) - 44} y={8} width={88} height={20} fill="none" pointerEvents="all" />
            <text x={x(180)} y={22} textAnchor="middle" className={s.ts} style={{fontWeight: 600, fill: 'var(--vbad)'}}>
              180초 재시작
            </text>
          </g>

          {/* 앱 상태 */}
          <RowLabel y={Y_APP} text="앱 상태" tipProps={tipProps} tip="컨테이너 안에서 실제로 일어나는 일입니다. 쿠버네티스는 이 줄을 직접 보지 못하고 아래 검사 결과로만 짐작합니다." />
          {APP.map((a) => (
            <g key={a.t0} {...tipProps(a.tip)}>
              <rect x={x(a.t0)} y={Y_APP - 11} width={x(a.t1) - x(a.t0)} height={22} fill={tint(a.color, 26)} stroke={a.color} strokeWidth={1} pointerEvents="all" />
              <text x={(x(a.t0) + x(a.t1)) / 2} y={Y_APP + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {a.label}
              </text>
            </g>
          ))}

          {/* readiness */}
          <RowLabel
            y={Y_READY}
            text="readiness"
            sub="5초부터 10초마다"
            tipProps={tipProps}
            tip="readinessProbe: initialDelaySeconds 5, periodSeconds 10. 실패해도 재시작하지 않고 Service 대상에서만 뺍니다."
          />
          <line x1={X0} y1={Y_READY} x2={X1} y2={Y_READY} stroke={LINE} />
          {READY_T.map((t) => {
            const ok = readyOk(t);
            readyFail = ok ? 0 : readyFail + 1;
            let tip;
            if (t < 20) tip = `readiness ${t}초: 앱이 아직 설정을 읽는 중이라 실패. 처음부터 Ready가 아니었으므로 Service에 넣지 않은 채로 둡니다. 재시작하지 않습니다.`;
            else if (ok) tip = `readiness ${t}초: /health가 200으로 답해 성공.${t === 25 ? ' 첫 성공이라 이때 Ready가 되어 Service가 요청을 보내기 시작합니다.' : ''}`;
            else
              tip = `readiness ${t}초: /health가 1초 안에 답하지 못해 실패(연속 ${readyFail}번째).${
                readyFail === 3 ? ' 세 번째 연속 실패라 Ready가 false가 되고 Service 대상에서 빠집니다.' : readyFail > 3 ? ' 이미 Service에서 빠진 상태이고 검사는 계속합니다.' : ''
              }`;
            return <Mark key={t} cx={x(t)} cy={Y_READY} ok={ok} tip={tip} tipProps={tipProps} />;
          })}

          {/* Service 연결 */}
          <RowLabel y={Y_SVC} text="Service 연결" tipProps={tipProps} tip="이 파드가 Service의 요청 대상(EndpointSlice)에 들어 있는 구간입니다. readiness 결과가 정합니다." />
          <rect x={x(0)} y={Y_SVC - 7} width={x(25) - x(0)} height={14} fill={tint(MUTED, 12)} stroke={LINE} />
          <g {...tipProps('25초~125초: Ready 상태라 Service가 이 파드로 요청을 보냅니다. 첫 readiness 성공(25초)에 들어가고, 세 번째 연속 실패(125초)에 빠집니다.')}>
            <rect x={x(25)} y={Y_SVC - 7} width={x(125) - x(25)} height={14} fill={tint('var(--va)', 45)} stroke="var(--va)" pointerEvents="all" />
            <text x={(x(25) + x(125)) / 2} y={Y_SVC + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              요청 받음
            </text>
          </g>
          <g {...tipProps('125초부터: Service 대상에서 빠졌습니다. 새 요청은 이 파드로 오지 않습니다. 파드가 하나뿐이면 받을 파드가 없어 새 요청이 바로 실패합니다. 처리 중이던 요청은 계속 돕니다.')}>
            <rect x={x(125)} y={Y_SVC - 7} width={x(210) - x(125)} height={14} fill={tint(MUTED, 12)} stroke={LINE} pointerEvents="all" />
            <text x={(x(125) + x(210)) / 2} y={Y_SVC + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              빠짐
            </text>
          </g>

          {/* liveness */}
          <RowLabel
            y={Y_LIVE}
            text="liveness"
            sub="30초부터 30초마다"
            tipProps={tipProps}
            tip="livenessProbe: initialDelaySeconds 30, periodSeconds 30. failureThreshold(기본 3)번 연속 실패하면 컨테이너를 재시작합니다."
          />
          <line x1={X0} y1={Y_LIVE} x2={X1} y2={Y_LIVE} stroke={LINE} />
          <g {...tipProps('0~30초: initialDelaySeconds 30 동안은 liveness 검사를 하지 않습니다. 앱이 20초 걸려 뜨므로 이 대기가 없으면 기동 중에 실패가 쌓일 수 있습니다.')}>
            <rect x={x(0)} y={Y_LIVE - 6} width={x(30) - x(0) - 9} height={12} fill={tint(MUTED, 10)} stroke={LINE} strokeDasharray="2 2" pointerEvents="all" />
          </g>
          {LIVE_T.map((t) => {
            const ok = liveOk(t);
            liveFail = ok ? 0 : liveFail + 1;
            const tip = ok
              ? `liveness ${t}초: /health가 답해 성공. 아무 일도 일어나지 않습니다.`
              : `liveness ${t}초: 1초 안에 답이 없어 실패(연속 ${liveFail}번째).${liveFail === 3 ? ' 세 번째라 kubelet이 컨테이너를 재시작합니다.' : ' 아직 재시작하지 않습니다.'}`;
            return (
              <g key={t}>
                <Mark cx={x(t)} cy={Y_LIVE} ok={ok} tip={tip} tipProps={tipProps} />
                {!ok ? (
                  <text x={x(t)} y={Y_LIVE + 22} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
                    {liveFail}
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* 시간축 */}
          <line x1={X0} y1={Y_AXIS} x2={X1} y2={Y_AXIS} stroke={MUTED} />
          {[0, 30, 60, 90, 120, 150, 180, 210].map((t) => (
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
