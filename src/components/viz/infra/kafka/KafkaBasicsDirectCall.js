import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// ingest-api가 indexer를 직접 부르는 구성(위)과 사이에 Kafka topic을 두는 구성(아래)을 비교하는 정적 그림.
// 위: EAI 초당 30건, indexer 초당 10건(설명용 값). ingest-api 작업자 6칸이 모두 응답 대기로 묶인다.
// 아래: ingest-api는 topic에 쓰고 바로 답하고, indexer는 자기 속도로 읽는다. topic 칸 중 읽은 칸은 회색, 밀린 칸은 주황.
// 좌표: viewBox 460 x 378. 위 패널 y 0~170, 구분선 y 180, 아래 패널 y 190부터.

const W = 460;
const H = 378;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BOX_H = 46;

function Box({x, cy, w, label, sub, color, tip, h = BOX_H}) {
  const y = cy - h / 2;
  const ty = sub ? cy - 3 : cy + 4.5;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 14)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + w / 2} y={ty} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={ty} text={label} bold dy={3} />
      {sub ? (
        <text x={x + w / 2} y={cy + 13} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, x2, y, label, labelY, color = MUTED, tip, dashed = false}) {
  return (
    <g {...tip}>
      <line x1={x1} y1={y} x2={x2 - 2} y2={y} stroke={color} strokeWidth={1.6} strokeDasharray={dashed ? '4 3' : undefined} markerEnd="url(#kbdc-arrow)" />
      <line x1={x1} y1={y} x2={x2} y2={y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
      {label ? (
        <text x={(x1 + x2) / 2} y={labelY ?? y - 7} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {label}
        </text>
      ) : null}
    </g>
  );
}

// 가로 위치(위·아래 공통)
const EAI_X = 10;
const EAI_W = 50;
const ING_X = 80;
const ING_W = 100;
const IDX_X = 262;
const IDX_W = 92;
const ES_X = 400;
const ES_W = 50;

// 아래 패널 위치
const B_ING_X = 74;
const B_ING_W = 86;
const TOPIC_X = 176;
const TOPIC_W = 150;
const B_IDX_X = 342;
const B_IDX_W = 66;
const B_ES_X = 418;
const B_ES_W = 34;

const TOP_CY = 78;
const BOT_CY = 258;

const CELLS = 10;
const READ = 4; // indexer가 이미 읽은 칸 수

export default function KafkaBasicsDirectCall() {
  const {tipProps, tipLayer} = useSvgTip();
  const slotW = 12;
  const slotGap = 3;
  const slotsW = 6 * slotW + 5 * slotGap;
  const slotX0 = ING_X + (ING_W - slotsW) / 2;
  const cellW = (TOPIC_W - 16) / CELLS;
  const cellX0 = TOPIC_X + 8;
  const cellY = BOT_CY - 6;

  return (
    <Viz
      title="색인이 느릴 때: 직접 호출과 Kafka를 사이에 둔 구성"
      caption="위: ingest-api가 indexer의 응답을 기다리는 동안 작업자가 모두 묶여 수신까지 막히고, 지나간 요청은 어디에도 남지 않습니다. 아래: ingest-api는 topic에 쓰고 바로 답하며, 밀린 이벤트는 topic에 쌓였다가 indexer가 자기 속도로 읽어 갑니다. 초당 30건, 10건은 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 EAI가 초당 30건을 ingest-api에 보내고 ingest-api가 초당 10건만 처리하는 indexer를 직접 호출해, ingest-api의 작업자 여섯 칸이 모두 응답 대기로 묶인 모습이다. 아래 그림은 ingest-api가 topic docs.ingest에 쓰고 바로 응답하며, topic에 밀린 메시지가 쌓이고 indexer가 그것을 읽어 Elasticsearch에 색인하는 모습이다."
        >
          <defs>
            <marker id="kbdc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 직접 호출 ---------- */}
          <text x={W / 2} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            ingest-api가 indexer를 직접 부를 때
          </text>

          <Box
            x={EAI_X}
            cy={TOP_CY}
            w={EAI_W}
            label="EAI"
            color={MUTED}
            tip={tipProps('EAI: 문서 변경을 보내는 외부 시스템입니다. 월말에는 초당 30건을 보내고, 응답이 정해진 시간 안에 오지 않으면 타임아웃으로 처리합니다.')}
          />
          <Arrow
            x1={EAI_X + EAI_W}
            x2={ING_X}
            y={TOP_CY}
            label="초당 30건"
            labelY={TOP_CY - 37}
            tip={tipProps('EAI가 보내는 속도입니다. indexer가 처리하는 속도(초당 10건)보다 세 배 빠르므로 처리하지 못한 요청이 초마다 20건씩 쌓입니다.')}
          />
          <g {...tipProps('ingest-api: 요청 하나를 받으면 indexer를 부르고 그 응답이 올 때까지 작업자 하나를 붙잡아 둡니다. 작업자 여섯이 모두 기다리는 중이라 새 요청을 받을 자리가 없습니다.')}>
            <rect x={ING_X} y={TOP_CY - 30} width={ING_W} height={60} rx={7} fill={tint('var(--va)', 14)} stroke="var(--va)" strokeWidth={1.5} pointerEvents="all" />
            <text x={ING_X + ING_W / 2} y={TOP_CY - 11} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              ingest-api
            </text>
            <TipMark x={ING_X + ING_W / 2} y={TOP_CY - 11} text="ingest-api" bold dy={3} />
            {Array.from({length: 6}).map((_, i) => (
              <rect key={i} x={slotX0 + i * (slotW + slotGap)} y={TOP_CY + 2} width={slotW} height={12} rx={2} fill={tint(BAD, 55)} stroke={BAD} strokeWidth={1} />
            ))}
            <text x={ING_X + ING_W / 2} y={TOP_CY + 26} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              작업자 6/6 대기 중
            </text>
          </g>
          <Arrow
            x1={ING_X + ING_W}
            x2={IDX_X}
            y={TOP_CY}
            label="호출하고 응답을 기다림"
            labelY={TOP_CY - 37}
            tip={tipProps('HTTP 호출입니다. indexer가 청킹·임베딩·색인을 끝내고 답해야 ingest-api도 EAI에 답할 수 있습니다. indexer가 느리면 이 기다림이 그대로 ingest-api의 작업자를 묶습니다.')}
          />
          <Box
            x={IDX_X}
            cy={TOP_CY}
            w={IDX_W}
            label="indexer"
            sub="초당 10건"
            color="var(--vc)"
            tip={tipProps('indexer: 청킹, 임베딩, Elasticsearch 색인을 하는 서비스입니다. 임베딩이 오래 걸려 초당 10건밖에 처리하지 못합니다.')}
          />
          <Arrow x1={IDX_X + IDX_W} x2={ES_X} y={TOP_CY} tip={tipProps('색인 결과를 Elasticsearch에 씁니다.')} />
          <Box x={ES_X} cy={TOP_CY} w={ES_W} label="ES" color={MUTED} tip={tipProps('Elasticsearch: 청크와 임베딩을 색인해 두는 검색 엔진입니다.')} />

          <g {...tipProps('작업자가 모두 indexer 응답을 기다리느라 새 요청을 받을 자리가 없습니다. 색인이 느린 것뿐인데 수신까지 막혀 EAI 쪽에서 타임아웃이 납니다.')}>
            <rect x={16} y={TOP_CY + 44} width={W - 32} height={20} fill="none" pointerEvents="all" />
            <text x={20} y={TOP_CY + 58} className={s.t} style={{fill: BAD, fontSize: 12.5}}>
              ① 작업자가 모두 기다리느라 새 요청은 타임아웃
            </text>
          </g>
          <g {...tipProps('HTTP 요청은 한 번 지나가면 어디에도 남지 않습니다. 청킹 버그로 사흘 치를 다시 색인해야 할 때 EAI에 다시 보내 달라고 하거나 원본을 뒤져야 합니다.')}>
            <rect x={16} y={TOP_CY + 68} width={W - 32} height={20} fill="none" pointerEvents="all" />
            <text x={20} y={TOP_CY + 82} className={s.t} style={{fill: BAD, fontSize: 12.5}}>
              ② 지나간 요청은 남지 않아 다시 처리할 수 없음
            </text>
          </g>

          <line x1={16} y1={180} x2={W - 16} y2={180} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: Kafka를 사이에 둘 때 ---------- */}
          <text x={W / 2} y={204} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            사이에 Kafka topic을 둘 때
          </text>

          <Box x={EAI_X} cy={BOT_CY} w={EAI_W} label="EAI" color={MUTED} tip={tipProps('EAI: 같은 속도(초당 30건)로 보내지만 이제는 바로 응답을 받습니다.')} />
          <Arrow x1={EAI_X + EAI_W} x2={B_ING_X} y={BOT_CY} tip={tipProps('EAI가 ingest-api에 이벤트를 보냅니다.')} />
          <Box
            x={B_ING_X}
            cy={BOT_CY}
            w={B_ING_W}
            label="ingest-api"
            sub="쓰고 바로 답함"
            color="var(--va)"
            tip={tipProps('ingest-api: 이벤트를 topic에 쓰고 전송이 확정되면 바로 200을 돌려줍니다. 수 밀리초면 끝나므로 작업자가 묶이지 않습니다.')}
          />
          <Arrow x1={B_ING_X + B_ING_W} x2={TOPIC_X} y={BOT_CY} tip={tipProps('topic에 메시지를 덧붙입니다. key는 doc_id입니다.')} />

          <g {...tipProps('topic docs.ingest: 메시지를 끝에 덧붙이는 로그입니다. 회색 칸은 indexer가 이미 처리한 메시지, 주황 칸은 아직 처리하지 않고 쌓인 메시지입니다. 읽은 메시지도 보관 기간(기본 7일) 동안 지우지 않습니다.')}>
            <rect x={TOPIC_X} y={BOT_CY - 30} width={TOPIC_W} height={60} rx={7} fill={tint('var(--vb)', 8)} stroke="var(--vb)" strokeWidth={1.5} pointerEvents="all" />
            <text x={TOPIC_X + TOPIC_W / 2} y={BOT_CY - 13} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              docs.ingest
            </text>
            <TipMark x={TOPIC_X + TOPIC_W / 2} y={BOT_CY - 13} text="docs.ingest" bold dy={3} />
            {Array.from({length: CELLS}).map((_, i) => (
              <rect
                key={i}
                x={cellX0 + i * cellW + 1}
                y={cellY}
                width={cellW - 2}
                height={14}
                rx={2}
                fill={i < READ ? tint(MUTED, 22) : tint('var(--vb)', 55)}
                stroke={i < READ ? MUTED : 'var(--vb)'}
                strokeWidth={1}
              />
            ))}
            <path
              d={`M${cellX0 + READ * cellW} ${cellY + 17} l-4 7 h8 z`}
              fill="var(--vc)"
            />
          </g>

          <Arrow x1={TOPIC_X + TOPIC_W} x2={B_IDX_X} y={BOT_CY} tip={tipProps('indexer가 topic에서 자기 속도로 읽어 갑니다. 어디까지 읽었는지는 offset으로 기록합니다.')} />
          <Box
            x={B_IDX_X}
            cy={BOT_CY}
            w={B_IDX_W}
            label="indexer"
            sub="자기 속도"
            color="var(--vc)"
            tip={tipProps('indexer: 여전히 초당 10건을 처리하지만 이제 수신을 막지 않습니다. 밀린 양은 topic에 쌓여 lag으로 보입니다.')}
          />
          <Arrow x1={B_IDX_X + B_IDX_W} x2={B_ES_X} y={BOT_CY} tip={tipProps('색인 결과를 Elasticsearch에 씁니다.')} />
          <Box x={B_ES_X} cy={BOT_CY} w={B_ES_W} label="ES" color={MUTED} tip={tipProps('Elasticsearch: 청크와 임베딩을 색인해 두는 검색 엔진입니다.')} />

          <g {...tipProps('ingest-api는 topic에 쓰는 시간만큼만 기다립니다. indexer가 느려도 EAI는 바로 200을 받습니다.')}>
            <rect x={16} y={BOT_CY + 44} width={W - 32} height={20} fill="none" pointerEvents="all" />
            <text x={20} y={BOT_CY + 58} className={s.t} style={{fill: OK, fontSize: 12.5}}>
              ① 수신은 topic에 쓰고 바로 끝남
            </text>
          </g>
          <g {...tipProps('처리하지 못한 이벤트는 topic에 쌓이고, 쌓인 양(lag)을 숫자로 볼 수 있습니다. indexer를 늘리거나 빠르게 하면 줄어듭니다.')}>
            <rect x={16} y={BOT_CY + 68} width={W - 32} height={20} fill="none" pointerEvents="all" />
            <text x={20} y={BOT_CY + 82} className={s.t} style={{fill: OK, fontSize: 12.5}}>
              ② 밀린 양은 topic에 쌓여 숫자(lag)로 보임
            </text>
          </g>
          <g {...tipProps('읽은 메시지도 보관 기간 동안 남아 있으므로, 버그를 고친 뒤 offset을 사흘 전 위치로 되돌려 다시 읽으면 됩니다.')}>
            <rect x={16} y={BOT_CY + 92} width={W - 32} height={20} fill="none" pointerEvents="all" />
            <text x={20} y={BOT_CY + 106} className={s.t} style={{fill: OK, fontSize: 12.5}}>
              ③ 7일 동안 남아 offset을 되돌려 다시 처리
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
