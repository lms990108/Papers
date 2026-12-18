import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 임베딩 모델 교체 절차를 시간축 위에 놓은 정적 그림.
// 줄: Kafka 토픽, consumer group indexer(→docs-v1), backfill 작업(→docs-v2), consumer group indexer-v2(→docs-v2), 검색 alias.
// 위쪽 원 번호 1번~6번이 본문의 단계 번호와 같다. 파랑 = docs-v1 쪽, 초록 = docs-v2 쪽, 보라 = 검색.
// 좌표: viewBox 460 x 298.

const W = 460;
const H = 298;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const V1 = 'var(--va)';
const V2 = 'var(--vok)';
const SEARCH = 'var(--vc)';

const LX = 12; // 줄 이름 왼쪽
const X0 = 116; // 시간축 시작
const X1 = 448; // 시간축 끝
// 단계 경계 (x)
const T0 = 130; // 1번 offset 기록
const B0 = 146; // 2번 backfill 시작
const B1 = 276; // 2번 backfill 끝 = 3번 시작
const C1 = 306; // 3번 따라잡기 끝
const S1 = 366; // 4번 비교·그림자 끝
const SW = 376; // 5번 alias 전환
const CL = 434; // 6번 정리

const ROW_Y0 = 64;
const ROW_H = 44;
const rowY = (i) => ROW_Y0 + i * ROW_H;
const BAR_H = 16;

const STEPS = [
  {n: '1', x: T0, tip: '1번 기록 시점 T0: backfill을 시작하기 직전에 consumer group indexer-v2의 offset을 1시간 전 위치로 맞춥니다. 컨슈머는 아직 띄우지 않습니다.'},
  {n: '2', x: (B0 + B1) / 2, tip: '2번 backfill: docs-v1의 청크 텍스트를 처음부터 끝까지 읽어 새 모델로 임베딩하고 docs-v2에 bulk로 넣습니다. 청크 100만 개, 초당 400개면 임베딩에만 약 42분이고 색인 시간이 더해집니다.'},
  {n: '3', x: (B1 + C1) / 2, tip: '3번 따라잡기: indexer-v2를 켜면 T0부터 쌓인 이벤트를 순서대로 다시 적용합니다. LAG이 indexer와 비슷한 수준으로 줄면 끝입니다.'},
  {n: '4', x: (C1 + S1) / 2, tip: '4번 비교: golden set을 두 인덱스에 돌려 recall@10과 MRR을 비교하고, 실제 질문 일부를 docs-v2에도 보내는 그림자 검색으로 결과가 얼마나 달라지는지 봅니다.'},
  {n: '5', x: SW, tip: '5번 alias 전환: POST _aliases 한 요청에 remove(docs-v1)와 add(docs-v2)를 함께 보내 원자적으로 옮깁니다. agent-api는 인덱스 _meta를 보고 질의 모델을 같이 바꿉니다.'},
  {n: '6', x: CL, tip: '6번 정리: 며칠 지켜본 뒤 indexer를 멈추고 docs-v1을 지웁니다. 그 전까지는 둘 다 살려 둬야 alias를 되돌렸을 때 docs-v1이 최신입니다.'},
];

const ROWS = [
  {label: 'docs.ingest', sub: 'Kafka 토픽', tip: 'Kafka 토픽 docs.ingest: EAI가 보낸 문서 변경 이벤트가 하루 약 5만 건 쌓입니다. 이벤트는 문서 전체 내용을 담고, key가 doc_id라 같은 문서의 변경은 같은 파티션에 순서대로 있습니다.'},
  {label: 'indexer', sub: '→ docs-v1', tip: 'consumer group indexer: 지금 서비스 중인 docs-v1에 변경을 계속 반영합니다. 전환이 끝나고 며칠 지날 때까지 멈추지 않습니다.'},
  {label: 'backfill 작업', sub: '→ docs-v2', tip: 'backfill: 한 번 도는 일괄 작업입니다. docs-v1의 _source에서 청크 텍스트를 읽어 새 모델로 다시 임베딩합니다.'},
  {label: 'indexer-v2', sub: '→ docs-v2', tip: 'consumer group indexer-v2: indexer와 같은 코드에 새 모델과 대상 인덱스만 바꾼 컨슈머입니다. group이 다르므로 offset을 따로 기억해 같은 토픽을 서로 간섭 없이 읽습니다.'},
  {label: '검색', sub: 'alias docs', tip: '검색: agent-api는 alias docs로 검색합니다. 5번 전에는 docs-v1, 5번 뒤에는 docs-v2를 가리킵니다.'},
];

export default function MigrationTimeline() {
  const {tipProps, tipLayer} = useSvgTip();
  const yTopic = rowY(0);
  const yV1 = rowY(1);
  const yBf = rowY(2);
  const yV2 = rowY(3);
  const ySr = rowY(4);
  const ticks = [];
  for (let x = X0 + 6; x < X1; x += 9) ticks.push(x);

  return (
    <Viz
      title="모델 교체를 시간 순서로: backfill과 변경 따라잡기"
      caption="파랑은 서비스 중인 docs-v1 쪽, 초록은 새로 만드는 docs-v2 쪽입니다. indexer-v2의 offset은 1번에서 backfill 시작보다 앞선 위치로 잡아 두고, backfill(2번)이 끝난 뒤 켜서 그 사이 변경을 따라잡습니다(3번). 검색은 5번에서 alias를 옮길 때까지 docs-v1으로 갑니다. 막대 길이는 실제 시간 비율이 아닙니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가로축이 시간인 다섯 줄 그림이다. Kafka 토픽에는 이벤트가 계속 쌓인다. indexer는 처음부터 끝까지 docs-v1에 쓴다. 1번에서 indexer-v2의 offset을 기록하고, 2번에서 backfill 작업이 docs-v2를 채운다. 3번에서 indexer-v2가 켜져 쌓인 이벤트를 따라잡은 뒤 계속 docs-v2에 쓴다. 4번에서 두 인덱스를 비교하고 그림자 검색을 한다. 5번에서 검색 alias가 docs-v1에서 docs-v2로 옮겨지고, 6번에서 docs-v1과 indexer를 정리한다."
        >
          {/* 단계 번호와 세로 점선 */}
          {STEPS.map((st) => (
            <g key={st.n} {...tipProps(st.tip)}>
              <circle cx={st.x} cy={22} r={11} fill={tint(MUTED, 12)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
              <text x={st.x} y={27} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {st.n}
              </text>
            </g>
          ))}
          {[T0, B0, B1, C1, SW, CL].map((x, i) => (
            <line key={`v-${i}`} x1={x} y1={38} x2={x} y2={ySr + BAR_H} stroke={LINE} strokeWidth={1} strokeDasharray="3 3" />
          ))}
          <text x={X0} y={52} className={s.ts} style={{fill: MUTED}}>
            시간 →
          </text>

          {/* 줄 이름 */}
          {ROWS.map((r, i) => (
            <g key={r.label} {...tipProps(r.tip)}>
              <rect x={LX - 2} y={rowY(i) - 6} width={X0 - LX - 6} height={34} fill="transparent" pointerEvents="all" />
              <text x={LX} y={rowY(i) + 8} className={s.t} style={{fontWeight: 600}}>
                {r.label}
              </text>
              <TipMark x={LX} y={rowY(i) + 8} text={r.label} anchor="start" />
              <text x={LX} y={rowY(i) + 23} className={s.ts}>
                {r.sub}
              </text>
            </g>
          ))}

          {/* Kafka 토픽: 이벤트 눈금 */}
          <g {...tipProps('이벤트는 전환하는 동안에도 계속 들어옵니다. backfill이 6시간 걸리면 그동안 약 1만 2천 건이 쌓입니다. 토픽 보관 기간이 backfill보다 짧으면 T0 이후 이벤트가 지워져 따라잡을 수 없습니다.')}>
            <rect x={X0} y={yTopic} width={X1 - X0} height={BAR_H} rx={4} fill={tint(MUTED, 10)} stroke={LINE} pointerEvents="all" />
            {ticks.map((x) => (
              <line key={x} x1={x} y1={yTopic + 3} x2={x} y2={yTopic + BAR_H - 3} stroke={MUTED} strokeWidth={1} />
            ))}
          </g>
          <g {...tipProps('T0: indexer-v2의 offset이 가리키는 위치입니다. backfill 시작보다 앞서기만 하면 됩니다. 앞당겨서 이미 반영된 이벤트를 다시 적용해도 결과는 같습니다.')}>
            <path d={`M${T0 - 6} ${yTopic + BAR_H + 10} L${T0} ${yTopic + BAR_H + 1} L${T0 + 6} ${yTopic + BAR_H + 10} Z`} fill={V2} />
            <rect x={T0 - 10} y={yTopic + BAR_H} width={34} height={14} fill="transparent" pointerEvents="all" />
            <text x={T0 + 9} y={yTopic + BAR_H + 11} className={s.ts} style={{fill: V2, fontWeight: 700}}>
              T0
            </text>
          </g>

          {/* indexer → docs-v1 */}
          <g {...tipProps('indexer는 전환 내내 docs-v1에 변경을 반영합니다. 6번 전에 멈추면 alias를 되돌렸을 때 docs-v1에 그동안의 변경이 빠져 있습니다.')}>
            <rect x={X0} y={yV1} width={CL - X0} height={BAR_H} rx={4} fill={tint(V1, 55)} stroke={V1} pointerEvents="all" />
            <text x={(X0 + CL) / 2} y={yV1 + 12} textAnchor="middle" className={s.ts} style={{fill: SURF, fontWeight: 700}}>
              계속 반영
            </text>
          </g>
          <g {...tipProps('6번: indexer를 멈추고 docs-v1을 지웁니다.')}>
            <rect x={CL} y={yV1} width={X1 - CL} height={BAR_H} rx={4} fill="none" stroke={V1} strokeDasharray="3 3" pointerEvents="all" />
          </g>

          {/* backfill */}
          <g {...tipProps('backfill: docs-v1을 point in time과 search_after로 나눠 읽어 새 모델로 임베딩하고 docs-v2에 넣습니다. 이 동안 indexer-v2는 꺼져 있습니다.')}>
            <rect x={B0} y={yBf} width={B1 - B0} height={BAR_H} rx={4} fill={tint(V2, 45)} stroke={V2} pointerEvents="all" />
            <text x={(B0 + B1) / 2} y={yBf + 12} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              청크 100만 개 재임베딩
            </text>
          </g>

          {/* indexer-v2 */}
          <g {...tipProps('1번부터 2번가 끝날 때까지 indexer-v2는 offset만 정해 두고 꺼져 있습니다. 이 사이에 쌓인 이벤트가 3번에서 처리할 몫입니다.')}>
            <rect x={T0} y={yV2} width={B1 - T0} height={BAR_H} rx={4} fill="none" stroke={V2} strokeDasharray="4 3" pointerEvents="all" />
            <text x={(T0 + B1) / 2} y={yV2 + 12} textAnchor="middle" className={s.ts} style={{fill: V2}}>
              offset만 잡아 두고 대기
            </text>
          </g>
          <g {...tipProps('3번 따라잡기: 쌓인 이벤트를 순서대로 다시 적용합니다. 7시간 분량이면 약 1만 4천 6백 건, 청크 7만 3천 개라 초당 400개면 약 3분입니다. kafka-consumer-groups.sh --describe의 LAG이 줄어드는 구간입니다.')}>
            <path d={`M${B1} ${yV2} L${C1} ${yV2 + BAR_H / 2 - 2} L${C1} ${yV2 + BAR_H / 2 + 2} L${B1} ${yV2 + BAR_H} Z`} fill={tint(V2, 70)} stroke={V2} />
            <rect x={B1} y={yV2} width={C1 - B1} height={BAR_H} fill="transparent" pointerEvents="all" />
            <text x={(B1 + C1) / 2} y={yV2 + BAR_H + 13} textAnchor="middle" className={s.ts} style={{fill: V2}}>
              LAG ↓
            </text>
          </g>
          <g {...tipProps('따라잡은 뒤에는 indexer와 같은 속도로 새 변경을 docs-v2에 반영합니다. 6번 뒤에는 이 group이 기준 group이 됩니다.')}>
            <rect x={C1} y={yV2} width={X1 - C1} height={BAR_H} rx={4} fill={tint(V2, 55)} stroke={V2} pointerEvents="all" />
          </g>

          {/* 검색 */}
          <g {...tipProps('5번 전까지 사용자 답은 docs-v1 결과로 만듭니다.')}>
            <rect x={X0} y={ySr} width={SW - X0} height={BAR_H} rx={4} fill={tint(V1, 55)} stroke={V1} pointerEvents="all" />
            <text x={(X0 + C1) / 2} y={ySr + 12} textAnchor="middle" className={s.ts} style={{fill: SURF, fontWeight: 700}}>
              docs → docs-v1
            </text>
          </g>
          <g {...tipProps('그림자 검색: 질문의 10%를 docs-v2에도 비동기로 보내 결과를 로그에만 남깁니다. 사용자 답에는 쓰지 않습니다. 상위 결과가 얼마나 겹치는지(overlap@k)와 지연을 봅니다.')}>
            <rect x={C1} y={ySr - 10} width={S1 - C1} height={8} rx={3} fill={tint(SEARCH, 30)} stroke={SEARCH} strokeDasharray="3 2" pointerEvents="all" />
            <text x={(C1 + S1) / 2} y={ySr - 14} textAnchor="middle" className={s.ts} style={{fill: SEARCH}}>
              그림자
            </text>
          </g>
          <g {...tipProps('5번 뒤에는 alias docs가 docs-v2를 가리킵니다. 문제가 생기면 _aliases 요청을 거꾸로 보내 되돌립니다.')}>
            <rect x={SW} y={ySr} width={X1 - SW} height={BAR_H} rx={4} fill={tint(V2, 55)} stroke={V2} pointerEvents="all" />
            <text x={(SW + X1) / 2} y={ySr + 12} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              → v2
            </text>
          </g>
          <text x={X0} y={H - 8} className={s.ts} style={{fill: MUTED}}>
            파랑: docs-v1 쪽 · 초록: docs-v2 쪽 · 보라: 그림자 검색
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
