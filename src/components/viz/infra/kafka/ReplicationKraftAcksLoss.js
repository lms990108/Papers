import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// acks=1에서 리더가 죽을 때 성공 응답을 받은 메시지를 잃는 과정을 보여 주는 정적 그림.
// 위: 브로커 1(리더) 1250까지, 브로커 2·3 1200까지. 1201~1250은 리더에만 있고 acks=1이라 이미 성공 응답.
// 아래: 브로커 2가 새 리더(1200까지), 돌아온 브로커 1은 1201~1250을 잘라 냄 → 50개 사라짐.
// 좌표: viewBox 600 x 300. 막대 x 140에서 offset 1000, 1개당 1.5px(1250 = x 515).

const W = 600;
const H = 300;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BX = 140;
const PX = 1.5;
const ox = (o) => BX + (o - 1000) * PX;
const BH = 20;

function Bar({y, label, sub, end, color, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <text x={8} y={y + 14} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600, fontSize: 12}}>
        {label}
      </text>
      <TipMark x={8} y={y + 14} text={label} size={12} bold anchor="start" />
      {sub ? (
        <text x={8 + 70} y={y + 14} className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
      <rect x={BX} y={y} width={ox(end) - BX} height={BH} rx={3} fill={tint(color, 28)} stroke={color} strokeWidth={1} pointerEvents="all" />
    </g>
  );
}

export default function ReplicationKraftAcksLoss() {
  const {tipProps, tipLayer} = useSvgTip();
  const top = [44, 72, 100];
  const bot = [180, 208, 236];

  return (
    <Viz
      title="acks=1에서 리더가 죽으면"
      caption="위: docs.ingest 0번 partition의 리더 브로커 1은 1250까지 썼고 팔로워 브로커 2·3은 1200까지 복사했습니다. acks=1이라 1201~1250도 이미 성공 응답이 나갔습니다. 아래: 브로커 1이 죽고 브로커 2가 새 리더가 됩니다. 돌아온 브로커 1은 새 리더에 맞춰 1201~1250을 잘라 내고, 성공 응답을 받은 50개가 사라집니다. offset은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 칸은 브로커 1이 죽기 직전. 브로커 1 막대는 offset 1250까지, 브로커 2와 3은 1200까지이고 1201부터 1250 구간이 리더에만 있다고 표시된다. 아래 칸은 브로커 2가 새 리더가 된 뒤. 세 브로커 모두 1200까지이고 브로커 1의 1201부터 1250은 잘려 50개가 사라졌다고 표시된다."
        >
          <text x={8} y={24} className={s.t} style={{fontWeight: 700}}>
            브로커 1이 죽기 직전
          </text>
          <Bar y={top[0]} label="브로커 1" sub="리더" end={1250} color="var(--va)" tipProps={tipProps} tip="브로커 1(리더): 프로듀서가 보낸 이벤트를 1250까지 썼습니다." />
          <Bar y={top[1]} label="브로커 2" sub="팔로워" end={1200} color={MUTED} tipProps={tipProps} tip="브로커 2(팔로워): 리더에게서 1200까지 복사해 왔습니다. 나머지는 다음 fetch에서 받아 갈 예정이었습니다." />
          <Bar y={top[2]} label="브로커 3" sub="팔로워" end={1200} color={MUTED} tipProps={tipProps} tip="브로커 3(팔로워): 역시 1200까지 복사했습니다." />
          {/* 리더에만 있는 구간 */}
          <g {...tipProps('1201~1250: 리더에만 있는 50개입니다. acks=1은 리더가 쓰자마자 성공을 돌려주므로 ingest-api는 이미 성공을 받았고 EAI에도 200을 돌려줬습니다. acks=all이었다면 팔로워가 복사할 때까지 응답을 기다렸을 구간입니다.')}>
            <rect x={ox(1200)} y={top[0]} width={ox(1250) - ox(1200)} height={BH} fill="var(--vbad)" opacity={0.55} pointerEvents="all" />
            <text x={ox(1225)} y={top[0] - 6} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              1201~1250
            </text>
            <TipMark x={ox(1225)} y={top[0] - 6} text="1201~1250" size={11.5} bold />
          </g>
          {/* high watermark */}
          <g {...tipProps('high watermark 1200: ISR 전원이 가진 마지막 위치입니다. 컨슈머는 여기까지만 읽으므로 1201~1250은 indexer도 아직 받지 못했습니다.')}>
            <line x1={ox(1200)} y1={top[0] - 4} x2={ox(1200)} y2={top[2] + BH + 6} stroke="var(--vc)" strokeWidth={1.4} strokeDasharray="4 3" />
            <line x1={ox(1200)} y1={top[0] - 4} x2={ox(1200)} y2={top[2] + BH + 6} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={ox(1200) - 4} y={top[2] + BH + 18} textAnchor="end" className={s.ts} style={{fill: 'var(--vc)', fontWeight: 600}}>
              high watermark 1200
            </text>
          </g>
          <text x={ox(1250) + 4} y={top[0] + 14} className={s.ts} style={{fontSize: 10.5}}>
            1250
          </text>
          <text x={BX} y={top[2] + BH + 18} className={s.ts} style={{fontSize: 10.5}}>
            …1000
          </text>

          <line x1={8} y1={146} x2={W - 8} y2={146} stroke="var(--ifm-color-emphasis-200)" strokeWidth={1} />

          <text x={8} y={166} className={s.t} style={{fontWeight: 700}}>
            브로커 2가 새 리더가 된 뒤
          </text>
          <Bar y={bot[0]} label="브로커 2" sub="새 리더" end={1200} color="var(--va)" tipProps={tipProps} tip="브로커 2(새 리더): 컨트롤러가 ISR에 남은 브로커 2를 리더로 세웠습니다. 로그는 1200에서 끝납니다. 다음 이벤트는 1201번이 됩니다." />
          <Bar y={bot[1]} label="브로커 3" sub="팔로워" end={1200} color={MUTED} tipProps={tipProps} tip="브로커 3: 새 리더를 따라갑니다. 1200까지 그대로입니다." />
          <Bar y={bot[2]} label="브로커 1" sub="돌아옴" end={1200} color={MUTED} tipProps={tipProps} tip="브로커 1: 다시 살아나 팔로워가 됩니다. 새 리더에게 자기 로그가 어디까지 맞는지 묻고, 맞지 않는 1201~1250을 잘라 냅니다." />
          <g {...tipProps('잘라 낸 1201~1250: 어느 브로커에도 남지 않습니다. ingest-api와 EAI는 성공으로 알고 있으니 다시 보내지도 않습니다. 이 50개 문서 변경은 색인에 반영되지 않습니다.')}>
            <rect x={ox(1200)} y={bot[2]} width={ox(1250) - ox(1200)} height={BH} fill="none" stroke="var(--vbad)" strokeWidth={1.4} strokeDasharray="4 3" pointerEvents="all" />
            <line x1={ox(1200) + 4} y1={bot[2] + 4} x2={ox(1250) - 4} y2={bot[2] + BH - 4} stroke="var(--vbad)" strokeWidth={1.4} />
            <text x={ox(1250) + 6} y={bot[2] + 14} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              50개 사라짐
            </text>
            <TipMark x={ox(1250) + 6} y={bot[2] + 14} text="50개 사라짐" size={11.5} bold anchor="start" />
          </g>
          <text x={8} y={286} className={s.ts}>
            acks=all이었다면 1201~1250은 아직 성공 응답 전이라 프로듀서가 새 리더로 다시 보냅니다.
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
