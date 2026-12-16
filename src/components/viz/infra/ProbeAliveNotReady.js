import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 프로세스는 살아 있는데 요청을 받지 못하는 두 장면(기동 중 설정 로딩, 워커가 모두 막힘)을 나란히 보이는 정적 그림.
// 두 장면 모두 kubectl은 Running 1/1로 보이고 Service는 요청을 계속 보낸다.
// 색: 파드 상태 표시는 초록(--vok), 막힌 자리와 실패는 주황(--vb)·빨강(--vbad), Service는 파랑(--va).
// 좌표: viewBox 460 x 420. 위 패널 y 0~200, 구분선 y 208, 아래 패널 y 214부터.

const W = 460;
const H = 420;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SVC_X = 14;
const SVC_W = 100;
const POD_X = 150;
const POD_W = 296;

function Panel({y0, title, tipProps, children, result, resultTip}) {
  const cy = y0 + 104;
  return (
    <g>
      <text x={W / 2} y={y0 + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {title}
      </text>

      {/* Service */}
      <g
        {...tipProps(
          'Service ingest-api: 파드 앞에 놓인 고정 주소입니다. readinessProbe가 없으면 컨테이너가 시작되자마자 이 파드를 요청 대상에 넣고, 앱이 실제로 답할 수 있는지는 묻지 않습니다.'
        )}
      >
        <rect x={SVC_X} y={cy - 22} width={SVC_W} height={44} rx={7} fill={tint('var(--va)', 14)} stroke="var(--va)" strokeWidth={1.5} pointerEvents="all" />
        <text x={SVC_X + SVC_W / 2} y={cy - 4} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
          Service
        </text>
        <TipMark x={SVC_X + SVC_W / 2} y={cy - 4} text="Service" bold dy={3} />
        <text x={SVC_X + SVC_W / 2} y={cy + 13} textAnchor="middle" className={s.ts}>
          ingest-api
        </text>
      </g>

      {/* 요청 화살표 */}
      <line x1={SVC_X + SVC_W} y1={cy} x2={POD_X - 4} y2={cy} stroke="var(--va)" strokeWidth={1.8} markerEnd="url(#probe-alive-arrow)" />
      <text x={(SVC_X + SVC_W + POD_X) / 2} y={cy - 8} textAnchor="middle" className={s.ts}>
        새 요청
      </text>

      {/* 결과 */}
      <g {...tipProps(resultTip)}>
        <rect x={SVC_X} y={cy + 34} width={SVC_W + 30} height={38} fill="none" pointerEvents="all" />
        <text x={SVC_X + 2} y={cy + 50} className={s.t} style={{fill: 'var(--vbad)', fontWeight: 600, fontSize: 12}}>
          {result[0]}
        </text>
        <TipMark x={SVC_X + 2} y={cy + 50} text={result[0]} size={12} bold anchor="start" dy={3} />
        <text x={SVC_X + 2} y={cy + 66} className={s.ts}>
          {result[1]}
        </text>
      </g>

      {/* 파드 */}
      <rect x={POD_X} y={y0 + 32} width={POD_W} height={156} rx={9} fill="none" stroke={MUTED} strokeWidth={1.5} />
      <text x={POD_X + 12} y={y0 + 52} className={s.t} style={{fontWeight: 600}}>
        파드 ingest-api
      </text>
      <g
        {...tipProps(
          'kubectl get pods에 보이는 값입니다. 쿠버네티스는 기본으로 컨테이너의 프로세스가 떠 있는지만 압니다. 프로세스가 종료하지 않는 한 STATUS는 Running이고, readinessProbe가 없으면 READY도 1/1입니다.'
        )}
      >
        <rect x={POD_X + POD_W - 126} y={y0 + 39} width={116} height={20} rx={10} fill={tint('var(--vok)', 16)} stroke="var(--vok)" strokeWidth={1.2} pointerEvents="all" />
        <text x={POD_X + POD_W - 68} y={y0 + 53} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
          Running · READY 1/1
        </text>
      </g>
      {children(y0)}
    </g>
  );
}

export default function ProbeAliveNotReady() {
  const {tipProps, tipLayer} = useSvgTip();
  const SLOT_W = 66;
  const SLOT_H = 24;
  const SLOT_X0 = POD_X + 64;

  return (
    <Viz
      title="프로세스는 살아 있지만 요청을 받지 못하는 두 장면"
      caption="위: 기동 직후 config.xml을 읽는 동안에는 아직 포트가 열리지 않았는데 Service가 요청을 보냅니다. 아래: gunicorn 워커 2개 × 스레드 3개 = 6자리가 모두 1200초짜리 요청에 묶여 새 요청과 /health가 줄만 섭니다. 두 장면 모두 kubectl은 Running, READY 1/1로 보여 줍니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 장면은 파드 ingest-api가 설정 파일을 읽는 중이라 포트가 닫혀 있는데 Service가 새 요청을 보내 연결이 실패하는 모습이다. 아래 장면은 워커 두 개의 스레드 여섯 자리가 모두 1200초 요청으로 차 있어 새 요청과 /health 요청이 대기 줄에 서서 타임아웃 되는 모습이다. 두 장면 모두 파드 상태 표시는 Running, READY 1/1이다."
        >
          <defs>
            <marker id="probe-alive-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--va)" />
            </marker>
          </defs>

          <Panel
            y0={0}
            title="① 기동 직후: config.xml을 읽는 중 (0~20초)"
            tipProps={tipProps}
            result={['연결 실패', '포트가 아직 닫힘']}
            resultTip="앱이 설정을 다 읽고 18083 포트를 열기 전이라 연결이 거절됩니다. 보낸 쪽(EAI)에는 오류가 돌아갑니다."
          >
            {(y0) => (
              <g>
                <g
                  {...tipProps(
                    '컨테이너 안에서는 gunicorn이 시작됐고 앱이 config.xml과 환경 변수를 읽는 중입니다. 이 예에서는 20초쯤 걸린다고 가정합니다. 이 동안 요청을 받을 준비가 안 됐다는 사실을 쿠버네티스는 모릅니다.'
                  )}
                >
                  <rect x={POD_X + 14} y={y0 + 76} width={POD_W - 28} height={70} fill="none" pointerEvents="all" />
                  <text x={POD_X + 16} y={y0 + 88} className={s.t}>
                    프로세스: 떠 있음
                  </text>
                  <TipMark x={POD_X + 16} y={y0 + 88} text="프로세스: 떠 있음" anchor="start" dy={3} />
                  <rect x={POD_X + 16} y={y0 + 100} width={POD_W - 32} height={16} rx={8} fill={tint(MUTED, 10)} stroke={LINE} />
                  <rect x={POD_X + 16} y={y0 + 100} width={(POD_W - 32) * 0.45} height={16} rx={8} fill={tint('var(--vb)', 40)} />
                  <text x={POD_X + 22} y={y0 + 112} className={s.ts} style={{fontSize: 10.5}}>
                    config.xml 읽는 중…
                  </text>
                  <text x={POD_X + 16} y={y0 + 138} className={s.ts}>
                    포트 18083: 아직 열지 않음
                  </text>
                </g>
                <text x={POD_X + 16} y={y0 + 176} className={s.ts}>
                  요청을 받을 수 있는지는 아무도 묻지 않음
                </text>
              </g>
            )}
          </Panel>

          <line x1={14} y1={204} x2={W - 14} y2={204} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <Panel
            y0={212}
            title="② 1200초짜리 요청 여섯 개가 자리를 다 차지 (100초~)"
            tipProps={tipProps}
            result={['응답 없음', '타임아웃까지 대기']}
            resultTip="새 요청은 빈 스레드가 날 때까지 기다립니다. 앞의 요청이 최대 1200초(API_TIMEOUT) 걸리므로 보낸 쪽은 대부분 먼저 타임아웃 됩니다."
          >
            {(y0) => (
              <g>
                {[0, 1].map((wk) => (
                  <g key={wk}>
                    <text x={POD_X + 14} y={y0 + 86 + wk * 32} className={s.ts} style={{fontWeight: 600}}>
                      워커 {wk + 1}
                    </text>
                    {[0, 1, 2].map((th) => (
                      <g
                        key={th}
                        {...tipProps(
                          `워커 ${wk + 1}의 스레드 ${th + 1}: 첨부 다운로드까지 동기로 처리하는 요청 하나를 붙들고 있습니다. 이 요청은 최대 1200초 걸리고, 끝나기 전에는 다른 요청을 받지 못합니다. gunicorn 워커 2개 × 스레드 3개라 동시에 받을 수 있는 요청은 6개입니다.`
                        )}
                      >
                        <rect
                          x={SLOT_X0 + th * (SLOT_W + 6)}
                          y={y0 + 70 + wk * 32}
                          width={SLOT_W}
                          height={SLOT_H}
                          rx={5}
                          fill={tint('var(--vb)', 30)}
                          stroke="var(--vb)"
                          strokeWidth={1.2}
                          pointerEvents="all"
                        />
                        <text x={SLOT_X0 + th * (SLOT_W + 6) + SLOT_W / 2} y={y0 + 86 + wk * 32} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                          1200초 요청
                        </text>
                      </g>
                    ))}
                  </g>
                ))}
                <g
                  {...tipProps(
                    '빈 자리가 없으니 새 요청도, /health 요청도 줄을 섭니다. /health는 가벼운 코드지만 실행할 스레드가 없어 답하지 못합니다. 그래도 프로세스는 살아 있으므로 쿠버네티스가 보기에는 여전히 Running입니다.'
                  )}
                >
                  <rect x={POD_X + 14} y={y0 + 140} width={POD_W - 28} height={26} rx={5} fill="none" stroke="var(--vbad)" strokeDasharray="4 3" strokeWidth={1.2} pointerEvents="all" />
                  <text x={POD_X + 24} y={y0 + 157} className={s.ts}>
                    대기 줄: 새 요청, GET /health …
                  </text>
                  <TipMark x={POD_X + 24} y={y0 + 157} text="대기 줄: 새 요청, GET /health …" size={11.5} anchor="start" dy={3} />
                </g>
                <text x={POD_X + 16} y={y0 + 182} className={s.ts}>
                  프로세스는 살아 있으니 쿠버네티스는 그대로 둠
                </text>
              </g>
            )}
          </Panel>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
