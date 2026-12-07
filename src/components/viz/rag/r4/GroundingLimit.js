import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 질문 "연차는 며칠인가요?"를 세 가지 방식으로 모델에 줄 때 무엇이 들어가고 무엇이 나오는지 비교하는 정적 그림.
// 사내 규정(청크)에는 20일, 모델이 학습으로 아는 일반 상식은 15일이라고 둔 설명용 예다. 모델의 출력도 설명용이다.
// 색: 지시 보라(--vc), 근거 청크 파랑(--va), 질문은 회색, 틀린 답 빨강(--vbad), 근거를 따른 답 초록(--vok), 갈림 주황(--vb).
// 좌표: viewBox 460 x 566. 위쪽 설정 줄 y 6~34, 그 아래 행 세 개는 행 높이를 차례로 더해 계산한다.

const W = 460;
const H = 566;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BOX_X = 12;
const BOX_W = W - 24;
const LINE_H = 18;
const SEG_PAD = 5;
const TAG_W = 34;
const TXT_X = BOX_X + TAG_W + 16;

const KIND = {
  rule: {tag: '지시', color: 'var(--vc)', tip: '모델이 따를 규칙을 적은 부분입니다. 근거만 쓰라는 말과 인용 형식을 여기에 적습니다. system prompt에 넣는 경우가 많습니다.'},
  chunk: {tag: '근거', color: 'var(--va)', tip: '검색으로 고른 청크입니다. 번호를 붙여 근거로 구획하면 모델이 어느 글을 가리키는지 알 수 있습니다.'},
  ask: {tag: '질문', color: MUTED, tip: '사용자가 던진 질문입니다. 모델은 이 뒤에서부터 token을 이어 갑니다.'},
};

const TIP_FACT = '사내 규정 청크에 적힌 값입니다. 정답이 되어야 하는 값이고, 질문이 올 때마다 검색이 이 청크를 찾아 줍니다.';
const TIP_PRIOR = '모델이 학습하면서 익힌 일반 상식입니다. 이 회사 규정이 아니라서 사내 규정과 다를 수 있습니다.';
const TIP_MODEL = '모델이 입력을 읽고 다음 token을 이어서 답을 쓰는 단계입니다. 모델 안의 값은 바뀌지 않고 입력만 달라집니다.';

const ROWS = [
  {
    num: '1',
    title: '질문만 보냄',
    titleTip: '검색한 청크 없이 질문 한 줄만 prompt로 보내는 경우입니다.',
    segs: [{kind: 'ask', lines: ['연차는 며칠인가요?']}],
    outs: [{text: '15일입니다', color: 'var(--vbad)', tip: '모델이 학습으로 아는 일반 상식(15일)을 그럴듯하게 말한 답입니다. 사내 규정은 20일이라 틀렸고, 모델은 모르는 내용도 지어낼 수 있습니다.'}],
    sep: null,
    verdict: '규정을 읽지 못해 아는 값을 그럴듯하게 지어냄',
    verdictColor: 'var(--vbad)',
    verdictTip: '모델은 사내 규정을 학습하지 않았으므로, 모르는 내용을 일반 상식으로 채워 답할 수 있습니다.',
  },
  {
    num: '2',
    title: '청크를 질문 앞에 붙이기만 함',
    titleTip: '검색한 청크를 질문 앞에 이어 붙이기만 하고 따로 지시를 적지 않은 경우입니다.',
    segs: [
      {kind: 'chunk', lines: ['연차는 20일입니다.']},
      {kind: 'ask', lines: ['연차는 며칠인가요?']},
    ],
    outs: [
      {text: '20일입니다', color: 'var(--vok)', tip: '청크를 따른 답입니다. 이렇게 나올 수도 있습니다.'},
      {text: '15일입니다', color: 'var(--vbad)', tip: '모델이 아는 일반 상식을 따른 답입니다. 청크를 따르라는 지시가 없으면 이렇게 나올 수도 있습니다.'},
    ],
    sep: '또는',
    sepTip: '같은 입력에서 어느 쪽이 나올지 보장이 없습니다.',
    verdict: '청크와 상식 중 어느 쪽을 따를지 보장이 없고, 출처 표시도 없음',
    verdictColor: 'var(--vb)',
    verdictTip: '청크에는 20일이, 모델이 아는 상식에는 15일이 있으면 어느 쪽으로 답할지 정할 기준이 없습니다. 어느 청크에서 나온 말인지도 알 수 없어 틀려도 확인할 길이 없습니다.',
  },
  {
    num: '3',
    title: '그라운딩: 지시와 근거 번호를 붙임',
    titleTip: '청크를 번호 붙은 근거로 구획하고, 근거만 쓰라는 지시와 인용 형식을 함께 적는 경우입니다.',
    segs: [
      {kind: 'rule', lines: ['다음 글만 근거로 답하세요. 글에 없으면', '모른다고 하세요. 답에 근거 번호를 붙이세요.']},
      {kind: 'chunk', lines: ['[1] 연차는 20일입니다.']},
      {kind: 'ask', lines: ['연차는 며칠인가요?']},
    ],
    outs: [{text: '20일입니다 [1]', color: 'var(--vok)', tip: '근거 [1]을 따라 쓴 답입니다. 끝의 [1]은 어느 청크에서 나온 말인지 알려 주는 인용 번호입니다.'}],
    sep: null,
    verdict: '답이 근거에 붙들리고, 번호로 출처를 확인할 수 있음',
    verdictColor: 'var(--vok)',
    verdictTip: '번호가 입력에 없는 청크를 가리키면 지어낸 인용으로 잡아낼 수 있습니다. 다만 지시는 입력 글일 뿐이라 모델이 어길 수도 있어서 확인은 따로 해야 합니다.',
  },
];

const segH = (seg) => seg.lines.length * LINE_H + SEG_PAD * 2;
const boxH = (row) => row.segs.reduce((a, g) => a + segH(g), 0);
const ROW_GAP = 14;
const HEAD_H = 24; // 행 제목 높이
const ARROW_H = 24;
const OUT_H = 28;
const VERD_H = 22;
const rowH = (row) => HEAD_H + boxH(row) + ARROW_H + OUT_H + VERD_H;
const SETUP_H = 38;

export default function GroundingLimit() {
  const {tipProps, tipLayer} = useSvgTip();
  let y = SETUP_H + 12;
  const rows = ROWS.map((row) => {
    const top = y;
    y += rowH(row) + ROW_GAP;
    return {row, top};
  });

  return (
    <Viz
      title="같은 질문을 세 가지 방식으로 모델에 줄 때"
      caption="질문은 모두 연차는 며칠인가요?입니다. 사내 규정에는 20일, 모델이 학습으로 아는 일반 상식에는 15일이 있다고 둔 설명용 예이고, 모델이 내놓는 답도 설명을 위한 값입니다. 실제 모델은 prompt에 따라 다르게 답할 수 있습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="같은 질문 연차는 며칠인가요를 세 방식으로 모델에 주는 그림. 사내 규정은 20일, 모델의 일반 상식은 15일이다. 첫째, 질문만 보내면 모델이 15일이라고 지어낸다. 둘째, 청크를 질문 앞에 붙이기만 하면 20일이나 15일 중 어느 쪽이 나올지 보장이 없고 출처도 없다. 셋째, 근거만 쓰라는 지시와 번호 붙은 근거 청크를 함께 주면 20일입니다 [1]처럼 근거를 따르고 번호로 출처를 확인할 수 있다."
        >
          <defs>
            <marker id="grlArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 설정: 정답과 모델의 상식 ---------- */}
          <g {...tipProps(TIP_FACT)}>
            <rect x={12} y={6} width={212} height={28} rx={14} fill={tint('var(--va)', 14)} stroke="var(--va)" strokeWidth={1.5} />
            <text x={118} y={24} textAnchor="middle" className={s.t}>
              사내 규정(청크): 20일
            </text>
            <TipMark x={118} y={24} text="사내 규정(청크): 20일" />
          </g>
          <g {...tipProps(TIP_PRIOR)}>
            <rect x={236} y={6} width={212} height={28} rx={14} fill={tint('var(--vb)', 14)} stroke="var(--vb)" strokeWidth={1.5} />
            <text x={342} y={24} textAnchor="middle" className={s.t}>
              모델이 아는 일반 상식: 15일
            </text>
            <TipMark x={342} y={24} text="모델이 아는 일반 상식: 15일" />
          </g>

          {rows.map(({row, top}, ri) => {
            const bTop = top + HEAD_H;
            const bH = boxH(row);
            const arrowTop = bTop + bH;
            const outTop = arrowTop + ARROW_H;
            let sy = bTop;
            return (
              <g key={`row-${row.num}`}>
                {ri > 0 ? <line x1={12} y1={top - ROW_GAP / 2 - 2} x2={W - 12} y2={top - ROW_GAP / 2 - 2} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" /> : null}
                {/* 행 제목 */}
                <g {...tipProps(row.titleTip)}>
                  <circle cx={19} cy={top + 12} r={9} fill={tint('var(--va)', 18)} stroke="var(--va)" strokeWidth={1.5} />
                  <text x={19} y={top + 16} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
                    {row.num}
                  </text>
                  <text x={34} y={top + 17} className={s.t} style={{fontWeight: 700}}>
                    {row.title}
                  </text>
                  <TipMark x={34} y={top + 17} text={row.title} bold anchor="start" />
                </g>

                {/* 입력 상자: 지시 / 근거 / 질문 */}
                <rect x={BOX_X} y={bTop} width={BOX_W} height={bH} rx={8} fill={SURF} stroke={LINE} strokeWidth={1.5} />
                {row.segs.map((seg, si) => {
                  const k = KIND[seg.kind];
                  const h = segH(seg);
                  const segTop = sy;
                  sy += h;
                  return (
                    <g key={`seg-${row.num}-${si}`} {...tipProps(k.tip)}>
                      <rect x={BOX_X + 1} y={segTop + (si === 0 ? 1 : 0)} width={BOX_W - 2} height={h - (si === 0 ? 1 : 0) - (si === row.segs.length - 1 ? 1 : 0)} fill={tint(k.color, seg.kind === 'ask' ? 6 : 12)} />
                      {si > 0 ? <line x1={BOX_X} y1={segTop} x2={BOX_X + BOX_W} y2={segTop} stroke={LINE} strokeWidth={1} /> : null}
                      <rect x={BOX_X + 8} y={segTop + SEG_PAD + 1} width={TAG_W} height={16} rx={8} fill={SURF} stroke={k.color} strokeWidth={1.2} />
                      <text x={BOX_X + 8 + TAG_W / 2} y={segTop + SEG_PAD + 13} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: k.color}}>
                        {k.tag}
                      </text>
                      {seg.lines.map((ln, li) => (
                        <text key={`ln-${li}`} x={TXT_X} y={segTop + SEG_PAD + 13 + li * LINE_H} className={s.t}>
                          {ln}
                        </text>
                      ))}
                    </g>
                  );
                })}

                {/* 모델 화살표 */}
                <g {...tipProps(TIP_MODEL)}>
                  <line x1={BOX_X + 30} y1={arrowTop + 1} x2={BOX_X + 30} y2={outTop - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#grlArrow)" />
                  <rect x={BOX_X + 38} y={arrowTop + 3} width={96} height={ARROW_H - 6} fill="none" pointerEvents="all" />
                  <text x={BOX_X + 40} y={arrowTop + 16} className={s.ts} style={{fontWeight: 700}}>
                    모델이 이어 씀
                  </text>
                  <TipMark x={BOX_X + 40} y={arrowTop + 16} text="모델이 이어 씀" size={11.5} bold anchor="start" />
                </g>

                {/* 출력 */}
                {(() => {
                  let ox = BOX_X;
                  const outW = (t) => 22 + t.length * 11.5;
                  const nodes = [];
                  row.outs.forEach((o, oi) => {
                    const w = Math.max(100, outW(o.text));
                    if (oi > 0) {
                      nodes.push(
                        <g key={`sp-${oi}`} {...tipProps(row.sepTip)}>
                          <text x={ox + 20} y={outTop + 18} textAnchor="middle" className={s.ts}>
                            {row.sep}
                          </text>
                          <TipMark x={ox + 20} y={outTop + 18} text={row.sep} size={11.5} />
                        </g>,
                      );
                      ox += 40;
                    }
                    nodes.push(
                      <g key={`out-${oi}`} {...tipProps(o.tip)}>
                        <rect x={ox} y={outTop} width={w} height={OUT_H} rx={14} fill={tint(o.color, 16)} stroke={o.color} strokeWidth={2} />
                        <text x={ox + w / 2} y={outTop + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                          {o.text}
                        </text>
                        <TipMark x={ox + w / 2} y={outTop + 19} text={o.text} bold />
                      </g>,
                    );
                    ox += w;
                  });
                  return nodes;
                })()}

                {/* 판정 */}
                <g {...tipProps(row.verdictTip)}>
                  <text x={BOX_X} y={outTop + OUT_H + 16} className={s.ts} style={{fill: row.verdictColor, fontWeight: 700}}>
                    {row.verdict}
                  </text>
                  <TipMark x={BOX_X} y={outTop + OUT_H + 16} text={row.verdict} size={11.5} bold anchor="start" />
                </g>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
