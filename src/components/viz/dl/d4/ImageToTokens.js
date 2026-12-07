import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 멀티모달 문서의 장난감 예를 그대로 쓴다.
// 작은 이미지: 2x2 밝기 [1, 0, 1, 0] -> patch 1개 -> token [0.5, 0.5] (본문 계산표와 같다)
// 큰 이미지: 4x4, 왼쪽 위 2x2만 밝다 -> 2x2 patch 4개 -> token 4개
// vision encoder는 본문처럼 생략하고 patch의 밝기 네 칸을 길이 4 벡터로 둔다.
// projector: [첫째 칸 x 0.5, 셋째 칸 x 0.5] (길이 4 -> 2). 글 token은 [1, 0].

const IMAGES = {
  small: [
    [1, 0],
    [1, 0],
  ],
  large: [
    [1, 1, 0, 0],
    [1, 1, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
};
const TEXT_TOKEN = [1, 0];
const STEPS = 5;

const patchesOf = (img) => {
  const n = img.length / 2;
  const out = [];
  for (let pr = 0; pr < n; pr += 1) {
    for (let pc = 0; pc < n; pc += 1) {
      out.push([img[2 * pr][2 * pc], img[2 * pr][2 * pc + 1], img[2 * pr + 1][2 * pc], img[2 * pr + 1][2 * pc + 1]]);
    }
  }
  return out;
};
const project = (p) => [0.5 * p[0], 0.5 * p[2]];
const tint = (v, max = 75) => `color-mix(in srgb, var(--vb) ${Math.round(v * max)}%, transparent)`;

// 좌표 설계(viewBox 540 x 458)
const W = 540;
const H = 458;
const X0 = 140; // 그림 영역 시작
const CELL = 20; // 이미지 한 칸
const GAP = 8; // 잘라 낸 patch 사이 간격
const PITCH = 96; // patch 벡터 하나의 가로 간격
const VC = 22; // 벡터 한 칸 폭
const TC = 24; // token 한 칸 폭
const ROWS = [
  {top: 8, h: 98},
  {top: 112, h: 100},
  {top: 218, h: 72},
  {top: 296, h: 72},
  {top: 374, h: 82},
];

function Box({x, y, vals, cw, ch = 26, fill, tip}) {
  return (
    <g {...tip}>
      {vals.map((v, i) => (
        <g key={i}>
          <rect
            x={x + i * cw}
            y={y}
            width={cw}
            height={ch}
            fill={fill(v)}
            stroke="var(--ifm-color-emphasis-500)"
            strokeWidth="1"
          />
          <text x={x + i * cw + cw / 2} y={y + ch / 2 + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
            {fmt(v, v === Math.round(v) ? 0 : 1)}
          </text>
        </g>
      ))}
    </g>
  );
}

export default function ImageToTokens() {
  const [size, setSize] = useState('large');
  const [step, setStep] = useState(STEPS);

  const img = IMAGES[size];
  const side = img.length;
  const patches = patchesOf(img);
  const n = patches.length;
  const tokens = patches.map(project);
  const lineLen = n + 1;
  const big = size === 'large';

  const notes = [
    `이미지는 칸마다 밝기(0 또는 1)가 있는 격자입니다. 지금은 ${side}×${side}칸이고, ${big ? '왼쪽 위 2×2칸만 밝습니다' : '왼쪽 열만 밝아 [1, 0, 1, 0]입니다'}.`,
    `이미지를 2×2칸씩 잘라 patch ${n}개를 만듭니다. 이미지가 커지면 patch가 늘어납니다.`,
    `vision encoder가 patch마다 벡터 하나를 만듭니다. 이 장난감에서는 encoder를 생략해, patch의 밝기 네 칸이 그대로 길이 4인 벡터입니다.`,
    `projector가 길이 4 벡터를 LLM 입력 길이인 2로 바꿉니다(첫째·셋째 칸 × 0.5). patch ${n}개가 token ${n}개가 됩니다.`,
    `이미지 token ${n}개가 글 token [1, 0] 옆에 한 줄로 서고, LLM은 이 ${lineLen}개를 같은 prefill에서 함께 읽습니다. ${big ? '작은 이미지로 바꾸면 줄이 짧아집니다.' : '큰 이미지로 바꾸면 줄이 길어집니다.'}`,
  ];

  const rowProps = (i) => ({
    opacity: i + 1 <= step ? 1 : 0.2,
    style: {transition: 'opacity 0.3s ease'},
  });

  const imgW = side * CELL;
  const {tipProps, tipLayer} = useSvgTip();
  const STEP_TIPS = [
    `이미지: 칸마다 밝기 0 또는 1이 있는 격자입니다. 지금은 ${side}×${side}칸입니다.`,
    `patch: 이미지를 2×2칸씩 자른 조각입니다. patch 하나가 이미지 token 하나가 됩니다.`,
    'patch 벡터: patch의 밝기 네 칸을 한 줄로 늘어놓은 길이 4 벡터입니다. 실제 모델에서는 vision encoder가 이 자리의 벡터를 만듭니다.',
    'projector: 길이 4 벡터를 LLM이 받는 길이 2로 바꾸는 행렬입니다. 이 장난감에서는 첫째 칸과 셋째 칸에 0.5를 곱해 가져옵니다.',
    'LLM 입력 줄: 이미지 token과 글 token을 한 줄로 세운 것입니다. LLM은 이 줄을 prefill에서 한꺼번에 읽습니다.',
  ];
  const tipPatchVec = (k, p) => `patch ${k + 1}의 밝기 네 칸 [${p.join(', ')}]을 길이 4 벡터로 둔 것입니다. 밝은 칸이 진한 주황입니다.`;
  const tipToken = (k, t) => `patch ${k + 1}의 token [${t.map((v) => fmt(v, v === Math.round(v) ? 0 : 1)).join(', ')}]입니다. 첫째 칸 ${fmt(patches[k][0], 0)} × 0.5, 셋째 칸 ${fmt(patches[k][2], 0)} × 0.5로 만들었습니다.`;

  return (
    <Viz
      title="이미지가 글 token 옆 한 줄에 서기까지"
      caption="설명용 장난감입니다. 이미지는 0 또는 1 밝기 격자이고, vision encoder는 본문처럼 생략해 patch의 밝기 네 칸을 그대로 길이 4 벡터로 둡니다. projector는 첫째·셋째 칸에 0.5를 곱해 길이 2로 줄이는 행렬이고, 글 token은 [1, 0]입니다. 실제 모델은 patch 수와 벡터 길이가 훨씬 큽니다(token 수 576은 예). 단계를 한 칸씩 옮기며 이미지가 어떤 모양으로 줄에 서는지 따라가고, 작은 이미지와 큰 이미지를 바꿔 이미지 token 수가 어떻게 달라지는지 보세요."
    >
      <Controls>
        <span className={s.ts}>{step}/{STEPS} 단계</span>
        <Btn onClick={() => setStep((v) => Math.max(1, v - 1))}>이전 단계</Btn>
        <Btn onClick={() => setStep((v) => (v >= STEPS ? 1 : v + 1))}>{step >= STEPS ? '처음부터' : '다음 단계'}</Btn>
        <Btn on={!big} onClick={() => setSize('small')}>작은 이미지 (2×2)</Btn>
        <Btn on={big} onClick={() => setSize('large')}>큰 이미지 (4×4)</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div style={{overflowX: 'auto'}}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{minWidth: 480}}
          role="img"
          aria-label={`${side}×${side} 이미지를 2×2칸 patch ${n}개로 자르고, patch 벡터를 projector로 길이 2 token ${n}개로 바꿔 글 token 하나와 한 줄로 세우는 5단계 그림`}
        >
          <defs>
            <marker id="itt-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0 L8 4 L0 8 z" fill="var(--ifm-color-emphasis-700)" />
            </marker>
          </defs>

          {/* 단계 표시줄 */}
          <line x1="16" y1={ROWS[0].top + 10} x2="16" y2={ROWS[4].top + 10} stroke="var(--ifm-color-emphasis-400)" strokeWidth="1.5" />

          {ROWS.map((r, i) => (
            <g key={i}>
              {step === i + 1 ? (
                <rect x="2" y={r.top - 4} width={W - 4} height={r.h} rx="8" fill="color-mix(in srgb, var(--va) 9%, transparent)" />
              ) : null}
            </g>
          ))}

          {/* 단계 번호와 이름 */}
          {[
            ['이미지', `${side}×${side}칸`],
            ['patch로', '자르기'],
            ['patch 벡터', '(encoder 자리)'],
            ['projector', '길이 4 → 2'],
            ['LLM 입력 줄', '글 token 옆'],
          ].map(([a, b], i) => (
            <g key={a} opacity={i + 1 <= step ? 1 : 0.35} {...tipProps(STEP_TIPS[i])}>
              <rect x="4" y={ROWS[i].top} width="130" height="38" fill="none" pointerEvents="all" />
              <circle cx="16" cy={ROWS[i].top + 10} r="9" fill={step === i + 1 ? 'var(--va)' : 'var(--ifm-background-color)'} stroke="var(--va)" strokeWidth="1.5" />
              <text x="16" y={ROWS[i].top + 14} textAnchor="middle" className={s.ts} style={{fill: step === i + 1 ? '#fff' : 'var(--ifm-font-color-base)', fontWeight: 700}}>
                {i + 1}
              </text>
              <text x="32" y={ROWS[i].top + 14} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>{a}</text>
              <TipMark x={32} y={ROWS[i].top + 14} text={a} size={12.5} bold anchor="start" />
              <text x="32" y={ROWS[i].top + 31} className={s.ts}>{b}</text>
            </g>
          ))}

          {/* 1단계: 이미지 */}
          <g {...rowProps(0)}>
            {img.map((row, r) =>
              row.map((v, c) => (
                <g key={`${r}-${c}`}>
                  <rect x={X0 + c * CELL} y={ROWS[0].top + 4 + r * CELL} width={CELL} height={CELL} fill={tint(v)} stroke="var(--ifm-color-emphasis-500)" strokeWidth="1" />
                  <text x={X0 + c * CELL + CELL / 2} y={ROWS[0].top + 4 + r * CELL + CELL / 2 + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>{v}</text>
                </g>
              )),
            )}
            <text x={X0 + 4 * CELL + 30} y={ROWS[0].top + 30} className={s.ts}>칸마다 밝기 0 또는 1</text>
            <text x={X0 + 4 * CELL + 30} y={ROWS[0].top + 48} className={s.ts}>{big ? '왼쪽 위 2×2칸만 밝음' : '왼쪽 열만 밝음 [1, 0, 1, 0]'}</text>
          </g>

          {/* 2단계: patch 격자 */}
          <g {...rowProps(1)}>
            {patches.map((p, k) => {
              const pr = Math.floor(k / (side / 2));
              const pc = k % (side / 2);
              const px = X0 + pc * (2 * CELL + GAP);
              const py = ROWS[1].top + 4 + pr * (2 * CELL + GAP);
              return (
                <g key={k}>
                  {[0, 1, 2, 3].map((j) => (
                    <rect
                      key={j}
                      x={px + (j % 2) * CELL}
                      y={py + Math.floor(j / 2) * CELL}
                      width={CELL}
                      height={CELL}
                      fill={tint(p[j])}
                      stroke="var(--ifm-color-emphasis-500)"
                      strokeWidth="1"
                    />
                  ))}
                  <rect x={px - 1} y={py - 1} width={2 * CELL + 2} height={2 * CELL + 2} fill="none" stroke="var(--va)" strokeWidth="2" rx="2" />
                  <text
                    x={px + CELL}
                    y={py + CELL + 5}
                    textAnchor="middle"
                    className={s.t}
                    style={{fontWeight: 700, paintOrder: 'stroke', stroke: 'var(--ifm-background-color)', strokeWidth: 3}}
                  >
                    {k + 1}
                  </text>
                </g>
              );
            })}
            <text x={X0 + 4 * CELL + 30 + GAP} y={ROWS[1].top + 30} className={s.ts}>2×2칸씩 잘라 patch {n}개</text>
            <text x={X0 + 4 * CELL + 30 + GAP} y={ROWS[1].top + 48} className={s.ts}>patch 번호는 읽는 순서</text>
          </g>

          {/* 3단계: patch 벡터 */}
          <g {...rowProps(2)}>
            {patches.map((p, k) => (
              <g key={k}>
                <text x={X0 + k * PITCH} y={ROWS[2].top + 12} className={s.ts}>patch {k + 1}</text>
                <Box x={X0 + k * PITCH} y={ROWS[2].top + 20} vals={p} cw={VC} fill={(v) => tint(v)} tip={tipProps(tipPatchVec(k, p))} />
              </g>
            ))}
          </g>

          {/* 4단계: projector 뒤 token */}
          <g {...rowProps(3)}>
            {tokens.map((t, k) => {
              const cx = X0 + k * PITCH + (4 * VC) / 2;
              return (
                <g key={k}>
                  <line x1={cx} y1={ROWS[2].top + 50} x2={cx} y2={ROWS[3].top + 18} stroke="var(--ifm-color-emphasis-700)" strokeWidth="1.5" markerEnd="url(#itt-arrow)" />
                  <g {...tipProps('W는 projector의 행렬입니다. patch 벡터에 W를 곱해 길이를 4에서 2로 줄입니다. patch마다 같은 W를 씁니다.')}>
                    <text x={cx + 6} y={ROWS[3].top + 8} className={s.ts}>× W</text>
                    <TipMark x={cx + 6} y={ROWS[3].top + 8} text="× W" size={11.5} anchor="start" />
                  </g>
                  <Box x={cx - TC} y={ROWS[3].top + 20} vals={t} cw={TC} fill={(v) => tint(v)} tip={tipProps(tipToken(k, t))} />
                </g>
              );
            })}
          </g>

          {/* 5단계: 글 token 옆 한 줄 */}
          <g {...rowProps(4)}>
            <text x={X0} y={ROWS[4].top + 12} className={s.ts}>이미지</text>
            {tokens.map((t, k) => (
              <Box key={k} x={X0 + k * (2 * TC + GAP)} y={ROWS[4].top + 18} vals={t} cw={TC} fill={(v) => tint(v)} tip={tipProps(tipToken(k, t))} />
            ))}
            <text x={X0 + n * (2 * TC + GAP) + 10} y={ROWS[4].top + 12} className={s.ts}>글 token</text>
            <Box x={X0 + n * (2 * TC + GAP) + 10} y={ROWS[4].top + 18} vals={TEXT_TOKEN} cw={TC} fill={(v) => `color-mix(in srgb, var(--va) ${Math.round(v * 60)}%, transparent)`} tip={tipProps('질문 같은 글을 token으로 바꾼 벡터입니다. 이 예에서는 [1, 0] 하나입니다. 이미지 token과 길이가 같아야 한 줄에 설 수 있습니다.')} />
            <path
              d={`M${X0} ${ROWS[4].top + 52} v6 H${X0 + n * (2 * TC + GAP) + 10 + 2 * TC} v-6`}
              fill="none"
              stroke="var(--ifm-color-emphasis-600)"
              strokeWidth="1.5"
            />
            <g {...tipProps('prefill은 LLM이 입력 token을 처음에 한꺼번에 읽는 구간입니다. 이미지 token도 글 token과 똑같이 이 구간에서 읽힙니다.')}>
              <text x={X0} y={ROWS[4].top + 72} className={s.ts}>
                LLM이 prefill에서 함께 읽는 줄: token {lineLen}개
              </text>
              <TipMark x={X0 + 38} y={ROWS[4].top + 72} text="prefill" size={11.5} anchor="start" />
            </g>
          </g>
        </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="이미지" value={`${side}×${side}칸`} />
        <Stat label="patch 수 = 이미지 token 수" value={`${n}개`} />
        <Stat label="줄 길이 (이미지 + 글 1개)" value={`${lineLen}개`} />
      </Stats>
      <Note>{notes[step - 1]}</Note>
    </Viz>
  );
}
