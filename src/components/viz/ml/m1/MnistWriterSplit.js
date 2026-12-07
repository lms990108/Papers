import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 학습과 시험을 나누는 세 방식을 위에서 아래로 비교하는 정적 그림.
// 1) NIST 원래 분할: 출처로 나눔(SD-3 학습, SD-1 시험), 2) MNIST: 두 출처를 섞되 SD-1 작가 500명을 250명씩 나눔, 3) 장을 무작위로 섞으면 같은 작가가 양쪽에 들어감.
// 색: 학습 파랑(--va), 시험 보라(--vc), 나쁜 경우 빨강(--vbad). 작가 칩 A~E는 다섯 색.
// 좌표: viewBox 460 x 426. 구역 세 개, 구분선 y 108, 270.

const W = 460;
const H = 426;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CTR = 'var(--va)';
const CTE = 'var(--vc)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X0 = 16;
const BAR_X = 62; // 막대 시작
const BAR_W = W - 16 - BAR_X; // 382

// 1) 출처로 나눔
const S1_TITLE_Y = 18;
const S1_Y = 30;
const S1_H = 44;
const S1_NOTE_Y = 94;

const DIV1_Y = 108;

// 2) MNIST
const S2_TITLE_Y = 132;
const S2_TR_Y = 144;
const S2_TE_Y = 204;
const S2_BAR_H = 30;
const S2_NOTE_Y = 256;
const SD3_W = 110;

const DIV2_Y = 270;

// 3) 무작위로 섞음
const S3_TITLE_Y = 294;
const S3_TR_Y = 306;
const S3_TE_Y = 348;
const S3_H = 30;
const S3_NOTE_Y1 = 406;
const CHIP = 36;
const CHIP_GAP = 8;

const WRITERS = [
  {k: 'A', c: 'var(--va)'},
  {k: 'B', c: 'var(--vb)'},
  {k: 'C', c: 'var(--vc)'},
  {k: 'D', c: 'var(--vok)'},
  {k: 'E', c: 'var(--ifm-color-emphasis-600)'},
];
const wr = (k) => WRITERS.find((w) => w.k === k);
const TRAIN_PAGES = ['A', 'B', 'C', 'D', 'A', 'E'];
const TEST_PAGES = ['C', 'A', 'B', 'E', 'D', 'B'];

function Block({x, y, w, h, fill, stroke, l1, l2, tip, tipProps, dash}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={fill} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} pointerEvents="all" />
      <text x={x + w / 2} y={y + (l2 ? h / 2 - 3 : h / 2 + 4.5)} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{l1}</text>
      {l2 ? (
        <text x={x + w / 2} y={y + h / 2 + 13} textAnchor="middle" className={s.ts}>{l2}</text>
      ) : null}
    </g>
  );
}

function Label({x, y, text, tip, tipProps, color = BASE, w = 44}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x - 2} y={y - 14} width={w} height={20} fill="none" pointerEvents="all" />
      <text x={x} y={y} className={s.t} style={{fontWeight: 700, fill: color}}>{text}</text>
      <TipMark x={x} y={y} text={text} bold anchor="start" />
    </g>
  );
}

export default function MnistWriterSplit() {
  const {tipProps, tipLayer} = useSvgTip();
  const half = (BAR_W - SD3_W) / 2;

  return (
    <Viz
      title="학습과 시험을 나누는 세 가지 방법"
      caption="맨 위는 NIST가 원래 정한 분할, 가운데는 MNIST의 분할, 맨 아래는 장을 무작위로 섞어 나눴을 때 생기는 문제입니다. 작가 칩 A~E는 설명을 위해 만든 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 NIST의 원래 분할로, 직원의 깨끗한 글씨 SD-3으로 학습하고 고등학생의 어려운 글씨 SD-1로 시험해 오류가 높아도 방법 탓인지 시험 난이도 탓인지 알 수 없다. 가운데는 MNIST의 분할로, 두 출처를 학습과 시험에 섞되 SD-1의 작가 500명 중 앞 250명은 학습에, 나머지 250명은 시험에 넣어 작가가 겹치지 않는다. 아래쪽은 장을 무작위로 섞은 경우로, 같은 작가의 글씨가 학습과 시험에 모두 들어가 시험 필체를 이미 본 셈이라 오류가 낮게 나온다."
        >
          {/* ---------- 1) 출처로 나눔 ---------- */}
          <g {...tipProps('NIST가 정한 원래 분할입니다. 출처 자체가 학습과 시험으로 갈립니다.')}>
            <rect x={X0 - 4} y={S1_TITLE_Y - 15} width={200} height={20} fill="none" pointerEvents="all" />
            <text x={X0} y={S1_TITLE_Y} className={s.t} style={{fontWeight: 700}}>NIST 원래 분할: 출처로 나눔</text>
            <TipMark x={X0} y={S1_TITLE_Y} text="NIST 원래 분할: 출처로 나눔" bold anchor="start" />
          </g>
          <Block x={X0} y={S1_Y} w={(W - 2 * X0 - 12) / 2} h={S1_H} fill={tint(CTR, 14)} stroke={CTR} l1="학습: SD-3" l2="직원의 깨끗한 글씨" tip="SD-3은 미국 인구조사국 직원이 쓴 글씨입니다. 비교적 깨끗하고 읽기 쉽습니다." tipProps={tipProps} />
          <Block x={X0 + (W - 2 * X0 - 12) / 2 + 12} y={S1_Y} w={(W - 2 * X0 - 12) / 2} h={S1_H} fill={tint(CTE, 14)} stroke={CTE} l1="시험: SD-1" l2="고등학생의 어려운 글씨" tip="SD-1은 고등학생이 쓴 글씨입니다. 읽기 어려운 글씨가 많습니다." tipProps={tipProps} />
          <g {...tipProps('학습 글씨와 시험 글씨의 난이도가 다르면, 오류가 높게 나왔을 때 방법이 나빠서인지 시험이 어려워서인지 알 수 없습니다.')}>
            <rect x={X0} y={S1_NOTE_Y - 14} width={W - 2 * X0} height={20} fill="none" pointerEvents="all" />
            <text x={W / 2} y={S1_NOTE_Y} textAnchor="middle" className={s.ts}>오류가 높아도 방법 탓인지 시험이 어려워서인지 알 수 없음</text>
          </g>

          <line x1={16} y1={DIV1_Y} x2={W - 16} y2={DIV1_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 2) MNIST ---------- */}
          <g {...tipProps('MNIST의 분할입니다. 두 출처를 학습과 시험에 섞되, 작가는 겹치지 않게 나눴습니다.')}>
            <rect x={X0 - 4} y={S2_TITLE_Y - 15} width={300} height={20} fill="none" pointerEvents="all" />
            <text x={X0} y={S2_TITLE_Y} className={s.t} style={{fontWeight: 700}}>MNIST: 출처는 섞고 작가는 나눔</text>
            <TipMark x={X0} y={S2_TITLE_Y} text="MNIST: 출처는 섞고 작가는 나눔" bold anchor="start" />
          </g>
          <Label x={X0} y={S2_TR_Y + 20} text="학습" color={CTR} tip="학습 집합입니다." tipProps={tipProps} />
          <Label x={X0} y={S2_TE_Y + 20} text="시험" color={CTE} tip="시험 집합입니다." tipProps={tipProps} />
          <Block x={BAR_X} y={S2_TR_Y} w={SD3_W - 4} h={S2_BAR_H} fill={tint(CTR, 8)} stroke={CTR} l1="SD-3" tip="학습 집합에 들어간 SD-3의 글씨입니다." tipProps={tipProps} dash="4 3" />
          <Block x={BAR_X + SD3_W} y={S2_TR_Y} w={BAR_W - SD3_W} h={S2_BAR_H} fill={tint(CTR, 18)} stroke={CTR} l1="SD-1 작가 앞 250명" tip="SD-1 작가 500명 중 앞 250명의 글씨를 학습에 넣었습니다." tipProps={tipProps} />
          <Block x={BAR_X} y={S2_TE_Y} w={SD3_W - 4} h={S2_BAR_H} fill={tint(CTE, 8)} stroke={CTE} l1="SD-3" tip="시험 집합에 들어간 SD-3의 글씨입니다. 학습의 SD-3과는 다른 글씨입니다." tipProps={tipProps} dash="4 3" />
          <Block x={BAR_X + SD3_W} y={S2_TE_Y} w={BAR_W - SD3_W} h={S2_BAR_H} fill={tint(CTE, 18)} stroke={CTE} l1="SD-1 작가 나머지 250명" tip="SD-1 작가 500명 중 나머지 250명의 글씨를 시험에 넣었습니다. 학습에 들어간 작가는 한 명도 없습니다." tipProps={tipProps} />
          <g {...tipProps('같은 작가의 글씨는 학습과 시험 중 한쪽에만 있습니다. 시험 필체를 학습에서 미리 보지 못하게 하려는 것입니다.')}>
            <rect x={X0} y={S2_TR_Y + S2_BAR_H + 2} width={W - 2 * X0} height={S2_TE_Y - S2_TR_Y - S2_BAR_H - 4} fill="none" pointerEvents="all" />
            <text x={BAR_X + SD3_W + (BAR_W - SD3_W) / 2} y={S2_TR_Y + S2_BAR_H + 16} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>같은 작가가 양쪽에 없음</text>
            <TipMark x={BAR_X + SD3_W + (BAR_W - SD3_W) / 2} y={S2_TR_Y + S2_BAR_H + 16} text="같은 작가가 양쪽에 없음" size={11.5} bold />
          </g>
          <g {...tipProps('난이도가 섞인 두 출처가 양쪽에 모두 들어 있어서, 시험 점수가 한 출처의 난이도에 끌려가지 않습니다.')}>
            <rect x={X0} y={S2_NOTE_Y - 14} width={W - 2 * X0} height={20} fill="none" pointerEvents="all" />
            <text x={W / 2} y={S2_NOTE_Y} textAnchor="middle" className={s.ts}>두 출처가 학습과 시험 양쪽에 들어 있음</text>
          </g>

          <line x1={16} y1={DIV2_Y} x2={W - 16} y2={DIV2_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 3) 장을 무작위로 섞음 ---------- */}
          <g {...tipProps('작가를 따지지 않고 글씨 한 장 한 장을 무작위로 학습과 시험에 나눈 경우입니다.')}>
            <rect x={X0 - 4} y={S3_TITLE_Y - 15} width={300} height={20} fill="none" pointerEvents="all" />
            <text x={X0} y={S3_TITLE_Y} className={s.t} style={{fontWeight: 700}}>장을 무작위로 섞으면</text>
            <TipMark x={X0} y={S3_TITLE_Y} text="장을 무작위로 섞으면" bold anchor="start" />
          </g>
          <Label x={X0} y={S3_TR_Y + 20} text="학습" color={CTR} tip="학습 집합입니다." tipProps={tipProps} />
          <Label x={X0} y={S3_TE_Y + 20} text="시험" color={CTE} tip="시험 집합입니다." tipProps={tipProps} />
          {TRAIN_PAGES.map((k, i) => (
            <g key={`tr-${i}`} {...tipProps(`작가 ${k}가 쓴 글씨 한 장이 학습에 들어 있습니다.`)}>
              <rect x={BAR_X + i * (CHIP + CHIP_GAP)} y={S3_TR_Y} width={CHIP} height={S3_H} rx={6} fill={tint(wr(k).c, 20)} stroke={wr(k).c} strokeWidth={1.5} pointerEvents="all" />
              <text x={BAR_X + i * (CHIP + CHIP_GAP) + CHIP / 2} y={S3_TR_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{k}</text>
            </g>
          ))}
          {TEST_PAGES.map((k, i) => (
            <g key={`te-${i}`} {...tipProps(`작가 ${k}가 쓴 글씨 한 장이 시험에 들어 있습니다. 작가 ${k}의 필체는 학습에서 이미 본 것입니다.`)}>
              <rect x={BAR_X + i * (CHIP + CHIP_GAP)} y={S3_TE_Y} width={CHIP} height={S3_H} rx={6} fill={tint(wr(k).c, 20)} stroke={wr(k).c} strokeWidth={1.5} pointerEvents="all" />
              <text x={BAR_X + i * (CHIP + CHIP_GAP) + CHIP / 2} y={S3_TE_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{k}</text>
            </g>
          ))}
          <g {...tipProps('시험에 있는 작가가 모두 학습에도 있습니다. 시험 필체를 학습에서 이미 본 셈이라, 시험 오류가 실제보다 낮게 나옵니다.')}>
            <rect x={BAR_X + 6 * (CHIP + CHIP_GAP) + 2} y={S3_TR_Y} width={W - 16 - (BAR_X + 6 * (CHIP + CHIP_GAP) + 2)} height={S3_TE_Y + S3_H - S3_TR_Y} rx={8} fill={tint(CBAD, 8)} stroke={CBAD} strokeWidth={1.5} pointerEvents="all" />
            <text x={BAR_X + 6 * (CHIP + CHIP_GAP) + 2 + (W - 16 - (BAR_X + 6 * (CHIP + CHIP_GAP) + 2)) / 2} y={S3_TR_Y + 30} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CBAD}}>같은 작가</text>
            <text x={BAR_X + 6 * (CHIP + CHIP_GAP) + 2 + (W - 16 - (BAR_X + 6 * (CHIP + CHIP_GAP) + 2)) / 2} y={S3_TR_Y + 46} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CBAD}}>A~E가 양쪽에</text>
          </g>
          <g {...tipProps('시험 필체를 학습에서 이미 본 셈이라 오류가 낮게 나옵니다. 사용자 한 명의 대화가 학습과 평가에 같이 들어가는 경우와 같은 누수입니다.')}>
            <rect x={X0} y={S3_NOTE_Y1 - 14} width={W - 2 * X0} height={20} fill="none" pointerEvents="all" />
            <text x={W / 2} y={S3_NOTE_Y1} textAnchor="middle" className={s.ts}>시험 필체를 학습에서 이미 본 셈이라 오류가 낮게 나옴</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
