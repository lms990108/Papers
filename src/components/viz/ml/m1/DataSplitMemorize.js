import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 학습 리뷰 열 개를 통째로 외운 모델은 학습 데이터로 재면 오류 0이지만 새 리뷰에서는 찍는 것과 같다는 점을 보여 주는 정적 그림(장난감 설정).
// 위: 모델 설명 상자, 가운데: 학습 데이터 열 개(모두 맞음), 아래: 새 리뷰 열 개(정답이 긍정이면 맞음, 부정이면 틀림, 5 대 5).
// 색: 맞음 초록(--vok), 틀림 빨강(--vbad), 긍정 파랑(--va), 부정 주황(--vb).
// 좌표: viewBox 460 x 330. 칸 10개 x 36 + 간격 4 = 396, 시작 x 32.

const W = 460;
const H = 336;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const COK = 'var(--vok)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const N = 10;
const CELL_W = 36;
const CELL_GAP = 4;
const X0 = (W - (N * CELL_W + (N - 1) * CELL_GAP)) / 2;
const cellX = (i) => X0 + i * (CELL_W + CELL_GAP);

const MODEL_X = 30;
const MODEL_W = W - 60;
const MODEL_Y = 8;
const MODEL_H = 62;

const A_TITLE_Y = 100;
const A_Y = 110;
const A_H = 34;
const A_NOTE_Y = 164;

const B_TITLE_Y = 202;
const B_Y = 212;
const B_H = 46;
const B_NOTE_Y = 278;

const CALL_Y = 296;
const CALL_H = 30;

// 새 리뷰 열 개의 정답: 긍정 5, 부정 5. 모델은 모두 긍정이라고 답한다.
const NEW_LABELS = ['긍정', '부정', '부정', '긍정', '부정', '긍정', '긍정', '부정', '긍정', '부정'];

function Cell({x, y, h, top, bottom, ok, tip, tipProps}) {
  const c = ok ? COK : CBAD;
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={CELL_W} height={h} rx={6} fill={tint(c, 14)} stroke={c} strokeWidth={1.5} pointerEvents="all" />
      {top ? (
        <text x={x + CELL_W / 2} y={y + 17} textAnchor="middle" className={s.ts} style={{fill: top === '긍정' ? CA : CB, fontWeight: 700}}>{top}</text>
      ) : null}
      <text x={x + CELL_W / 2} y={y + h - (top ? 9 : h / 2 - 4.5)} textAnchor="middle" className={s.ts} style={{fill: c, fontWeight: 700}}>{bottom}</text>
    </g>
  );
}

export default function DataSplitMemorize() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="학습 데이터로 재면 외운 모델도 만점입니다"
      caption="학습 리뷰 열 개를 표로 통째로 외우고, 표에 없는 리뷰에는 무조건 긍정이라고 답하는 모델(장난감 설정)입니다. 같은 모델을 학습 리뷰로 잰 결과와 처음 보는 리뷰 열 개로 잰 결과를 나란히 놓았습니다. 새 리뷰는 긍정 5개, 부정 5개로 가정했습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="학습 리뷰 열 개를 외운 모델이다. 학습 리뷰로 재면 열 개 모두 맞아 오류율이 0이다. 처음 보는 리뷰 열 개로 재면 모두 긍정이라고 답하므로 긍정 다섯 개만 맞고 부정 다섯 개는 틀려 오류율이 0.5이다. 점수는 0인데 실제 성능은 동전 던지기와 같다."
        >
          {/* ---------- 모델 ---------- */}
          <g {...tipProps('학습 데이터를 표로 통째로 외운 모델입니다. 표에 있는 리뷰는 외운 답을 내고, 표에 없는 리뷰는 무엇이든 긍정이라고 답합니다. 문장의 뜻은 전혀 배우지 않았습니다.')}>
            <rect x={MODEL_X} y={MODEL_Y} width={MODEL_W} height={MODEL_H} rx={9} fill={SURF} stroke={MUTED} strokeWidth={2} pointerEvents="all" />
            <text x={W / 2} y={MODEL_Y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>학습 리뷰 열 개를 외운 모델</text>
            <TipMark x={W / 2} y={MODEL_Y + 22} text="학습 리뷰 열 개를 외운 모델" bold />
            <text x={W / 2} y={MODEL_Y + 42} textAnchor="middle" className={s.ts}>표에 있는 리뷰: 외운 답</text>
            <text x={W / 2} y={MODEL_Y + 57} textAnchor="middle" className={s.ts}>표에 없는 리뷰: 무조건 긍정</text>
          </g>

          {/* ---------- 학습 데이터로 재면 ---------- */}
          <g {...tipProps('모델이 외울 때 쓴 학습 리뷰 열 개입니다. 이 리뷰로 재면 외운 답이 그대로 나옵니다.')}>
            <rect x={X0 - 6} y={A_TITLE_Y - 15} width={190} height={20} fill="none" pointerEvents="all" />
            <text x={X0} y={A_TITLE_Y} className={s.t} style={{fontWeight: 700}}>학습 데이터로 재면</text>
            <TipMark x={X0} y={A_TITLE_Y} text="학습 데이터로 재면" bold anchor="start" />
          </g>
          {Array.from({length: N}, (_, i) => (
            <Cell key={`a-${i}`} x={cellX(i)} y={A_Y} h={A_H} bottom="맞음" ok tip={`학습 리뷰 ${i + 1}번입니다. 표에 그대로 있어서 외운 답을 내고, 정답과 같으니 맞음입니다.`} tipProps={tipProps} />
          ))}
          <g {...tipProps('열 개 중 틀린 것이 0개입니다. 학습에 쓴 데이터로 재서 나온 값이라 새 입력에서의 성능을 말해 주지 않습니다.')}>
            <rect x={X0} y={A_NOTE_Y - 15} width={N * CELL_W + (N - 1) * CELL_GAP} height={22} fill="none" pointerEvents="all" />
            <text x={W / 2} y={A_NOTE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: COK}}>오류율 0 (틀린 것 0 / 10)</text>
            <TipMark x={W / 2} y={A_NOTE_Y} text="오류율 0 (틀린 것 0 / 10)" bold />
          </g>

          {/* ---------- 새 리뷰로 재면 ---------- */}
          <g {...tipProps('모델이 한 번도 본 적 없는 리뷰 열 개입니다. 위의 학습 리뷰와 겹치지 않습니다.')}>
            <rect x={X0 - 6} y={B_TITLE_Y - 15} width={190} height={20} fill="none" pointerEvents="all" />
            <text x={X0} y={B_TITLE_Y} className={s.t} style={{fontWeight: 700}}>새 리뷰로 재면</text>
            <TipMark x={X0} y={B_TITLE_Y} text="새 리뷰로 재면" bold anchor="start" />
          </g>
          {NEW_LABELS.map((g, i) => (
            <Cell
              key={`b-${i}`}
              x={cellX(i)}
              y={B_Y}
              h={B_H}
              top={g}
              bottom={g === '긍정' ? '맞음' : '틀림'}
              ok={g === '긍정'}
              tip={`새 리뷰 ${i + 1}번입니다. 표에 없어서 무조건 긍정이라고 답합니다. 위 글자는 정답이고, ${g === '긍정' ? '정답이 긍정이라 맞음입니다.' : '정답이 부정이라 틀림입니다.'}`}
              tipProps={tipProps}
            />
          ))}
          <g {...tipProps('열 개 중 틀린 것이 5개입니다. 부정 리뷰를 하나도 알아보지 못하니 찍는 것과 같은 수준입니다.')}>
            <rect x={X0} y={B_NOTE_Y - 15} width={N * CELL_W + (N - 1) * CELL_GAP} height={22} fill="none" pointerEvents="all" />
            <text x={W / 2} y={B_NOTE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: CBAD}}>오류율 0.5 (틀린 것 5 / 10)</text>
            <TipMark x={W / 2} y={B_NOTE_Y} text="오류율 0.5 (틀린 것 5 / 10)" bold />
          </g>

          {/* ---------- 결론 ---------- */}
          <g {...tipProps('학습 데이터로 잰 점수는 모델이 외운 정도만 보여 줍니다. 새 입력에서 얼마나 맞히는지 알려면 학습에 쓰지 않은 데이터로 재야 합니다.')}>
            <rect x={MODEL_X} y={CALL_Y} width={MODEL_W} height={CALL_H} rx={8} fill={tint(MUTED, 8)} stroke={LINE} strokeWidth={1} pointerEvents="all" />
            <text x={W / 2} y={CALL_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>학습 오류율은 0, 실제 성능은 동전 던지기</text>
            <TipMark x={W / 2} y={CALL_Y + 20} text="학습 오류율은 0, 실제 성능은 동전 던지기" bold />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
