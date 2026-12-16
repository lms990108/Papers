import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 서비스 메시 없이 서비스 사이 통신 정책(재시도·타임아웃·TLS·지표)을 앱마다 코드로 넣은 모습을 보이는 정적 그림.
// 같은 시스템 안에서 값이 제각각이고, 바꾸려면 앱마다 코드를 고쳐 다시 배포해야 한다는 점을 보인다.
// 색: 호출 화살표는 파랑(--va), 서로 어긋난 값은 주황(--vb), 평문 통신은 빨강(--vbad).
// 좌표: viewBox 460 x 400. 왼쪽 열(호출하는 쪽) x 14~114, 오른쪽 앱 상자 x 130~446.

const W = 460;
const H = 400;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const APP_X = 130;
const APP_W = 316;
const CHIP_W = 70;
const CHIP_H = 34;
const CHIP_GAP = 6;

const APPS = [
  {
    y: 34,
    name: 'ingest-api',
    sub: 'Python · requests',
    tip: 'ingest-api: EAI에서 문서를 받아 덤프 파일을 쓰고 agent-api를 부릅니다. agent-api 호출에 쓰는 재시도 루프와 타임아웃을 이 팀이 직접 짰습니다.',
    chips: [
      ['재시도', '3회', true, 'agent-api 호출이 실패하면 1초 간격으로 세 번 다시 보내는 for 루프가 코드에 들어 있습니다. reindex는 5회, agent-api는 0회라 같은 시스템 안에서 값이 제각각입니다.'],
      ['타임아웃', '1200초', true, 'requests.post(..., timeout=1200). 첨부 다운로드까지 동기로 처리하는 요청을 기다리느라 길게 잡았습니다.'],
      ['TLS', '평문 http', 'bad', 'AGENT_API가 http://agent-api:18081 이라 클러스터 안 통신은 암호화되지 않습니다. TLS를 넣으려면 인증서를 발급해 마운트하고 코드에서 검증 설정을 해야 합니다.'],
      ['지표', '로그만', false, '요청 수와 오류율을 따로 내보내지 않고 로그에만 남깁니다. 오류율을 보려면 로그를 세어야 합니다.'],
    ],
  },
  {
    y: 152,
    name: 'agent-api',
    sub: 'Python · httpx',
    tip: 'agent-api: 덤프 파일을 읽어 vector-db에 색인합니다. 다른 팀이 만들어 다른 HTTP 라이브러리와 다른 값을 씁니다.',
    chips: [
      ['재시도', '없음', true, 'vector-db 호출에 재시도가 없습니다. vector-db 파드 하나가 재시작하는 몇 초 동안 들어온 색인 요청은 바로 실패합니다.'],
      ['타임아웃', '30초', true, 'httpx 기본값을 조금 늘린 30초입니다. 큰 문서를 색인할 때 vector-db가 30초를 넘기면 실패로 끝납니다.'],
      ['TLS', '평문 http', 'bad', 'vector-db와도 평문으로 통신합니다. 같은 클러스터의 어느 파드든 이 포트로 요청을 보낼 수 있고, 누가 보냈는지 확인하지 않습니다.'],
      ['지표', '/metrics', false, 'prometheus_client로 /metrics를 따로 열었습니다. 지표 이름과 label이 ingest-api와 달라 한 화면에서 비교하기 어렵습니다.'],
    ],
  },
];

export default function IstioPerAppPolicy() {
  const {tipProps, tipLayer} = useSvgTip();

  const chip = (x, y, [label, value, warn, tip], key) => {
    const color = warn === 'bad' ? 'var(--vbad)' : warn ? 'var(--vb)' : MUTED;
    return (
      <g key={key} {...tipProps(tip)}>
        <rect x={x} y={y} width={CHIP_W} height={CHIP_H} rx={5} fill={tint(color, warn ? 14 : 6)} stroke={color} strokeWidth={1.1} pointerEvents="all" />
        <text x={x + CHIP_W / 2} y={y + 13} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {label}
        </text>
        <text x={x + CHIP_W / 2} y={y + 28} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 600}}>
          {value}
        </text>
      </g>
    );
  };

  return (
    <Viz
      title="서비스 사이 통신 정책을 앱마다 코드로 넣은 모습"
      caption="재시도·타임아웃·TLS·지표를 앱마다 따로 짜면 값이 제각각이 되고, 클러스터 안 통신은 평문으로 남습니다. 정책 하나를 바꾸려면 앱마다 코드를 고치고 이미지를 다시 빌드해 배포해야 합니다. 상자에 마우스를 올리면 설명이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="EAI가 ingest-api를 부르고, ingest-api와 CronJob reindex가 agent-api를 부르고, agent-api가 vector-db를 부르는 구조다. ingest-api는 재시도 3회, 타임아웃 1200초, 평문 http, 지표는 로그만 쓴다. agent-api는 재시도 없음, 타임아웃 30초, 평문 http, 별도 /metrics를 쓴다. reindex는 재시도 5회, 타임아웃 60초다. 값이 앱마다 다르고 바꾸려면 앱 세 개를 고쳐 다시 배포해야 한다."
        >
          <defs>
            <marker id="istio-per-app-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--va)" />
            </marker>
          </defs>

          {/* EAI */}
          <g {...tipProps('EAI: 바깥 시스템입니다. 문서를 ingest-api로 보내고 응답을 기다립니다.')}>
            <rect x={14} y={58} width={90} height={40} rx={7} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.3} pointerEvents="all" />
            <text x={59} y={82} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              EAI
            </text>
            <TipMark x={59} y={82} text="EAI" bold dy={3} />
          </g>
          <line x1={104} y1={78} x2={APP_X - 3} y2={78} stroke="var(--va)" strokeWidth={1.6} markerEnd="url(#istio-per-app-arrow)" />

          {/* CronJob reindex */}
          <g
            {...tipProps(
              'CronJob reindex: 밤마다 agent-api에 재색인을 요청합니다. 또 다른 사람이 짠 스크립트라 재시도 5회, 타임아웃 60초를 씁니다. 세 앱의 값이 모두 다릅니다.'
            )}
          >
            <rect x={14} y={162} width={100} height={78} rx={7} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.3} pointerEvents="all" />
            <text x={64} y={180} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              reindex
            </text>
            <TipMark x={64} y={180} text="reindex" bold dy={3} />
            <text x={64} y={196} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              CronJob
            </text>
            <text x={64} y={214} textAnchor="middle" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 600}}>
              재시도 5회
            </text>
            <text x={64} y={230} textAnchor="middle" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 600}}>
              타임아웃 60초
            </text>
          </g>
          <line x1={114} y1={200} x2={APP_X - 3} y2={200} stroke="var(--va)" strokeWidth={1.6} markerEnd="url(#istio-per-app-arrow)" />

          {APPS.map((app) => (
            <g key={app.name}>
              <g {...tipProps(app.tip)}>
                <rect x={APP_X} y={app.y} width={APP_W} height={98} rx={9} fill="none" stroke={MUTED} strokeWidth={1.4} pointerEvents="all" />
                <text x={APP_X + 12} y={app.y + 20} className={s.t} style={{fontWeight: 700}}>
                  {app.name}
                </text>
                <TipMark x={APP_X + 12} y={app.y + 20} text={app.name} bold anchor="start" dy={3} />
                <text x={APP_X + APP_W - 12} y={app.y + 20} textAnchor="end" className={s.ts}>
                  {app.sub}
                </text>
                <text x={APP_X + 12} y={app.y + 40} className={s.ts} style={{fontSize: 10.5}}>
                  앱 코드 안에 들어 있는 통신 정책
                </text>
              </g>
              {app.chips.map((c, i) => chip(APP_X + 8 + i * (CHIP_W + CHIP_GAP), app.y + 52, c, `${app.name}-${i}`))}
            </g>
          ))}

          {/* ingest-api -> agent-api */}
          <line x1={APP_X + APP_W / 2} y1={34 + 98} x2={APP_X + APP_W / 2} y2={152 - 3} stroke="var(--va)" strokeWidth={1.6} markerEnd="url(#istio-per-app-arrow)" />
          <text x={APP_X + APP_W / 2 + 8} y={145} className={s.ts} style={{fontSize: 10.5}}>
            POST /agent/v2/api/ingest
          </text>

          {/* agent-api -> vector-db */}
          <line x1={APP_X + APP_W / 2} y1={152 + 98} x2={APP_X + APP_W / 2} y2={274 - 3} stroke="var(--va)" strokeWidth={1.6} markerEnd="url(#istio-per-app-arrow)" />
          <g
            {...tipProps(
              'StatefulSet vector-db: 색인 결과를 저장하는 벡터 DB입니다. 누가 요청을 보냈는지 확인하지 않고, 평문으로 받습니다.'
            )}
          >
            <rect x={APP_X} y={274} width={APP_W} height={40} rx={9} fill="none" stroke={MUTED} strokeWidth={1.4} pointerEvents="all" />
            <text x={APP_X + 12} y={299} className={s.t} style={{fontWeight: 700}}>
              vector-db
            </text>
            <TipMark x={APP_X + 12} y={299} text="vector-db" bold anchor="start" dy={3} />
            <text x={APP_X + APP_W - 12} y={299} textAnchor="end" className={s.ts}>
              StatefulSet · 평문으로 받음
            </text>
          </g>

          {/* 결과 */}
          <g
            {...tipProps(
              '예를 들어 "클러스터 안 통신은 모두 mTLS로" 또는 "재시도는 2회로 통일"이라는 결정이 나면, 세 앱의 코드를 각각 고치고 이미지를 다시 빌드해 배포해야 합니다. 언어나 라이브러리가 다르면 같은 정책도 구현이 달라집니다.'
            )}
          >
            <rect x={14} y={330} width={W - 28} height={56} rx={7} fill={tint('var(--vbad)', 8)} stroke="var(--vbad)" strokeDasharray="4 3" strokeWidth={1.2} pointerEvents="all" />
            <text x={W / 2} y={352} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              정책 하나를 바꾸려면 앱 3개를 고쳐 다시 배포
            </text>
            <TipMark x={W / 2} y={352} text="정책 하나를 바꾸려면 앱 3개를 고쳐 다시 배포" bold dy={3} />
            <text x={W / 2} y={372} textAnchor="middle" className={s.ts}>
              값은 제각각, 클러스터 안은 평문, 지표 형식도 다름
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
