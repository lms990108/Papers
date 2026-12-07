import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {Txt, SURF, LINE, MUTED, tint} from './VlmKit';

// VLM을 만드는 학습 두 단계에서 vision encoder, projector, LLM 중 무엇이 학습되고 무엇이 고정되는지 보여 주는 정적 그림.
// 색: 학습되는 부품은 파랑(--va)으로 채우고 굵은 테두리, 고정된 부품은 회색 점선 테두리.
// 좌표: viewBox 460 x 280. 1단계 제목 y 26, 상자 y 58~110, 구분선 y 126, 2단계 제목 y 146, 상자 y 178~230, 범례 y 252~266.

const W = 460;
const H = 280;
const CA = 'var(--va)';

const PARTS = ['vision encoder', 'projector', 'LLM'];
const BW = 130;
const BH = 52;
const GAPX = 20;
const X0 = (W - (3 * BW + 2 * GAPX)) / 2; // 15

// stage마다 [encoder, projector, LLM]이 학습(true)인지
const STAGES = [
  {
    title: '1단계 정렬 (alignment)',
    data: '데이터: [사진] + 캡션 "청구서 사진입니다"',
    y: 14,
    train: [false, true, false],
    titleTip: '이미 학습된 encoder와 LLM을 잇고 나서, 이미지 벡터가 LLM이 알아듣는 벡터가 되도록 projector부터 맞추는 단계입니다.',
    dataTip: '이미지와 그 이미지를 설명하는 글(캡션)이 짝지어진 데이터입니다. 이미지를 보고 알맞은 설명을 쓰게 하면서 projector를 학습합니다.',
    tips: [
      'vision encoder는 고정입니다. 이미 잘 학습된 가중치라서 엉뚱한 벡터의 영향으로 흔들리지 않게 합니다.',
      'projector만 학습합니다. 처음에는 엉뚱한 벡터를 내지만, 캡션을 맞히도록 학습하면서 LLM이 알아듣는 벡터로 맞춰집니다.',
      'LLM은 고정입니다. 이미 잘 학습된 가중치가 projector의 초기 오류에 흔들리지 않게 합니다.',
    ],
  },
  {
    title: '2단계 지시 튜닝 (instruction tuning)',
    data: '데이터: [사진] + 질문 "총액은?" → 응답 "180,000원"',
    y: 134,
    train: [false, true, true],
    titleTip: '이미지가 들어간 지시-응답 데이터로 LLM까지 학습해, 질문에 맞게 답하는 법을 익히는 단계입니다.',
    dataTip: '이미지와 사용자의 지시, 그에 대한 알맞은 응답이 짝지어진 데이터입니다. 질문에 답하는 형식을 배웁니다.',
    tips: [
      'vision encoder는 여기서도 고정으로 그렸습니다(LLaVA-1.5 기준).',
      'projector도 계속 학습합니다.',
      'LLM까지 학습합니다. 1단계에서 projector가 어느 정도 맞춰졌으므로 LLM의 가중치를 바꿔도 되는 단계입니다.',
    ],
  },
];

function Part({x, y, name, train, tip}) {
  return (
    <g {...tip}>
      <rect
        x={x}
        y={y}
        width={BW}
        height={BH}
        rx={9}
        fill={train ? tint(CA, 24) : SURF}
        stroke={train ? CA : MUTED}
        strokeWidth={train ? 3 : 1.5}
        strokeDasharray={train ? undefined : '5 4'}
        pointerEvents="all"
      />
      <text x={x + BW / 2} y={y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {name}
      </text>
      <TipMark x={x + BW / 2} y={y + 22} text={name} bold />
      <text x={x + BW / 2} y={y + 40} textAnchor="middle" className={s.ts} style={{fill: train ? CA : MUTED, fontWeight: 700}}>
        {train ? '학습' : '고정'}
      </text>
    </g>
  );
}

export default function VlmTrainStages() {
  const {tipProps, tipLayer} = useSvgTip();
  const cx = (i) => X0 + i * (BW + GAPX);

  return (
    <Viz
      title="VLM을 만드는 학습 두 단계에서 학습되는 부품과 고정되는 부품"
      caption="파랑 굵은 테두리가 그 단계에서 학습되는 부품이고, 회색 점선이 고정된 부품입니다. 1단계에서는 projector만 학습하고, 2단계에서는 LLM까지 학습합니다. 데이터의 사진과 글은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="VLM 학습 두 단계. 1단계 정렬에서는 이미지와 캡션 쌍으로 projector만 학습하고 vision encoder와 LLM은 고정한다. 2단계 지시 튜닝에서는 이미지가 들어간 지시와 응답 데이터로 projector와 LLM을 학습하고 vision encoder는 고정한다."
        >
          <defs>
            <marker id="vtsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {STAGES.map((st, k) => (
            <g key={st.title}>
              <Txt x={8} y={st.y + 12} text={st.title} bold tip={tipProps(st.titleTip)} />
              <Txt x={8} y={st.y + 32} text={st.data} size={11.5} cls="ts" tip={tipProps(st.dataTip)} />
              {PARTS.map((name, i) => (
                <Part key={name} x={cx(i)} y={st.y + 44} name={name} train={st.train[i]} tip={tipProps(st.tips[i])} />
              ))}
              {[0, 1].map((i) => (
                <line key={i} x1={cx(i) + BW + 2} y1={st.y + 44 + BH / 2} x2={cx(i + 1) - 3} y2={st.y + 44 + BH / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vtsArrow)" />
              ))}
              {k === 0 ? <line x1={16} y1={st.y + 44 + BH + 16} x2={W - 16} y2={st.y + 44 + BH + 16} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" /> : null}
            </g>
          ))}

          {/* 범례 */}
          <g {...tipProps('파랑 굵은 테두리는 그 단계에서 가중치를 바꾸는 부품입니다.')}>
            <rect x={cx(0)} y={252} width={22} height={14} rx={4} fill={tint(CA, 24)} stroke={CA} strokeWidth={2.5} />
            <text x={cx(0) + 30} y={263} className={s.ts}>
              학습: 가중치를 바꿈
            </text>
            <TipMark x={cx(0) + 30} y={263} text="학습: 가중치를 바꿈" size={11.5} anchor="start" />
          </g>
          <g {...tipProps('회색 점선은 가중치를 바꾸지 않고 그대로 두는 부품입니다. 계산에는 쓰입니다.')}>
            <rect x={cx(1) + 20} y={252} width={22} height={14} rx={4} fill={SURF} stroke={MUTED} strokeWidth={1.5} strokeDasharray="4 3" />
            <text x={cx(1) + 50} y={263} className={s.ts}>
              고정: 가중치를 그대로 둠
            </text>
            <TipMark x={cx(1) + 50} y={263} text="고정: 가중치를 그대로 둠" size={11.5} anchor="start" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
