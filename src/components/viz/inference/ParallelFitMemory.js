import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 가중치 140GB가 80GB짜리 GPU 한 장에 들어가지 않는 상황(위)과, 장 4개에 나누는 세 방식에서 장당 몫(아래)을 보이는 정적 그림.
// 숫자는 본문과 같다. 70 x 10^9 개 x 2바이트 = 140GB, GPU 한 장 80GB, 4등분하면 장당 35GB.
// 좌표: viewBox 460 x 406. 위 패널 y 0~108(막대 스케일 2px/GB), 구분선 y 118, 방식 세 줄 y0 = 150, 240, 330(줄 간격 90).

const W = 460;
const H = 406;

const GB_PX = 2; // 위 막대: 1GB = 2px
const CAP = 80;
const MODEL = 140;
const SHARE = MODEL / 4; // 35

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BAR_X = 20;

// 아래 패널
const BOX_W = 100;
const BOX_GAP = 8;
const BOX_X0 = (W - (4 * BOX_W + 3 * BOX_GAP)) / 2; // 18
const BOX_H = 36;
const ROW_Y = [150, 240, 330];
const LAYER_COLORS = ['var(--va)', 'var(--vb)', 'var(--vc)', 'var(--vok)'];

const METHODS = [
  {
    name: '복제: 장마다 다른 batch',
    nameTip: '장마다 모델 전체를 한 벌씩 두고 서로 다른 batch를 처리하는 방식입니다(data parallelism). 장을 늘려도 장 하나가 가질 가중치는 140GB 그대로입니다.',
    note: '장마다 140GB가 필요해서 80GB를 넘습니다',
    noteBad: true,
  },
  {
    name: '행렬을 쪼갬 (tensor parallelism)',
    nameTip: '큰 행렬 하나를 4조각으로 쪼개 장마다 한 조각씩 갖고 계산하는 방식입니다. 모든 층이 4장에 걸쳐 있습니다.',
    note: '장당 35GB로 들어갑니다. 층마다 부분 결과를 더하는 통신이 생깁니다',
  },
  {
    name: '층 묶음을 나눔 (pipeline parallelism)',
    nameTip: '층을 4묶음으로 나눠 장마다 한 묶음씩 맡는 방식입니다. 입력은 1번 묶음부터 4번 묶음까지 차례로 지나갑니다.',
    note: '장당 35GB로 들어갑니다. 묶음 사이에서 중간 결과를 넘기는 통신이 생깁니다',
  },
];

function boxText(m, g) {
  if (m === 0) return ['모델 전체', '140GB'];
  if (m === 1) return ['모든 층의 1/4', '35GB'];
  return [`층 묶음 ${g + 1}`, '35GB'];
}

function boxTip(m, g) {
  if (m === 0) {
    return `GPU ${g + 1}: 모델 전체 140GB를 올려야 합니다. 이 상자는 80GB이므로 60GB가 모자랍니다.`;
  }
  if (m === 1) {
    return `GPU ${g + 1}: 모든 층의 행렬을 4조각으로 쪼갠 것 중 한 조각만 가집니다. 140GB ÷ 4 = 35GB라서 80GB 안에 들어가고 남는 자리는 KV cache 몫입니다.`;
  }
  return `GPU ${g + 1}: 층을 4묶음으로 나눈 것 중 ${g + 1}번 묶음만 가집니다. 140GB ÷ 4 = 35GB라서 80GB 안에 들어갑니다.`;
}

export default function ParallelFitMemory() {
  const {tipProps, tipLayer} = useSvgTip();
  const capPx = CAP * GB_PX; // 160
  const modelPx = MODEL * GB_PX; // 280
  const fillPx = (gb) => (Math.min(gb, CAP) / CAP) * BOX_W;

  return (
    <Viz
      title="140GB 가중치는 80GB GPU 한 장에 들어가지 않습니다"
      caption="위: 파라미터 700억 개를 bfloat16(수 하나에 2바이트)으로 두면 가중치만 140GB입니다. 아래: 같은 모델을 장 4개에 나누는 세 가지 방법에서 GPU 한 장(상자 하나가 80GB)이 가져야 하는 몫입니다. 상자 안의 색 막대가 가중치가 차지하는 만큼입니다. 층이 몇 개인지, 4등분이 딱 맞는지는 설명을 위한 단순화입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 80GB짜리 GPU 한 장의 메모리 막대와 140GB 가중치 막대를 나란히 놓아, 가중치가 60GB 넘치는 모습을 보여 준다. 아래쪽은 장 4개에 모델을 나누는 세 방법이다. 복제는 장마다 140GB가 필요해 80GB를 넘고, 행렬을 쪼개는 tensor parallelism과 층 묶음을 나누는 pipeline parallelism은 장당 35GB로 80GB 안에 들어간다."
        >
          <defs>
            <pattern id="pfmOver" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={tint(BAD, 14)} />
              <line x1="0" y1="0" x2="0" y2="6" stroke={BAD} strokeWidth="1.5" />
            </pattern>
          </defs>

          {/* ---------- 위 패널: 한 장에 안 들어감 ---------- */}
          <g {...tipProps('GPU 한 장이 가진 메모리입니다. 가중치와 KV cache가 모두 이 안에 있어야 합니다.')}>
            <text x={BAR_X} y={20} className={s.t} style={{fontWeight: 700}}>
              GPU 한 장의 메모리: 80GB
            </text>
            <TipMark x={BAR_X} y={20} text="GPU 한 장의 메모리: 80GB" bold anchor="start" />
            <rect x={BAR_X} y={26} width={capPx} height={22} rx={4} fill={tint(CA, 14)} stroke={CA} strokeWidth={1.5} />
          </g>

          <g {...tipProps('파라미터 700억 개 × 2바이트 = 140GB입니다. 가중치만 센 값이고 서빙에서는 KV cache가 더해집니다.')}>
            <text x={BAR_X} y={72} className={s.t} style={{fontWeight: 700}}>
              가중치: 700억 개 × 2바이트 = 140GB
            </text>
            <TipMark x={BAR_X} y={72} text="가중치: 700억 개 × 2바이트 = 140GB" bold anchor="start" />
          </g>
          <rect x={BAR_X} y={78} width={capPx} height={22} rx={4} fill={tint(CA, 40)} stroke={CA} strokeWidth={1.5} />
          <g {...tipProps('장에 들어가지 못하고 남는 60GB입니다. 140GB − 80GB = 60GB.')}>
            <rect x={BAR_X + capPx} y={78} width={modelPx - capPx} height={22} rx={4} fill="url(#pfmOver)" stroke={BAD} strokeWidth={1.5} />
            <rect x={BAR_X + capPx + 20} y={82} width={80} height={14} rx={4} fill={SURF} opacity={0.9} />
            <text x={BAR_X + capPx + (modelPx - capPx) / 2} y={93} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 700}}>
              60GB 넘침
            </text>
          </g>
          <line x1={BAR_X + capPx} y1={24} x2={BAR_X + capPx} y2={50} stroke={MUTED} strokeDasharray="3 3" />
          <line x1={BAR_X + capPx} y1={76} x2={BAR_X + capPx} y2={104} stroke={MUTED} strokeDasharray="3 3" />
          <text x={BAR_X + capPx + 8} y={44} className={s.ts}>
            ← 한 장의 한계
          </text>

          <line x1={8} y1={118} x2={W - 8} y2={118} stroke="var(--ifm-color-emphasis-300)" strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 장 4개에 나누기 ---------- */}
          {METHODS.map((m, mi) => {
            const y0 = ROW_Y[mi];
            return (
              <g key={m.name}>
                <g {...tipProps(m.nameTip)}>
                  <text x={6} y={y0} className={s.t} style={{fontWeight: 700}}>
                    {m.name}
                  </text>
                  <TipMark x={6} y={y0} text={m.name} bold anchor="start" />
                </g>
                {[0, 1, 2, 3].map((g) => {
                  const x = BOX_X0 + g * (BOX_W + BOX_GAP);
                  const by = y0 + 10;
                  const gb = mi === 0 ? MODEL : SHARE;
                  const color = mi === 0 ? BAD : mi === 1 ? CA : LAYER_COLORS[g];
                  const [l1, l2] = boxText(mi, g);
                  return (
                    <g key={g} {...tipProps(boxTip(mi, g))}>
                      <rect x={x} y={by} width={BOX_W} height={BOX_H} rx={5} fill={SURF} stroke={mi === 0 ? BAD : MUTED} strokeWidth={mi === 0 ? 2 : 1.2} pointerEvents="all" />
                      <rect x={x + 1} y={by + 1} width={Math.max(fillPx(gb) - 2, 0)} height={BOX_H - 2} rx={4} fill={tint(color, 38)} />
                      <text x={x + BOX_W / 2} y={by + 15} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                        {l1}
                      </text>
                      <text x={x + BOX_W / 2} y={by + 29} textAnchor="middle" className={s.ts} style={{fill: mi === 0 ? BAD : 'var(--ifm-font-color-base)', fontWeight: mi === 0 ? 700 : 400}}>
                        {l2}
                      </text>
                    </g>
                  );
                })}
                <text x={6} y={y0 + 10 + BOX_H + 18} className={s.ts} style={{fill: m.noteBad ? BAD : OK, fontWeight: 600}}>
                  {m.note}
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
