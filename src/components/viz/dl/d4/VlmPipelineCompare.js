import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {Txt, Card, SURF, LINE, MUTED, tint} from './VlmKit';

// 같은 청구서 이미지에 질문 두 개를 던질 때, 예전 방식(OCR + 규칙)과 VLM이 어떻게 다른지 보여 주는 정적 그림.
// 위: 입력(청구서 표와 질문 두 개). 가운데: OCR로 글자를 한 줄로 펴고 규칙으로 숫자를 찾는다(질문 1만 되고 질문 2는 규칙을 새로 짜야 함). 아래: 이미지와 질문을 함께 VLM에 넣으면 질문 글만 바꿔도 둘 다 답한다.
// 색: 막힌 곳은 빨강(--vbad), 되는 곳은 초록(--vok), 상자는 파랑(--va)과 보라(--vc).
// 좌표: viewBox 460 x 390. 입력 y 6~112, 구분선 y 118, 예전 방식 y 140~250, 구분선 y 262, VLM y 284~380.

const W = 460;
const H = 390;
const CA = 'var(--va)';
const CC = 'var(--vc)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';

// 청구서 표
const TB_X = 8;
const TB_Y = 24;
const COLS = [64, 80, 80]; // 항목, 지난달, 이번달
const ROW_H = 22;
const TABLE = [
  ['항목', '지난달', '이번 달'],
  ['서버', '120,000', '150,000'],
  ['지원', '30,000', '30,000'],
  ['총액', '150,000', '180,000'],
];

const Q_X = 252;
const Q_W = 200;

export default function VlmPipelineCompare() {
  const {tipProps, tipLayer} = useSvgTip();
  const colX = [TB_X, TB_X + COLS[0], TB_X + COLS[0] + COLS[1]];
  const tw = COLS[0] + COLS[1] + COLS[2];
  const arrow = (x1, y1, x2, y2) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vpcArrow)" />;

  return (
    <Viz
      title="같은 청구서를 OCR과 규칙으로 읽을 때와 VLM으로 읽을 때"
      caption="위쪽은 입력인 청구서 이미지와 사용자가 던질 질문 두 개입니다. 가운데는 OCR로 글자를 뽑고 규칙으로 숫자를 찾는 방식이고, 아래쪽은 이미지와 질문을 함께 VLM에 넣는 방식입니다. 청구서의 항목과 금액은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="청구서 이미지와 질문 두 개(이번 달 총액, 지난달보다 오른 금액)를 두 방식으로 처리하는 그림. 예전 방식은 OCR이 글자를 한 줄로 펴고 규칙이 총액 뒤 숫자를 찾아 첫째 질문만 맞히며, 둘째 질문은 규칙을 새로 짜야 한다. VLM은 이미지와 질문 글을 함께 받아 질문 글만 바꿔도 180,000원과 30,000원 상승을 모두 답한다."
        >
          <defs>
            <marker id="vpcArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 입력 ---------- */}
          <Txt x={TB_X} y={16} text="입력: 청구서 이미지" bold tip={tipProps('화면 캡처나 PDF 페이지를 이미지로 받은 청구서입니다. 항목별 요금이 칸으로 나뉜 표입니다.')} />
          <g {...tipProps('청구서 표입니다. 서버 요금이 지난달 120,000원에서 이번 달 150,000원으로 올랐고, 지원 요금은 30,000원으로 같습니다. 총액은 150,000원에서 180,000원이 됩니다.')}>
            {TABLE.map((row, r) =>
              row.map((cell, c) => (
                <g key={`${r}-${c}`}>
                  <rect
                    x={colX[c]}
                    y={TB_Y + r * ROW_H}
                    width={COLS[c]}
                    height={ROW_H}
                    fill={r === 0 ? tint('var(--ifm-color-emphasis-500)', 14) : SURF}
                    stroke={LINE}
                    strokeWidth={1}
                  />
                  <text
                    x={c === 0 ? colX[c] + 8 : colX[c] + COLS[c] - 8}
                    y={TB_Y + r * ROW_H + 15}
                    textAnchor={c === 0 ? 'start' : 'end'}
                    className={s.ts}
                    style={{fontWeight: r === 0 || r === 3 ? 700 : 500, fill: 'var(--ifm-font-color-base)'}}
                  >
                    {cell}
                  </text>
                </g>
              ))
            )}
          </g>

          <Card
            x={Q_X}
            y={TB_Y + 4}
            w={Q_W}
            h={32}
            lines={['① 이번 달 총액은?']}
            size={12.5}
            fill={tint(CC, 10)}
            stroke={CC}
            tip={tipProps('첫째 질문입니다. 총액 칸의 이번 달 숫자 하나를 찾으면 됩니다.')}
          />
          <Card
            x={Q_X}
            y={TB_Y + 48}
            w={Q_W}
            h={32}
            lines={['② 지난달보다 얼마나 올랐나?']}
            size={12.5}
            fill={tint(CC, 10)}
            stroke={CC}
            tip={tipProps('둘째 질문입니다. 지난달 칸과 이번 달 칸의 숫자를 둘 다 찾아 빼야 합니다. 첫째 질문과 찾을 곳이 다릅니다.')}
          />

          <line x1={16} y1={118} x2={W - 16} y2={118} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 예전 방식: OCR + 규칙 ---------- */}
          <Txt x={8} y={140} text="예전 방식: OCR + 규칙" bold tip={tipProps('이미지에서 글자를 뽑는 도구(OCR)를 쓰고, 뽑은 글에서 필요한 줄을 규칙이나 정규식으로 찾는 방식입니다. 질문마다 규칙을 짜 둬야 합니다.')} />
          <Card x={8} y={152} w={52} h={54} lines={['OCR']} size={13} fill={tint(CA, 12)} stroke={CA} tip={tipProps('이미지에서 보이는 글자를 뽑아내는 도구입니다. 글자는 뽑지만 표의 칸 경계는 남기지 않고 글자를 한 줄로 늘어놓습니다.')} />
          {arrow(61, 179, 72, 179)}
          <g {...tipProps('OCR이 내놓은 글입니다. 표의 칸 경계가 사라지고 글자와 숫자가 한 줄로 이어집니다. 숫자가 어느 칸에 있었는지는 글에 남지 않습니다.')}>
            <rect x={74} y={152} width={248} height={54} rx={8} fill={SURF} stroke={LINE} strokeWidth={1.5} />
            <text x={84} y={172} className={s.ts}>
              항목 지난달 이번 달 서버 120,000 150,000
            </text>
            <text x={84} y={190} className={s.ts}>
              지원 30,000 30,000 총액 150,000 180,000
            </text>
          </g>
          {arrow(323, 179, 334, 179)}
          <Card x={336} y={152} w={116} h={54} lines={["'총액' 뒤", '마지막 숫자']} size={12} fill={tint(CA, 12)} stroke={CA} tip={tipProps("사람이 미리 짜 둔 규칙입니다. 첫째 질문에 맞춰 '총액' 글자 뒤의 마지막 숫자를 고르게 했습니다.")} />

          <Txt
            x={8}
            y={228}
            text="① 180,000을 찾습니다"
            bold
            fill={OK}
            tip={tipProps('첫째 질문에는 규칙이 맞습니다. 총액 뒤 마지막 숫자인 180,000이 이번 달 총액입니다.')}
          />
          <Txt
            x={8}
            y={248}
            text="② 규칙을 새로 짜야 합니다. 칸 경계는 글에 남지 않았습니다"
            bold
            fill={BAD}
            size={12}
            tip={tipProps('둘째 질문은 지난달과 이번 달 숫자를 둘 다 골라 빼야 해서 규칙이 달라집니다. 질문이 바뀔 때마다 파이프라인을 다시 짜야 하고, OCR 글에서는 어느 칸의 숫자였는지도 알기 어렵습니다.')}
          />

          <line x1={16} y1={262} x2={W - 16} y2={262} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- VLM ---------- */}
          <Txt x={8} y={284} text="VLM" bold tip={tipProps('vision-language model입니다. 이미지를 보고 글로 답하는 모델로, 이미지와 질문 글을 같은 prompt에 함께 받습니다.')} />
          <Card x={8} y={296} w={142} h={54} lines={['청구서 이미지', '+ 질문 글']} size={12.5} fill={tint(CC, 10)} stroke={CC} tip={tipProps('이미지와 질문을 같은 prompt에 넣습니다. 질문은 자유로운 글이라, 바꿀 때는 이 글만 고치면 됩니다.')} />
          {arrow(151, 323, 164, 323)}
          <Card x={166} y={296} w={72} h={54} lines={['VLM']} size={13} bold fill={tint(CA, 12)} stroke={CA} tip={tipProps('vision encoder, projector, LLM을 이어 붙인 하나의 모델입니다. 질문마다 따로 만든 규칙 없이 이미지를 직접 읽습니다.')} />
          {arrow(239, 323, 254, 323)}
          <g {...tipProps('같은 모델이 질문 글만 바꿔서 두 질문에 모두 답합니다. ②의 30,000원은 180,000 − 150,000입니다.')}>
            <rect x={256} y={296} width={196} height={54} rx={8} fill={tint(OK, 10)} stroke={OK} strokeWidth={1.5} />
            <text x={268} y={318} className={s.t} style={{fontSize: 12.5, fontWeight: 500}}>
              ① 180,000원
            </text>
            <text x={268} y={338} className={s.t} style={{fontSize: 12.5, fontWeight: 500}}>
              ② 30,000원 올랐습니다
            </text>
          </g>

          <Txt
            x={8}
            y={376}
            text="질문 글만 바꾸면 같은 모델이 둘 다 답합니다"
            bold
            fill={OK}
            tip={tipProps('"합계가 얼마인가요"든 "버튼 좌표를 JSON으로 주세요"든 prompt만 바꾸면 됩니다. 규칙이나 파이프라인을 새로 만들지 않습니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
