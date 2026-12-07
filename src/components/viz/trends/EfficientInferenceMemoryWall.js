import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 70B 모델을 서비스에 올릴 때의 두 문제(메모리, 속도)와 단순한 대응 셋의 한계를 보여 주는 정적 그림 (효율적 추론 문서의 한계 절).
// 위: GPU 한 장(80GB)과 fp16 가중치(140GB)를 같은 눈금의 막대로 비교한다. 가운데: token 하나마다 가중치 전체를 읽는다.
// 아래: 세 가지 대응과 각각의 한계.
// 색: 가중치는 파랑(--va), 넘치는 부분은 빨강(--vbad), 읽기는 보라(--vc), 새 token은 초록(--vok).
// 좌표: viewBox 440 x 352. 메모리 패널 y 0~118, 속도 패널 y 132~236, 대응 패널 y 250~346.

const W = 440;
const H = 352;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CC = 'var(--vc)';
const CBAD = 'var(--vbad)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 메모리 패널: 1GB = PX_GB px
const PX_GB = 2.6;
const BAR_X = 14;
const GPU_GB = 80;
const W_GB = 140;
const BAR_H = 22;
const M_HEAD_Y = 18;
const GPU_LAB_Y = 40;
const GPU_Y = 46;
const WT_LAB_Y = 84;
const WT_Y = 90;
const LIMIT_X = BAR_X + GPU_GB * PX_GB; // 80GB 선

// 속도 패널
const DIV1_Y = 126;
const S_HEAD_Y = 146;
const S_Y0 = 156;
const S_STEP = 26;
const S_LAB_W = 56;
const S_BAR_X = BAR_X + S_LAB_W + 6; // 76
const S_BAR_W = 270;
const S_CHIP_X = S_BAR_X + S_BAR_W + 8; // 354
const S_CHIP_W = 56;
const S_BH = 20;
const S_NOTE_Y = S_Y0 + 3 * S_STEP + 8; // 242

// 대응 패널
const DIV2_Y = 256;
const C_HEAD_Y = 276;
const CARD_Y = 286;
const CARD_H = 56;
const CARD_W = 132;
const CARD_GAP = 12;
const CARD_X0 = 10;

const CARDS = [
  {head: 'GPU 여러 장', l1: '장비 비용이 늘고', l2: '장 사이 통신 생김', tip: 'GPU를 여러 장 묶으면 140GB가 들어갑니다. 대신 장비 비용이 장 수만큼 늘고, 장 사이로 계산 중간값을 주고받는 통신이 생깁니다.'},
  {head: '작은 모델', l1: '어려운 요청에서', l2: '품질이 떨어짐', tip: '처음부터 작은 모델을 쓰면 가중치가 작아 한 장에 들어갑니다. 대신 여러 단계를 거쳐야 하는 어려운 요청에서 품질이 떨어집니다.'},
  {head: '큰 모델만 쓰기', l1: '쉬운 요청도', l2: '큰 모델 비용을 냄', tip: '모든 요청을 큰 모델로 보내면 품질은 지킵니다. 대신 "안녕하세요" 같은 쉬운 요청도 큰 모델의 메모리와 시간을 씁니다.'},
];

const TIP_GPU = 'GPU 한 장의 메모리입니다. 80GB짜리를 가정했습니다. 가중치뿐 아니라 KV cache도 이 안에 들어가야 합니다.';
const TIP_LIMIT = '80GB 선입니다. 이 선 오른쪽의 가중치는 GPU 한 장에 올라가지 못합니다.';
const TIP_WT_OK = '가중치 중 GPU 80GB 안에 들어가는 부분입니다.';
const TIP_WT_OVER = '들어가지 못하는 나머지 60GB입니다. 140GB에서 80GB를 뺀 값입니다.';
const TIP_WT_CALC = '파라미터 70B는 700억 개입니다. fp16은 하나를 2바이트로 저장하므로 700억 × 2바이트 = 140GB입니다.';
const TIP_READ = '가중치 전체를 메모리에서 읽는 구간입니다. decode는 token 하나를 만들 때마다 가중치 전체를 처음부터 끝까지 읽습니다.';
const TIP_TOKEN = '이 읽기가 끝나야 나오는 token 하나입니다. 가중치가 클수록 읽는 시간이 길어서 token 사이 간격(TPOT)이 길어집니다.';
const TIP_ROW = (n) => `${n}번째 token을 만드는 과정입니다. 앞 token과 똑같이 가중치 전체를 다시 읽습니다.`;

export default function EfficientInferenceMemoryWall() {
  const {tipProps, tipLayer} = useSvgTip();
  const overW = (W_GB - GPU_GB) * PX_GB;

  return (
    <Viz
      title="70B 모델을 서비스에 올리면 생기는 두 문제"
      caption="위: 70B 모델의 가중치(fp16)는 140GB라 GPU 한 장(80GB)에 들어가지 않습니다. 가운데: decode는 token을 하나 만들 때마다 가중치 전체를 읽어서, 가중치가 클수록 token 사이 간격이 길어집니다. 아래: 단순한 대응 세 가지와 각각의 한계입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 GPU 한 장의 메모리 80GB와 70B 모델의 fp16 가중치 140GB를 같은 눈금의 막대로 비교한 것이다. 가중치는 80GB를 넘는 60GB가 들어가지 못한다. 가운데 그림은 token 1, 2, 3을 만들 때마다 가중치 전체를 읽는 모습이다. 아래에는 GPU 여러 장 묶기, 작은 모델 쓰기, 큰 모델만 쓰기 세 가지 대응이 있고 각각 장비 비용과 통신, 어려운 요청의 품질 저하, 쉬운 요청의 불필요한 비용이라는 한계가 있다."
        >
          <defs>
            <marker id="mwArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위: 메모리 ---------- */}
          <text x={14} y={M_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
            메모리: 가중치가 들어가는가
          </text>

          <g {...tipProps(TIP_GPU)}>
            <text x={BAR_X} y={GPU_LAB_Y} className={s.ts} style={{fontWeight: 700}}>
              GPU 한 장의 메모리 80GB
            </text>
            <TipMark x={BAR_X} y={GPU_LAB_Y} text="GPU 한 장의 메모리 80GB" size={11.5} bold anchor="start" />
            <rect x={BAR_X} y={GPU_Y} width={GPU_GB * PX_GB} height={BAR_H} rx={3} fill={tint(MUTED, 12)} stroke={MUTED} strokeWidth={1.5} />
          </g>

          <g {...tipProps(TIP_WT_CALC)}>
            <text x={BAR_X} y={WT_LAB_Y} className={s.ts} style={{fontWeight: 700}}>
              70B 가중치, fp16: 700억 × 2바이트 = 140GB
            </text>
            <TipMark x={BAR_X} y={WT_LAB_Y} text="70B 가중치, fp16: 700억 × 2바이트 = 140GB" size={11.5} bold anchor="start" />
          </g>
          <g {...tipProps(TIP_WT_OK)}>
            <rect x={BAR_X} y={WT_Y} width={GPU_GB * PX_GB} height={BAR_H} rx={3} fill={tint(CA, 30)} stroke={CA} strokeWidth={1.5} />
            <text x={BAR_X + (GPU_GB * PX_GB) / 2} y={WT_Y + 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              80GB
            </text>
          </g>
          <g {...tipProps(TIP_WT_OVER)}>
            <rect x={LIMIT_X} y={WT_Y} width={overW} height={BAR_H} rx={3} fill={tint(CBAD, 26)} stroke={CBAD} strokeWidth={1.5} />
            <text x={LIMIT_X + overW / 2} y={WT_Y + 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CBAD}}>
              60GB 넘침
            </text>
            <TipMark x={LIMIT_X + overW / 2} y={WT_Y + 15} text="60GB 넘침" size={11.5} bold />
          </g>

          {/* 80GB 선: 두 막대를 가로지른다(가운데 라벨 글자는 피한다) */}
          <g {...tipProps(TIP_LIMIT)}>
            {[
              [GPU_Y - 3, GPU_Y + BAR_H + 3],
              [WT_Y - 3, WT_Y + BAR_H + 3],
            ].map(([y1, y2], n) => (
              <g key={`lim-${n}`}>
                <line x1={LIMIT_X} y1={y1} x2={LIMIT_X} y2={y2} stroke={MUTED} strokeWidth={1.5} strokeDasharray="4 3" />
                <line x1={LIMIT_X} y1={y1} x2={LIMIT_X} y2={y2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
              </g>
            ))}
          </g>
          <text x={LIMIT_X} y={GPU_LAB_Y} textAnchor="middle" className={s.ts}>
            80GB 선
          </text>

          <line x1={16} y1={DIV1_Y} x2={W - 16} y2={DIV1_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 가운데: 속도 ---------- */}
          <text x={14} y={S_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
            속도: token마다 가중치 전체를 읽음
          </text>
          {[1, 2, 3].map((n, i) => {
            const y = S_Y0 + i * S_STEP;
            return (
              <g key={`sr-${n}`}>
                <g {...tipProps(TIP_ROW(n))}>
                  <text x={BAR_X} y={y + 15} className={s.ts} style={{fontWeight: 700}}>
                    token {n}
                  </text>
                  <TipMark x={BAR_X} y={y + 15} text={`token ${n}`} size={11.5} bold anchor="start" />
                </g>
                <g {...tipProps(TIP_READ)}>
                  <rect x={S_BAR_X} y={y} width={S_BAR_W} height={S_BH} rx={3} fill={tint(CC, 24)} stroke={CC} strokeWidth={1.5} />
                  <text x={S_BAR_X + S_BAR_W / 2} y={y + 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                    가중치 전체 읽기
                  </text>
                  <TipMark x={S_BAR_X + S_BAR_W / 2} y={y + 15} text="가중치 전체 읽기" size={11.5} bold />
                </g>
                <line x1={S_BAR_X + S_BAR_W + 1} y1={y + S_BH / 2} x2={S_CHIP_X - 1} y2={y + S_BH / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#mwArrow)" />
                <g {...tipProps(TIP_TOKEN)}>
                  <rect x={S_CHIP_X} y={y} width={S_CHIP_W} height={S_BH} rx={6} fill={tint(COK, 22)} stroke={COK} strokeWidth={1.5} />
                  <text x={S_CHIP_X + S_CHIP_W / 2} y={y + 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                    token {n}
                  </text>
                  <TipMark x={S_CHIP_X + S_CHIP_W / 2} y={y + 15} text={`token ${n}`} size={11.5} bold />
                </g>
              </g>
            );
          })}
          <text x={W / 2} y={S_NOTE_Y + 4} textAnchor="middle" className={s.ts}>
            그동안 이 GPU를 다른 요청이 쓰지 못합니다
          </text>

          <line x1={16} y1={DIV2_Y} x2={W - 16} y2={DIV2_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 단순한 대응 셋 ---------- */}
          <text x={14} y={C_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
            단순한 대응 세 가지와 한계
          </text>
          {CARDS.map((c, i) => {
            const x = CARD_X0 + i * (CARD_W + CARD_GAP);
            return (
              <g key={`card-${i}`} {...tipProps(c.tip)}>
                <rect x={x} y={CARD_Y} width={CARD_W} height={CARD_H} rx={8} fill={SURF} stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
                <text x={x + CARD_W / 2} y={CARD_Y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                  {c.head}
                </text>
                <TipMark x={x + CARD_W / 2} y={CARD_Y + 18} text={c.head} size={12.5} bold />
                <text x={x + CARD_W / 2} y={CARD_Y + 35} textAnchor="middle" className={s.ts} style={{fill: CBAD}}>
                  {c.l1}
                </text>
                <text x={x + CARD_W / 2} y={CARD_Y + 49} textAnchor="middle" className={s.ts} style={{fill: CBAD}}>
                  {c.l2}
                </text>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
