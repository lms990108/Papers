import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 청크(가운데)를 찾는 한국어 질문 다섯 가지 변형(둘레)을 잇는 정적 그림.
// 변형 종류: 조사·어미, 띄어쓰기, 표기 흔들림(결재→결제 오타), 한영 혼용, 구어체·말 바꿈.
// 색: 가운데 청크 파랑(--va), 질문 상자는 주황 테두리(--vb), 종류 태그는 보라(--vc).
// 좌표: viewBox 460 x 380. 질문 상자 폭 200, 높이 50.

const W = 460;
const H = 380;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-400)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const Q_W = 200;
const Q_H = 50;
const C = {x: 70, y: 148, w: 320, h: 78};

const QUERIES = [
  {
    x: 10, y: 14, kind: '조사·어미', text: '연차를 신청하려면 어떻게 해?',
    tip: '조사 "를"과 어미 "-려면"이 붙었습니다. 청크는 "연차휴가를 사용하려는", "신청한다"로 같은 낱말이 다른 모양입니다. nori는 조사·어미를 떼어 내고, 임베딩은 대체로 흡수합니다.',
  },
  {
    x: 250, y: 14, kind: '띄어쓰기', text: '연차휴가신청방법',
    tip: '띄어쓰기 없이 붙여 썼습니다. tokenizer가 자르는 위치가 "연차 휴가 신청 방법"과 달라집니다. nori는 사전에 있는 낱말이면 나눠 내고, 짧은 질문이라 임베딩은 흔들리기 쉽습니다.',
  },
  {
    x: 10, y: 262, kind: '표기 흔들림', text: '연차 결제 어디서 올려?',
    tip: '문서의 "결재"를 "결제"로 잘못 썼습니다. 글자 하나 차이지만 BM25에서는 다른 낱말이라 못 맞힙니다. 임베딩은 문맥으로 가깝게 둘 때가 많습니다.',
  },
  {
    x: 250, y: 262, kind: '한영 혼용', text: '휴가 approval 어디서 해?',
    tip: '"결재"를 영어 "approval"로 썼습니다. BM25는 문서에 approval이 없으니 이 낱말로는 못 맞히고, 다국어 임베딩은 두 말을 가깝게 두도록 학습되어 있습니다.',
  },
  {
    x: 130, y: 322, kind: '구어체·말 바꿈', text: '쉬는 날 쓰려면 뭐 해야 돼?',
    tip: '"연차휴가"를 "쉬는 날"로 바꿔 말했습니다. 겹치는 낱말이 거의 없어 BM25는 못 맞히고, 임베딩이 가장 강한 경우입니다.',
  },
];

export default function KoreanEmbeddingSurfaceForms() {
  const {tipProps, tipLayer} = useSvgTip();
  const ccx = C.x + C.w / 2;
  const ccy = C.y + C.h / 2;
  return (
    <Viz
      title="같은 청크를 찾는 한국어 질문의 다섯 가지 모양"
      caption="가운데가 찾아야 할 청크이고, 둘레의 질문은 모두 이 청크를 찾는 질문입니다. 보라 글씨가 원래 표현과 달라진 종류입니다. 질문은 설명을 위해 만든 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가운데 취업규칙 연차휴가 청크를 다섯 질문이 가리킨다. 조사와 어미가 붙은 질문, 띄어쓰기를 붙여 쓴 질문, 결재를 결제로 잘못 쓴 질문, approval이라는 영어를 섞은 질문, 쉬는 날로 바꿔 말한 구어체 질문이다."
        >
          {QUERIES.map((q) => {
            const qx = q.x + Q_W / 2;
            const qy = q.y + Q_H / 2;
            const tx = qx < ccx - 20 ? C.x + 40 : qx > ccx + 20 ? C.x + C.w - 40 : ccx;
            const ty = qy < ccy ? C.y : C.y + C.h;
            const fy = qy < ccy ? q.y + Q_H : q.y;
            return <line key={`l-${q.kind}`} x1={qx} y1={fy} x2={tx} y2={ty} stroke={LINE} strokeWidth={1.5} strokeDasharray="4 3" />;
          })}

          <g {...tipProps('찾아야 할 청크입니다. 문어체 규정 문장이고 "연차휴가", "사용", "전자결재", "신청한다" 같은 말을 씁니다. 둘레의 질문은 이 낱말들을 저마다 다른 모양으로 적었습니다.')}>
            <rect x={C.x} y={C.y} width={C.w} height={C.h} rx={10} fill={tint('var(--va)', 14)} stroke="var(--va)" strokeWidth={2} />
            <text x={ccx} y={C.y + 20} textAnchor="middle" className={s.ts} style={{fill: 'var(--va)', fontWeight: 700}}>
              문서: 취업규칙 &gt; 제23조 연차휴가
            </text>
            <TipMark x={ccx} y={C.y + 20} text="문서: 취업규칙 > 제23조 연차휴가" size={11.5} bold />
            <text x={ccx} y={C.y + 42} textAnchor="middle" className={s.t}>
              연차휴가를 사용하려는 직원은 사용일
            </text>
            <text x={ccx} y={C.y + 61} textAnchor="middle" className={s.t}>
              3일 전까지 전자결재로 신청한다.
            </text>
          </g>

          {QUERIES.map((q) => (
            <g key={q.kind} {...tipProps(q.tip)}>
              <rect x={q.x} y={q.y} width={Q_W} height={Q_H} rx={8} fill={tint('var(--vb)', 10)} stroke="var(--vb)" strokeWidth={1.5} />
              <text x={q.x + Q_W / 2} y={q.y + 18} textAnchor="middle" className={s.ts} style={{fill: 'var(--vc)', fontWeight: 700}}>
                {q.kind}
              </text>
              <TipMark x={q.x + Q_W / 2} y={q.y + 18} text={q.kind} size={11.5} bold />
              <text x={q.x + Q_W / 2} y={q.y + 38} textAnchor="middle" className={s.t}>
                "{q.text}"
              </text>
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
