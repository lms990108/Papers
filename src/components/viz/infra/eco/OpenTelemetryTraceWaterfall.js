import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';

// 앞 그림의 41초 요청을 trace 하나로 펼친 워터폴(정적).
// 줄 하나가 span 하나. 들여쓰기가 부모-자식, 막대 위치와 길이가 시작 시각과 걸린 시간.
// ingest-api span은 파랑(--va), agent-api span은 보라(--vc), 오류 span은 빨강(--vbad).
// 시간축: 0~41초. 가장 긴 자식 span(GET b.pdf, 30.0초)이 범인이다.

const W = 460;
const ROW = 21;
const TOP = 34;
const LX = 6;
const BX0 = 186;
const BX1 = 452;
const T_MAX = 41;
const SURF = 'var(--ifm-background-surface-color)';
const GRID = 'var(--vgrid)';
const MONO = 'var(--ifm-font-family-monospace)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ING = 'var(--va)';
const AGT = 'var(--vc)';
const BAD = 'var(--vbad)';

const SPANS = [
  {d: 0, name: 'POST /ingest', a: 0.0, b: 40.8, c: ING, tip: 'ingest-api의 서버 span(뿌리): 요청을 받은 순간부터 응답할 때까지 40.8초입니다. 자동 계측이 만들고, http.route, http.response.status_code 같은 속성이 붙습니다.'},
  {d: 1, name: 'download_attachments', a: 0.1, b: 34.6, c: ING, tip: '첨부 다운로드(직접 만든 span): 34.5초로 전체의 85%를 차지합니다. 속성 guid=a1b2, attachments=3을 달아 두었습니다.'},
  {d: 2, name: 'GET a.pdf', a: 0.1, b: 2.0, c: ING, tip: '첫 번째 첨부: 1.9초. requests 자동 계측이 만든 HTTP 클라이언트 span입니다.'},
  {d: 2, name: 'GET b.pdf', a: 2.0, b: 32.0, c: BAD, err: true, tip: '두 번째 첨부: 30.0초 만에 timeout으로 실패했습니다(status ERROR). 이 문서가 PARTIAL로 끝난 이유이자 느린 이유입니다. 첨부 서버 쪽을 확인하거나 timeout을 줄이고 다른 첨부와 동시에 받게 고칠 곳입니다.'},
  {d: 2, name: 'GET c.pdf', a: 32.0, b: 34.6, c: ING, tip: '세 번째 첨부: 2.6초. b.pdf가 끝나기를 기다렸다가 시작해서, 첨부를 하나씩 차례로 받는다는 것도 보입니다.'},
  {d: 1, name: 'write_dump', a: 34.6, b: 35.3, c: ING, tip: '덤프 쓰기: 공유 볼륨에 JSON 덤프를 쓰는 데 0.7초입니다.'},
  {d: 1, name: 'POST agent-api', a: 35.4, b: 40.7, c: ING, tip: 'agent-api 호출(클라이언트 span): 5.3초. 이 span의 ID가 traceparent 헤더에 실려 agent-api로 넘어갑니다.'},
  {d: 2, name: 'POST /agent/v2/api/ingest', a: 35.5, b: 40.6, c: AGT, tip: 'agent-api의 서버 span: 다른 파드, 다른 프로세스지만 traceparent 헤더 덕분에 같은 trace의 자식으로 붙었습니다. 5.1초입니다.'},
  {d: 3, name: 'read_dump', a: 35.5, b: 35.7, c: AGT, tip: '덤프 읽기: 0.2초.'},
  {d: 3, name: 'embed', a: 35.7, b: 39.6, c: AGT, tip: '임베딩 계산: 3.9초. agent-api 안에서는 가장 길지만 전체로 보면 10% 정도입니다.'},
  {d: 3, name: 'vector-db upsert', a: 39.6, b: 40.5, c: AGT, tip: '벡터 DB 저장: 0.9초. vector-db StatefulSet으로 가는 호출입니다.'},
];

const H = TOP + SPANS.length * ROW + 46;
const xt = (t) => BX0 + ((BX1 - BX0) * t) / T_MAX;

export default function OpenTelemetryTraceWaterfall() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="trace 하나로 펼친 41초 (trace_id 4bf92f35…)"
      caption="줄 하나가 span 하나입니다. 들여쓰기는 부모와 자식, 막대의 위치와 길이는 시작 시각과 걸린 시간입니다. ingest-api(파랑)와 agent-api(보라)는 다른 파드이지만 같은 trace로 이어졌습니다. 40.8초 중 30.0초가 첨부 b.pdf 다운로드의 timeout(빨강)이고, 첨부를 하나씩 차례로 받는다는 것까지 막대 모양에서 보입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="워터폴 그림. POST /ingest 40.8초 아래에 download_attachments 34.5초가 있고, 그 안에 GET a.pdf 1.9초, GET b.pdf 30.0초 오류, GET c.pdf 2.6초가 차례로 있다. 이어서 write_dump 0.7초, POST agent-api 5.3초가 있고, 그 아래 agent-api의 POST /agent/v2/api/ingest 5.1초 안에 read_dump 0.2초, embed 3.9초, vector-db upsert 0.9초가 있다."
        >
          <text x={LX} y={12} className={s.ts} style={{fontWeight: 700}}>
            span
          </text>
          <text x={BX1} y={12} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>
            단위: 초
          </text>
          {[0, 10, 20, 30, 40].map((v) => (
            <g key={v}>
              <line x1={xt(v)} y1={TOP - 8} x2={xt(v)} y2={TOP + SPANS.length * ROW} stroke={GRID} strokeWidth={1} />
              <text x={xt(v)} y={TOP - 11} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                {v}
              </text>
            </g>
          ))}
          {SPANS.map((sp, i) => {
            const y = TOP + i * ROW;
            const bx = xt(sp.a);
            const bw = Math.max(2, xt(sp.b) - xt(sp.a));
            const dur = (sp.b - sp.a).toFixed(1);
            const labelRight = bx + bw + 4 + 30 < BX1 + 8;
            return (
              <g key={sp.name} {...tipProps(sp.tip)}>
                <rect x={0} y={y} width={W} height={ROW} fill="transparent" pointerEvents="all" />
                <text
                  x={LX + sp.d * 10}
                  y={y + 14}
                  className={s.ts}
                  style={{fontFamily: MONO, fontSize: 10, fill: sp.err ? BAD : undefined, fontWeight: sp.d === 0 ? 700 : 400}}
                >
                  {sp.name}
                </text>
                <rect x={bx} y={y + 4} width={bw} height={ROW - 8} rx={2} fill={tint(sp.c, sp.err ? 45 : 35)} stroke={sp.c} strokeWidth={1} />
                <text
                  x={labelRight ? bx + bw + 4 : bx - 4}
                  y={y + 14}
                  textAnchor={labelRight ? 'start' : 'end'}
                  className={s.ts}
                  style={{fontSize: 9.5, fill: sp.err ? BAD : undefined, fontWeight: sp.err ? 700 : 400}}
                >
                  {dur}s{sp.err ? ' ERROR' : ''}
                </text>
              </g>
            );
          })}
          <g>
            <rect x={LX} y={H - 30} width={12} height={10} rx={2} fill={tint(ING, 35)} stroke={ING} />
            <text x={LX + 18} y={H - 21} className={s.ts} style={{fontSize: 10.5}}>
              ingest-api
            </text>
            <rect x={LX + 90} y={H - 30} width={12} height={10} rx={2} fill={tint(AGT, 35)} stroke={AGT} />
            <text x={LX + 108} y={H - 21} className={s.ts} style={{fontSize: 10.5}}>
              agent-api
            </text>
            <rect x={LX + 178} y={H - 30} width={12} height={10} rx={2} fill={tint(BAD, 45)} stroke={BAD} />
            <text x={LX + 196} y={H - 21} className={s.ts} style={{fontSize: 10.5}}>
              오류 status
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
