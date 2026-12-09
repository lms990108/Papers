import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {Box, Label, MUTED, tint} from './parts';

// 말투와 형식을 system prompt로 지시해도 요청마다 그 token을 다시 내고, 10번 부르면 일부 답이 어긋나는 상황을 보여 주는 정적 그림.
// 숫자는 설명을 위한 예다. 10개 칸 중 3, 6, 9번이 어긋난다.
// 좌표: viewBox 460 x 276. system prompt 상자 y 26~100, 모델 상자 y 130~160, 결과 칸 y 196~232, 설명 y 252~268.

const W = 460;
const H = 276;
const CX = W / 2;

const CELL_W = 38;
const CELL_GAP = 4;
const CELL_X0 = (W - (10 * CELL_W + 9 * CELL_GAP)) / 2;
const CELL_Y = 192;
const CELL_H = 34;
const BAD = {
  3: '앞에 설명 문장이 붙음',
  6: 'reply가 반말로 바뀜',
  9: '필드가 빠짐',
};
const cellX = (i) => CELL_X0 + (i - 1) * (CELL_W + CELL_GAP);

export default function PromptFormatDrift() {
  const {tipProps, tipLayer} = useSvgTip();
  const arrow = (x, y1, y2) => <line x1={x} y1={y1} x2={x} y2={y2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#pfdArrow)" />;

  return (
    <Viz
      title="형식을 prompt로 지시하고 같은 요청을 10번 보내면"
      caption="system prompt는 요청마다 똑같이 다시 보내야 합니다. 그래도 10번 중 일부는 지시를 벗어납니다. 숫자와 어긋나는 모양은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 상자는 JSON 한 줄로만, 필드는 rating과 reply만, reply는 존댓말로 쓰라는 system prompt이고 요청마다 다시 보낸다. 가운데는 모델이다. 아래 열 개의 칸은 같은 요청을 열 번 보낸 결과로, 3번은 앞에 설명 문장이 붙었고 6번은 reply가 반말로 바뀌었고 9번은 필드가 빠졌다."
        >
          <defs>
            <marker id="pfdArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- system prompt ---------- */}
          <Box
            x={30}
            y={22}
            w={400}
            h={82}
            lines={[
              {text: 'system prompt (요청마다 똑같이 다시 보냄)', bold: true},
              {text: 'JSON 한 줄로만 답하세요.', small: true},
              {text: '필드는 rating과 reply만, reply는 존댓말로.', small: true},
            ]}
            fill={tint('var(--vc)', 10)}
            stroke="var(--vc)"
            tip={tipProps('말투와 형식을 글로 지시한 prompt입니다. 모델은 요청 사이에 기억을 남기지 않아서 이 지시 token을 요청마다 다시 보내야 하고, 그만큼 비용과 지연이 듭니다.')}
          />
          {arrow(CX, 106, 134)}
          <Label x={CX + 12} y={125} text="같은 요청 10번" anchor="start" />

          {/* ---------- 모델 ---------- */}
          <Box
            x={CX - 70}
            y={136}
            w={140}
            h={34}
            lines={[{text: '모델 (가중치는 그대로)', bold: true}]}
            fill={tint('var(--ifm-color-emphasis-500)', 14)}
            stroke="var(--ifm-color-emphasis-500)"
            tip={tipProps('prompt를 아무리 바꿔도 모델의 가중치는 그대로입니다. 지시는 모델이 따르기를 기대하는 부탁이어서 어쩌다 어긋날 수 있습니다.')}
          />
          {arrow(CX, 172, 188)}

          {/* ---------- 결과 열 개 ---------- */}
          {Array.from({length: 10}, (_, k) => k + 1).map((i) => {
            const bad = Object.prototype.hasOwnProperty.call(BAD, i);
            return (
              <Box
                key={i}
                x={cellX(i)}
                y={CELL_Y}
                w={CELL_W}
                h={CELL_H}
                lines={[{text: String(i), bold: bad}]}
                fill={bad ? tint('var(--vbad)', 14) : tint('var(--vok)', 12)}
                stroke={bad ? 'var(--vbad)' : 'var(--vok)'}
                tip={tipProps(bad ? `${i}번째 답입니다. ${BAD[i]}. 형식이 어긋나서 받는 쪽 코드가 읽다가 실패할 수 있습니다.` : `${i}번째 답입니다. 지시한 형식과 말투를 지켰습니다.`)}
              />
            );
          })}
          {Object.keys(BAD).map((k) => {
            const i = Number(k);
            const cx = cellX(i) + CELL_W / 2;
            return (
              <g key={`bad-${i}`} {...tipProps(`${i}번째 답: ${BAD[i]}.`)}>
                <line x1={cx} y1={CELL_Y + CELL_H + 2} x2={cx} y2={CELL_Y + CELL_H + 12} stroke="var(--vbad)" strokeWidth={1.5} />
                <text x={cx} y={CELL_Y + CELL_H + 26} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--vbad)'}}>
                  {BAD[i]}
                </text>
                <TipMark x={cx} y={CELL_Y + CELL_H + 26} text={BAD[i]} size={11.5} bold />
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
