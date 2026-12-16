import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 로그 한 줄을 Loki와 Elasticsearch(OpenSearch)가 어떻게 저장하고 색인하는지 비교하는 정적 그림.
// 위: 로그 한 줄(label 몇 개 + JSON 본문).
// 왼쪽 아래: Loki는 label 조합(stream)만 색인하고 본문은 압축 덩어리(chunk)로 오브젝트 저장소에 둔다.
// 오른쪽 아래: Elasticsearch는 본문을 단어로 쪼개 단어마다 역색인을 만들고 원문도 함께 둔다.
// 색: label 보라(--vc), 본문 파랑(--va), Loki 초록(--vok), Elasticsearch 주황(--vb).

const W = 460;
const H = 360;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const MONO = 'var(--ifm-font-family-monospace)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Arrow({x1, y1, x2, y2, color = MUTED}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const p1 = `${hx - 3.5 * Math.sin(a)},${hy + 3.5 * Math.cos(a)}`;
  const p2 = `${hx + 3.5 * Math.sin(a)},${hy - 3.5 * Math.cos(a)}`;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.5} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={color} />
    </g>
  );
}

function Panel({x, y, w, h, title, color, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={9} fill={tint(color, 6)} stroke={color} strokeWidth={1.4} pointerEvents="all" />
      <text x={x + 10} y={y + 19} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
        {title}
      </text>
      <TipMark x={x + 10} y={y + 19} text={title} size={12.5} bold anchor="start" dy={3} />
    </g>
  );
}

export default function LoggingIndexCompare() {
  const {tipProps, tipLayer} = useSvgTip();
  const L = {x: 6, y: 120, w: 218, h: 232};
  const R = {x: 236, y: 120, w: 218, h: 232};

  return (
    <Viz
      title="같은 로그 한 줄, 두 가지 저장 방식"
      caption="Loki는 namespace, app 같은 label 조합만 색인하고 본문은 압축해 오브젝트 저장소에 둡니다. 찾을 때는 label로 범위를 좁힌 뒤 그 안의 줄을 훑습니다. Elasticsearch와 OpenSearch는 본문의 단어마다 역색인을 만들어 어떤 단어든 바로 찾지만, 색인이 원문만큼 커질 수 있어 디스크와 메모리를 많이 씁니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위에 로그 한 줄이 있다. label은 namespace=rag, app=ingest-api, 본문은 level ERROR, guid a1b2, msg attachment timeout인 JSON이다. 왼쪽 Loki 칸은 label 조합 하나를 stream으로 색인하고, 본문은 압축 chunk로 오브젝트 저장소에 둔다. 오른쪽 Elasticsearch 칸은 본문을 ERROR, a1b2, attachment, timeout 같은 단어로 쪼개 단어마다 문서 목록을 가진 역색인을 만들고 원문도 함께 저장한다."
        >
          {/* 로그 한 줄 */}
          <text x={W / 2} y={16} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            노드 에이전트가 보낸 로그 한 줄
          </text>
          <g {...tipProps('label: 노드 에이전트가 쿠버네티스 정보로 붙이는 꼬리표입니다. 값의 종류가 적고(namespace 몇 개, 앱 몇 개) 오래 갑니다.')}>
            <rect x={14} y={26} width={150} height={44} rx={6} fill={tint('var(--vc)', 12)} stroke="var(--vc)" strokeWidth={1.3} pointerEvents="all" />
            <text x={24} y={44} className={s.ts} style={{fontFamily: MONO, fontSize: 10.5}}>
              namespace=rag
            </text>
            <text x={24} y={60} className={s.ts} style={{fontFamily: MONO, fontSize: 10.5}}>
              app=ingest-api
            </text>
          </g>
          <g {...tipProps('본문: 앱이 쓴 JSON 한 줄입니다. guid처럼 요청마다 다른 값이 들어 있어 종류가 끝없이 많습니다.')}>
            <rect x={172} y={26} width={274} height={44} rx={6} fill={tint('var(--va)', 10)} stroke="var(--va)" strokeWidth={1.3} pointerEvents="all" />
            <text x={182} y={44} className={s.ts} style={{fontFamily: MONO, fontSize: 10}}>
              {'{"level":"ERROR","guid":"a1b2",'}
            </text>
            <text x={182} y={60} className={s.ts} style={{fontFamily: MONO, fontSize: 10}}>
              {'"msg":"attachment timeout"}'}
            </text>
          </g>
          <Arrow x1={160} y1={72} x2={110} y2={L.y - 4} color="var(--vok)" />
          <Arrow x1={300} y1={72} x2={345} y2={R.y - 4} color="var(--vb)" />

          {/* Loki */}
          <Panel
            x={L.x}
            y={L.y}
            w={L.w}
            h={L.h}
            title="Loki: label만 색인"
            color="var(--vok)"
            tip={tipProps('Loki: label 조합 하나를 stream 하나로 보고, stream 목록만 작은 색인에 둡니다. 본문은 색인하지 않습니다.')}
          />
          <g {...tipProps('색인: label 조합(stream) 목록입니다. 앱이 열 개, namespace가 세 개면 stream은 수십 개라 색인이 아주 작습니다.')}>
            <rect x={L.x + 12} y={L.y + 32} width={L.w - 24} height={40} rx={5} fill={SURF} stroke="var(--vc)" strokeWidth={1.1} pointerEvents="all" />
            <text x={L.x + 20} y={L.y + 49} className={s.ts} style={{fontWeight: 700}}>
              색인 (작다)
            </text>
            <text x={L.x + 20} y={L.y + 64} className={s.ts} style={{fontFamily: MONO, fontSize: 10}}>
              {'{namespace=rag,app=ingest-api}'}
            </text>
          </g>
          <g {...tipProps('chunk: 한 stream의 줄들을 시간 순서로 모아 압축한 덩어리입니다. S3 같은 오브젝트 저장소에 두므로 GB당 비용이 쌉니다.')}>
            <rect x={L.x + 12} y={L.y + 84} width={L.w - 24} height={58} rx={5} fill={SURF} stroke="var(--va)" strokeWidth={1.1} pointerEvents="all" />
            <text x={L.x + 20} y={L.y + 101} className={s.ts} style={{fontWeight: 700}}>
              본문: 압축 chunk
            </text>
            <text x={L.x + 20} y={L.y + 117} className={s.ts} style={{fontSize: 10.5}}>
              오브젝트 저장소(S3 등)
            </text>
            <text x={L.x + 20} y={L.y + 132} className={s.ts} style={{fontSize: 10.5}}>
              색인 없이 통째로
            </text>
          </g>
          <g {...tipProps('질의: {app="ingest-api"} |= "a1b2" 는 먼저 label로 ingest-api stream만 고르고, 고른 시간 범위의 chunk를 풀어 a1b2가 든 줄을 훑어 찾습니다. 시간 범위와 label을 좁힐수록 빠릅니다.')}>
            <text x={L.x + 12} y={L.y + 164} className={s.ts} style={{fontWeight: 700}}>
              찾기: label로 좁힌 뒤 훑기
            </text>
            <TipMark x={L.x + 12} y={L.y + 164} text="찾기: label로 좁힌 뒤 훑기" size={11.5} bold anchor="start" dy={3} />
            <text x={L.x + 12} y={L.y + 182} className={s.ts} style={{fontFamily: MONO, fontSize: 9.5}}>
              {'{app="ingest-api"} |= "a1b2"'}
            </text>
            <text x={L.x + 12} y={L.y + 204} className={s.ts} style={{fontSize: 10.5}}>
              저장 비용 낮음 · 넓은 범위 검색은 느림
            </text>
            <rect x={L.x + 6} y={L.y + 150} width={L.w - 12} height={60} fill="transparent" pointerEvents="all" />
          </g>

          {/* Elasticsearch */}
          <Panel
            x={R.x}
            y={R.y}
            w={R.w}
            h={R.h}
            title="Elasticsearch: 본문까지 색인"
            color="var(--vb)"
            tip={tipProps('Elasticsearch·OpenSearch: 줄을 문서 하나로 받아 필드와 단어를 모두 색인합니다. 어떤 단어로도 바로 찾을 수 있습니다.')}
          />
          <g {...tipProps('역색인: "단어 → 그 단어가 든 문서 목록" 표입니다. guid처럼 값이 매번 다른 단어도 모두 표에 들어가므로, 로그가 많을수록 색인이 원문 못지않게 커집니다.')}>
            <rect x={R.x + 12} y={R.y + 32} width={R.w - 24} height={110} rx={5} fill={SURF} stroke="var(--vb)" strokeWidth={1.1} pointerEvents="all" />
            <text x={R.x + 20} y={R.y + 49} className={s.ts} style={{fontWeight: 700}}>
              역색인 (크다)
            </text>
            {[
              ['ERROR', '→ 문서 12, 57, …'],
              ['a1b2', '→ 문서 57'],
              ['attachment', '→ 문서 9, 57, …'],
              ['timeout', '→ 문서 57, 88, …'],
            ].map(([k, v], i) => (
              <g key={k}>
                <text x={R.x + 20} y={R.y + 68 + i * 17} className={s.ts} style={{fontFamily: MONO, fontSize: 10}}>
                  {k}
                </text>
                <text x={R.x + 106} y={R.y + 68 + i * 17} className={s.ts} style={{fontSize: 10}}>
                  {v}
                </text>
              </g>
            ))}
          </g>
          <g {...tipProps('질의: guid:"a1b2" 는 역색인에서 a1b2 줄을 바로 찾아 문서 57을 꺼냅니다. 기간이 길어도 빠르지만, 색인을 빠르게 읽으려면 디스크(보통 SSD)와 메모리가 넉넉해야 합니다.')}>
            <text x={R.x + 12} y={R.y + 164} className={s.ts} style={{fontWeight: 700}}>
              찾기: 단어로 바로
            </text>
            <TipMark x={R.x + 12} y={R.y + 164} text="찾기: 단어로 바로" size={11.5} bold anchor="start" dy={3} />
            <text x={R.x + 12} y={R.y + 182} className={s.ts} style={{fontFamily: MONO, fontSize: 9.5}}>
              {'guid:"a1b2"'}
            </text>
            <text x={R.x + 12} y={R.y + 204} className={s.ts} style={{fontSize: 10.5}}>
              검색 빠름 · 색인 디스크·메모리 큼
            </text>
            <rect x={R.x + 6} y={R.y + 150} width={R.w - 12} height={60} fill="transparent" pointerEvents="all" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
