import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// docs-v1 → docs-v2 무중단 교체의 시간 흐름(정적).
// T0 기록 → _reindex(external) → T1 복사 끝 → indexer-v2가 T0부터 재적용 → T2 lag 0 → T3 alias 전환.
// 아래 칸: 문서 X가 T0 뒤 v9, v10으로 바뀐 경우의 처리.
// 색: docs-v1 파랑(--va), 복사 주황(--vb), 재적용 보라(--vc), 실시간 초록(--vok), 잘못된 경우 빨강(--vbad).
// 좌표: viewBox 560 x 340.

const W = 560;
const H = 340;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X0 = 104;
const XE = 548;
const T = {T0: 140, T1: 300, T2: 384, T3: 446};
const LANE = {kafka: 52, v1: 92, v2: 136, alias: 180};

function Bar({x1, x2, y, color, label, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x1} y={y - 12} width={x2 - x1} height={24} rx={4} fill={tint(color, 22)} stroke={color} strokeWidth={1.2} pointerEvents="all" />
      {label ? (
        <>
          <text x={(x1 + x2) / 2} y={y + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
            {label}
          </text>
          <TipMark x={(x1 + x2) / 2} y={y + 4} text={label} size={11.5} />
        </>
      ) : null}
    </g>
  );
}

export default function IndexingOpsReindexAlias() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="docs-v1에서 docs-v2로: 복사, 따라잡기, alias 전환"
      caption="위쪽은 시간 순서입니다. T0을 기록하고 _reindex로 복사한 뒤(주황), indexer-v2가 T0부터 이벤트를 다시 적용해 따라잡고(보라), lag이 0이 된 뒤 alias를 한 번에 옮깁니다. docs-v1은 되돌릴 때를 위해 계속 갱신합니다. 아래 칸은 T0 뒤에 두 번 바뀐 문서 X가 어떻게 처리되는지 보여 줍니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="시간 흐름 그림. Kafka 이벤트는 계속 들어오고 docs-v1은 계속 갱신된다. docs-v2는 T0부터 T1까지 reindex로 복사되고, T1부터 T2까지 T0 이후 이벤트를 재적용하며, 그 뒤 실시간으로 갱신된다. T3에 alias docs가 docs-v1에서 docs-v2로 옮겨진다. 문서 X는 복사본이 v10이라 재적용된 v9와 v10 이벤트가 409로 넘어간다."
        >
          {/* 시각 세로선 */}
          {Object.entries(T).map(([k, x]) => (
            <g key={k}>
              <line x1={x} y1={22} x2={x} y2={168} stroke={MUTED} strokeWidth={1} strokeDasharray="3 4" />
              <text x={x} y={16} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                {k}
              </text>
            </g>
          ))}

          {/* 레인 이름 */}
          {[
            ['Kafka', LANE.kafka],
            ['docs-v1', LANE.v1],
            ['docs-v2', LANE.v2],
            ['alias docs', LANE.alias],
          ].map(([n, ly]) => (
            <text key={n} x={8} y={ly + 4} className={s.ts} style={{fontWeight: 600, fill: 'var(--ifm-font-color-base)'}}>
              {n}
            </text>
          ))}

          {/* Kafka 이벤트 */}
          <line x1={X0} y1={LANE.kafka} x2={XE} y2={LANE.kafka} stroke={LINE} strokeWidth={1.5} />
          {Array.from({length: 22}, (_, i) => X0 + 10 + i * 20).map((x) => (
            <circle key={x} cx={x} cy={LANE.kafka} r={2.6} fill={MUTED} />
          ))}
          <g {...tipProps('T0 뒤에 문서 X가 두 번 바뀌어 v9, v10 이벤트가 토픽에 쌓였습니다. docs-v1에는 indexer가 바로 반영합니다.')}>
            <circle cx={184} cy={LANE.kafka} r={6} fill="var(--vbad)" />
            <circle cx={244} cy={LANE.kafka} r={6} fill="var(--vbad)" />
            <text x={184} y={LANE.kafka - 10} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              X v9
            </text>
            <text x={244} y={LANE.kafka - 10} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              X v10
            </text>
          </g>

          {/* docs-v1 */}
          <Bar
            x1={X0}
            x2={XE}
            y={LANE.v1}
            color="var(--va)"
            label="indexer가 계속 갱신 (되돌릴 길)"
            tip="원래의 consumer group indexer는 전환 뒤에도 며칠 동안 docs-v1을 계속 갱신합니다. 문제가 생기면 alias를 다시 docs-v1으로 돌립니다."
            tipProps={tipProps}
          />

          {/* docs-v2 */}
          <Bar
            x1={T.T0}
            x2={T.T1}
            y={LANE.v2}
            color="var(--vb)"
            label="① _reindex (external)"
            tip="T0을 기록하고 _reindex로 docs-v1을 복사합니다. version_type external이라 docs-v1의 _version(이벤트 version)을 그대로 가져갑니다. 복사 중에 바뀐 문서는 읽은 시점에 따라 옛 판이나 새 판이 들어갑니다."
            tipProps={tipProps}
          />
          <Bar
            x1={T.T1}
            x2={T.T2}
            y={LANE.v2}
            color="var(--vc)"
            label="② T0부터"
            tip="복사가 끝나면 consumer group indexer-v2를 T0보다 조금 앞으로 돌려 띄웁니다. T0 이후 이벤트가 순서대로 다시 적용되고, 복사본에 이미 같거나 새 version이 있으면 409로 넘어갑니다. 그사이 지워진 문서도 D 이벤트로 지워집니다."
            tipProps={tipProps}
          />
          <Bar
            x1={T.T2}
            x2={XE}
            y={LANE.v2}
            color="var(--vok)"
            label="실시간"
            tip="lag이 0 가까이 오면 docs-v2도 실시간으로 갱신됩니다. 이때 refresh_interval과 replica를 되돌리고 green과 _rank_eval 결과를 확인합니다."
            tipProps={tipProps}
          />

          {/* alias */}
          <g {...tipProps('agent-api는 alias docs로 검색합니다. T3 전까지 docs는 docs-v1을 가리킵니다.')}>
            <line x1={X0} y1={LANE.alias} x2={T.T3} y2={LANE.alias} stroke="var(--va)" strokeWidth={4} />
            <line x1={X0} y1={LANE.alias} x2={T.T3} y2={LANE.alias} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={(X0 + T.T3) / 2} y={LANE.alias + 18} textAnchor="middle" className={s.ts}>
              docs → docs-v1
            </text>
          </g>
          <g {...tipProps('T3에 POST _aliases 한 요청으로 remove(docs-v1)와 add(docs-v2)를 함께 보냅니다. 두 동작이 한 번에 적용되어 alias가 비거나 두 인덱스를 동시에 가리키는 순간이 없습니다.')}>
            <line x1={T.T3} y1={LANE.alias} x2={XE} y2={LANE.alias} stroke="var(--vok)" strokeWidth={4} />
            <line x1={T.T3} y1={LANE.alias} x2={XE} y2={LANE.alias} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <circle cx={T.T3} cy={LANE.alias} r={6} fill="var(--vok)" />
            <text x={(T.T3 + XE) / 2} y={LANE.alias + 18} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>
              docs → v2
            </text>
            <TipMark x={(T.T3 + XE) / 2} y={LANE.alias + 18} text="docs → v2" size={11.5} bold />
          </g>

          {/* 문서 X */}
          <text x={8} y={226} className={s.t} style={{fontWeight: 700}}>
            문서 X 따라가기
          </text>
          <g {...tipProps('복사가 docs-v1에서 X를 읽은 시점에는 이미 v10이었습니다. external이라 docs-v2의 X는 _version 10입니다.')}>
            <rect x={8} y={236} width={168} height={44} rx={6} fill={tint('var(--vb)', 14)} stroke="var(--vb)" pointerEvents="all" />
            <text x={92} y={254} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
              ① 복사본: X v10
            </text>
            <TipMark x={92} y={254} text="① 복사본: X v10" size={11.5} />
            <text x={92} y={270} textAnchor="middle" className={s.ts}>
              _version = 10
            </text>
          </g>
          <g {...tipProps('T0부터 다시 적용하면 X의 v9, v10 이벤트가 차례로 옵니다. 9와 10 모두 저장된 10보다 크지 않으므로 409로 넘어가고 X는 v10 그대로입니다.')}>
            <rect x={186} y={236} width={168} height={44} rx={6} fill={tint('var(--vc)', 14)} stroke="var(--vc)" pointerEvents="all" />
            <text x={270} y={254} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
              ② v9 → 409, v10 → 409
            </text>
            <TipMark x={270} y={254} text="② v9 → 409, v10 → 409" size={11.5} />
            <text x={270} y={270} textAnchor="middle" className={s.ts}>
              X는 v10 그대로
            </text>
          </g>
          <g {...tipProps('external을 빼고 복사하면 docs-v2의 _version이 1부터 시작합니다. 재적용된 v9가 9 > 1로 받아들여져 X가 잠시 옛 내용이 되고, 나중에 dead-letter에서 꺼낸 v5 같은 옛 이벤트도 걸러지지 않습니다.')}>
            <rect x={364} y={236} width={188} height={44} rx={6} fill={tint('var(--vbad)', 12)} stroke="var(--vbad)" strokeDasharray="5 4" pointerEvents="all" />
            <text x={458} y={254} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              external 없이 복사하면
            </text>
            <TipMark x={458} y={254} text="external 없이 복사하면" size={11.5} bold />
            <text x={458} y={270} textAnchor="middle" className={s.ts}>
              _version 1 → v9가 덮어씀
            </text>
          </g>
          <text x={280} y={312} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
            이벤트 version을 그대로 옮겨야 새 인덱스에서도 옛 이벤트를 걸러 낸다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
