import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// produce() 직후 200을 돌려주던 ingest-api에서 브로커 점검(2분)과 파드 교체가 겹쳐 버퍼 안 메시지가 사라지는 장면.
// 초당 30건 × 120초 = 3,600건이 버퍼에 쌓였고 EAI는 모두 200을 받았다. 버퍼 안 막대 길이는 partition별 대기 건수를 나타낸다(합 3,600).
// 좌표: viewBox 460 x 352.

const W = 460;
const H = 352;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const WAIT = [610, 580, 620, 590, 600, 600]; // partition별 버퍼 대기 건수, 합 3,600

const POD = {x: 8, y: 74, w: 300, h: 236};
const HANDLER = {x: 22, y: 100, w: 136, h: 46};
const BUF = {x: 22, y: 166, w: 196, h: 130};
const SENDER = {x: 230, y: 204, w: 68, h: 50};
const BROKER = {x: 350, y: 166, w: 100, h: 110};
const EAI = {x: 22, y: 12, w: 136, h: 34};

export default function ProducerAsyncBuffer() {
  const {tipProps, tipLayer} = useSvgTip();
  const barX = BUF.x + 34;
  const barMax = BUF.w - 44;
  const maxWait = 700;
  const senderMid = SENDER.y + SENDER.h / 2;
  const cbY = 132;

  return (
    <Viz
      title="produce() 직후 200을 돌려줄 때 사라지는 메시지"
      caption="produce()는 메시지를 파드 메모리 안의 버퍼에 넣고 바로 돌아옵니다. 브로커가 2분 동안 응답하지 않는 사이 버퍼에 3,600건(초당 30건 × 120초)이 쌓였고, EAI는 모두 200을 받았습니다. 이때 파드가 교체되면 버퍼째 사라집니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="EAI가 ingest-api 파드의 수신 함수로 이벤트를 보내고, 수신 함수는 produce로 메시지를 프로듀서 버퍼에 넣은 뒤 바로 200을 돌려준다. 버퍼에는 partition 여섯 개별로 메시지가 쌓여 있고 보내기 스레드가 브로커로 보내려 하지만 브로커가 점검 중이라 실패한다. delivery callback은 아직 오지 않았다. 파드가 교체되면 버퍼 안 3,600건이 사라진다."
        >
          <defs>
            <marker id="pab-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={MUTED} />
            </marker>
            <marker id="pab-arrow-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={OK} />
            </marker>
            <marker id="pab-arrow-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={BAD} />
            </marker>
          </defs>

          {/* EAI */}
          <g {...tipProps('EAI: 이벤트를 보내고 200을 받으면 전달이 끝났다고 봅니다. 200을 받은 이벤트는 다시 보내지 않습니다.')}>
            <rect x={EAI.x} y={EAI.y} width={EAI.w} height={EAI.h} rx={7} fill={tint(MUTED, 12)} stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={EAI.x + EAI.w / 2} y={EAI.y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              EAI
            </text>
            <TipMark x={EAI.x + EAI.w / 2} y={EAI.y + 22} text="EAI" bold dy={3} />
          </g>
          <g {...tipProps('EAI가 2분 동안 초당 30건씩, 모두 3,600건을 보냈습니다.')}>
            <line x1={62} y1={EAI.y + EAI.h} x2={62} y2={HANDLER.y - 2} stroke={MUTED} strokeWidth={1.6} markerEnd="url(#pab-arrow)" />
            <line x1={62} y1={EAI.y + EAI.h} x2={62} y2={HANDLER.y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={56} y={66} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
              3,600건
            </text>
          </g>
          <g {...tipProps('수신 함수가 produce() 직후 돌려준 200입니다. 이 시점에 메시지는 아직 브로커에 없습니다.')}>
            <line x1={118} y1={HANDLER.y} x2={118} y2={EAI.y + EAI.h + 2} stroke={OK} strokeWidth={1.6} strokeDasharray="4 3" markerEnd="url(#pab-arrow-ok)" />
            <line x1={118} y1={HANDLER.y} x2={118} y2={EAI.y + EAI.h} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={124} y={66} className={s.ts} style={{fontSize: 10.5, fill: OK}}>
              200 OK × 3,600
            </text>
          </g>

          {/* 파드 */}
          <g {...tipProps('ingest-api 파드: 새 버전 배포로 곧 교체됩니다. 프로세스가 끝나면 메모리 안의 버퍼도 함께 사라집니다.')}>
            <rect x={POD.x} y={POD.y} width={POD.w} height={POD.h} rx={10} fill="none" stroke={MUTED} strokeDasharray="5 4" strokeWidth={1.3} pointerEvents="all" />
            <text x={POD.x + POD.w - 8} y={POD.y + 16} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>
              ingest-api 파드
            </text>
          </g>

          <g {...tipProps('수신 함수: producer.produce()를 부르고 바로 200을 돌려줍니다. produce()는 버퍼에 넣기만 하고 돌아오므로 전송 결과를 모르는 채 응답합니다.')}>
            <rect x={HANDLER.x} y={HANDLER.y} width={HANDLER.w} height={HANDLER.h} rx={7} fill={tint('var(--va)', 14)} stroke="var(--va)" strokeWidth={1.5} pointerEvents="all" />
            <text x={HANDLER.x + HANDLER.w / 2} y={HANDLER.y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              수신 함수
            </text>
            <TipMark x={HANDLER.x + HANDLER.w / 2} y={HANDLER.y + 19} text="수신 함수" bold dy={3} />
            <text x={HANDLER.x + HANDLER.w / 2} y={HANDLER.y + 36} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              produce() 후 바로 200
            </text>
          </g>
          <g {...tipProps('produce(): 메시지를 partition별 batch에 붙여 버퍼에 넣고 바로 돌아옵니다.')}>
            <line x1={62} y1={HANDLER.y + HANDLER.h} x2={62} y2={BUF.y - 2} stroke={MUTED} strokeWidth={1.6} markerEnd="url(#pab-arrow)" />
            <line x1={62} y1={HANDLER.y + HANDLER.h} x2={62} y2={BUF.y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>

          {/* 버퍼 */}
          <g {...tipProps('프로듀서 버퍼: 프로세스 메모리 안에서 partition별로 보낼 메시지를 모아 두는 곳입니다. 브로커가 응답하지 않으면 메시지가 여기서 재시도를 기다리며 쌓입니다. confluent-kafka는 기본으로 최대 5분까지 기다립니다.')}>
            <rect x={BUF.x} y={BUF.y} width={BUF.w} height={BUF.h} rx={7} fill={tint(BAD, 6)} stroke={BAD} strokeWidth={1.6} strokeDasharray="6 3" pointerEvents="all" />
            <text x={BUF.x + 10} y={BUF.y + 17} className={s.t} style={{fontWeight: 600, fontSize: 12}}>
              프로듀서 버퍼 (메모리)
            </text>
            <TipMark x={BUF.x + 10} y={BUF.y + 17} text="프로듀서 버퍼 (메모리)" size={12} bold anchor="start" dy={3} />
          </g>
          {WAIT.map((n, p) => {
            const y = BUF.y + 28 + p * 16;
            const len = (barMax * n) / maxWait;
            return (
              <g key={p} {...tipProps(`partition ${p}로 갈 메시지 ${n.toLocaleString()}건이 버퍼에서 기다립니다. 브로커에 전달되지 않았으므로 topic에는 없습니다.`)}>
                <rect x={BUF.x + 6} y={y - 1} width={BUF.w - 12} height={14} fill="none" pointerEvents="all" />
                <text x={BUF.x + 12} y={y + 10} className={s.ts} style={{fontSize: 10}}>
                  p{p}
                </text>
                <rect x={barX} y={y + 1} width={len} height={10} rx={2} fill={tint('var(--vb)', 60)} stroke="var(--vb)" strokeWidth={1} />
              </g>
            );
          })}

          {/* 보내기 스레드 */}
          <g {...tipProps('보내기 스레드: 클라이언트 라이브러리의 백그라운드 스레드입니다. batch를 브로커에 보내고, 실패하면 delivery.timeout.ms 안에서 다시 보냅니다.')}>
            <line x1={BUF.x + BUF.w} y1={senderMid} x2={SENDER.x - 2} y2={senderMid} stroke={MUTED} strokeWidth={1.6} markerEnd="url(#pab-arrow)" />
            <rect x={SENDER.x} y={SENDER.y} width={SENDER.w} height={SENDER.h} rx={7} fill={tint(MUTED, 12)} stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={SENDER.x + SENDER.w / 2} y={SENDER.y + 21} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontSize: 12}}>
              보내기
            </text>
            <TipMark x={SENDER.x + SENDER.w / 2} y={SENDER.y + 21} text="보내기" size={12} bold dy={3} />
            <text x={SENDER.x + SENDER.w / 2} y={SENDER.y + 38} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              재시도 중
            </text>
          </g>
          <g {...tipProps('브로커 점검 중이라 전송이 실패합니다. 보내기 스레드는 메시지를 버퍼에 남긴 채 재시도를 계속합니다.')}>
            <line x1={SENDER.x + SENDER.w} y1={senderMid} x2={BROKER.x - 2} y2={senderMid} stroke={BAD} strokeWidth={1.6} markerEnd="url(#pab-arrow-bad)" />
            <line x1={SENDER.x + SENDER.w} y1={senderMid} x2={BROKER.x} y2={senderMid} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <path d={`M${(SENDER.x + SENDER.w + BROKER.x) / 2 - 6} ${senderMid - 6} l12 12 m0 -12 l-12 12`} stroke={BAD} strokeWidth={2.2} />
          </g>

          {/* 브로커 */}
          <g {...tipProps('Kafka 브로커: 점검으로 2분 동안 쓰기를 받지 못했습니다. 버퍼의 메시지는 여기에 전달되지 않았으므로 topic에 없습니다.')}>
            <rect x={BROKER.x} y={BROKER.y} width={BROKER.w} height={BROKER.h} rx={7} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.5} strokeDasharray="4 3" pointerEvents="all" />
            <text x={BROKER.x + BROKER.w / 2} y={BROKER.y + 44} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              브로커
            </text>
            <TipMark x={BROKER.x + BROKER.w / 2} y={BROKER.y + 44} text="브로커" bold dy={3} />
            <text x={BROKER.x + BROKER.w / 2} y={BROKER.y + 62} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              점검 중 (2분)
            </text>
            <text x={BROKER.x + BROKER.w / 2} y={BROKER.y + 78} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              docs.ingest
            </text>
          </g>

          {/* delivery callback */}
          <g {...tipProps('delivery callback: 브로커가 받았다고 답해야 불리는 콜백입니다. 아직 한 번도 불리지 않았지만 수신 함수는 이것을 기다리지 않고 응답했습니다.')}>
            <path
              d={`M${BROKER.x + BROKER.w / 2} ${BROKER.y} V${cbY} H${HANDLER.x + HANDLER.w + 2}`}
              fill="none"
              stroke={MUTED}
              strokeWidth={1.4}
              strokeDasharray="3 3"
              markerEnd="url(#pab-arrow)"
            />
            <path d={`M${BROKER.x + BROKER.w / 2} ${BROKER.y} V${cbY} H${HANDLER.x + HANDLER.w}`} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={(HANDLER.x + HANDLER.w + POD.x + POD.w) / 2} y={cbY - 6} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              delivery callback: 아직 안 옴
            </text>
          </g>

          {/* 결과 */}
          <g {...tipProps('파드가 교체되면 프로세스 메모리의 버퍼가 함께 사라집니다. EAI는 200을 받았으므로 다시 보내지 않고, 3,600건은 어디에도 남지 않습니다.')}>
            <rect x={8} y={318} width={W - 16} height={28} fill="none" pointerEvents="all" />
            <text x={W / 2} y={337} textAnchor="middle" className={s.t} style={{fill: BAD, fontWeight: 700, fontSize: 12.5}}>
              파드가 교체되면 버퍼 속 3,600건이 사라지고, EAI는 다시 보내지 않음
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
