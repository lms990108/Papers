import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 기본 RAG가 틀리는 자리 세 가지와, "k를 늘리면 되지 않나"의 대가를 보여 주는 정적 그림.
// 위 세 칸은 검색 결과를 점수 순으로 줄 세운 목록 20칸(칸 하나 = 청크 하나)이고, 위 5칸(k=5)만 prompt에 들어간다.
// 청크 이름과 순위는 설명용 예다. 색: prompt에 들어가는 칸 파랑(--va), 틀린 1위 빨강(--vbad), 정답 초록(--vok), 읽고 알게 되는 단계 주황(--vb).
// 좌표: viewBox 460 x 536. 칸 20개는 x 30~429(폭 19, 간격 1). 패널 ① T=4, ② T=140, ③ T=276, ④ T=424.

const W = 460;
const H = 536;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const N = 20;
const K = 5;
const STRIP_X = 30;
const CELL_W = 19;
const CELL_GAP = 1;
const CELL_H = 22;
const cellX = (i) => STRIP_X + i * (CELL_W + CELL_GAP);
const STRIP_END = cellX(N - 1) + CELL_W; // 429

const T1 = 4;
const T2 = 140;
const T3 = 276;
const T4 = 424;
const PANEL_H = 128;

// hover 설명
const TIP_P1 = '질문에 적힌 글자 그대로를 임베딩이 놓치는 경우입니다. 정답 청크가 목록 어디에도 없으면 prompt에 넣을 방법이 없습니다.';
const TIP_P2 = '정답 청크가 목록에는 있는데 순서가 밀려 있는 경우입니다. 점수 순으로 위 k개만 붙이므로 20위는 버려집니다.';
const TIP_P3 = '한 번 검색한 결과를 읽어야 다음에 무엇을 찾을지 알 수 있는 경우입니다. 검색을 한 번만 하는 기본 RAG로는 둘째 검색어를 쓸 수 없습니다.';
const TIP_P4 = '정답이 밀려서 k를 늘려 보는 경우입니다. k가 4배가 되면 근거 부분의 prompt도 4배가 됩니다.';
const TIP_QUERY1 = '검색어로 쓴 질문입니다. 오류 번호처럼 한 글자 차이로 뜻이 갈리는 문자열이 들어 있습니다.';
const TIP_RANK = (r) => `검색 결과 목록의 ${r}번째 칸입니다. 칸 하나가 청크 하나이고, 점수가 높은 순서로 놓입니다.`;
const TIP_IN = '위 5칸(k=5)은 prompt에 들어가는 청크입니다. 모델은 이 5개만 읽고 답합니다.';
const TIP_OUT = '6~20위 칸입니다. 검색 결과 목록에는 올랐지만 k=5 밖이라 prompt에 붙지 않습니다.';
const TIP_WRONG = 'ERR-4012 청크입니다. 질문의 ERR-4021과 숫자 두 자리만 달라서 임베딩 점수가 정답보다 높게 나왔다고 둔 예입니다.';
const TIP_ANS1 = '정답인 ERR-4021 청크입니다. 20위 안에도 없어서 k를 20으로 늘려도 들어오지 않습니다.';
const TIP_ANS2 = '정답 청크입니다. 20위라서 k=5 안에 들지 못해 prompt에 붙지 않습니다.';
const TIP_BRACKET = '위 5개만 prompt에 붙이는 범위입니다. 이 값이 k입니다.';
const TIP_STEP_Q = '사용자가 던진 질문입니다. 답에 필요한 사실이 두 곳에 나뉘어 있습니다.';
const TIP_STEP_1 = '첫 검색입니다. 질문에서 바로 만들 수 있는 검색어는 이것뿐입니다.';
const TIP_STEP_READ = '첫 검색 결과를 읽고 연차 규정을 관리하는 팀이 인사팀임을 알게 됩니다. 이 사실을 알기 전에는 둘째 검색어를 쓸 수 없습니다.';
const TIP_STEP_2 = '둘째 검색입니다. 첫 결과에서 알게 된 인사팀을 넣어서 만든 검색어입니다.';
const TIP_STEP_ANS = '두 번 검색한 뒤에야 답에 닿습니다.';
const TIP_BAR5 = 'k=5일 때 근거 부분의 길이입니다. 청크 하나가 500 token이면 5 × 500 = 2,500 token입니다.';
const TIP_BAR20 = 'k=20일 때 근거 부분의 길이입니다. 20 × 500 = 10,000 token으로 4배이고, 정답과 무관한 청크도 같이 들어와 모델이 흔들립니다.';

export default function AdvancedRagProblems() {
  const {tipProps, tipLayer} = useSvgTip();

  // 칸 20개 줄 하나. answerAt: 정답 칸(0부터), wrongAt: 틀린 칸.
  const strip = (T, answerAt, wrongAt, ansTip) => {
    const y = T + 38;
    return (
      <g>
        {Array.from({length: N}, (_, i) => {
          const inK = i < K;
          const isAns = i === answerAt;
          const isWrong = i === wrongAt;
          const fill = isAns ? tint('var(--vok)', 35) : isWrong ? tint('var(--vbad)', 22) : inK ? tint('var(--va)', 20) : SURF;
          const stroke = isAns ? 'var(--vok)' : isWrong ? 'var(--vbad)' : inK ? 'var(--va)' : LINE;
          const tip = isAns ? ansTip : isWrong ? TIP_WRONG : inK ? TIP_IN : TIP_OUT;
          return (
            <g key={`c-${T}-${i}`} {...tipProps(tip)}>
              <rect x={cellX(i)} y={y} width={CELL_W} height={CELL_H} rx={3} fill={fill} stroke={stroke} strokeWidth={isAns || isWrong ? 2 : 1} />
            </g>
          );
        })}
        {/* 위 5칸 괄호 */}
        <g {...tipProps(TIP_BRACKET)}>
          <path d={`M${cellX(0)} ${y + CELL_H + 6} V${y + CELL_H + 11} H${cellX(K - 1) + CELL_W} V${y + CELL_H + 6}`} fill="none" stroke={MUTED} strokeWidth={1.2} />
          <rect x={cellX(0)} y={y + CELL_H + 4} width={cellX(K - 1) + CELL_W - cellX(0)} height={10} fill="none" pointerEvents="all" />
        </g>
        <text x={cellX(0)} y={y + CELL_H + 27} className={s.ts}>
          위 5칸(k=5)만 prompt에 들어갑니다
        </text>
        <TipMark x={cellX(0)} y={y + CELL_H + 27} text="위 5칸(k=5)만 prompt에 들어갑니다" size={11.5} anchor="start" />
      </g>
    );
  };

  const stripLabels = (T, items) =>
    items.map(([i, txt, anchor, tip]) => {
      const x = anchor === 'end' ? cellX(i) + CELL_W : anchor === 'start' ? cellX(i) : cellX(i) + CELL_W / 2;
      return (
        <g key={`rk-${T}-${i}`} {...tipProps(tip)}>
          <text x={x} y={T + 32} textAnchor={anchor} className={s.ts}>
            {txt}
          </text>
          <TipMark x={x} y={T + 32} text={txt} size={11.5} anchor={anchor} />
        </g>
      );
    });

  const header = (T, num, title, tip, right, rightTip) => (
    <g>
      <g {...tipProps(tip)}>
        <circle cx={19} cy={T + 9} r={9} fill={tint('var(--va)', 18)} stroke="var(--va)" strokeWidth={1.5} />
        <text x={19} y={T + 13} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
          {num}
        </text>
        <text x={34} y={T + 14} className={s.t} style={{fontWeight: 700}}>
          {title}
        </text>
        <TipMark x={34} y={T + 14} text={title} bold anchor="start" />
      </g>
      {right ? (
        <g {...tipProps(rightTip)}>
          <text x={W - 12} y={T + 14} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>
            {right}
          </text>
          <TipMark x={W - 12} y={T + 14} text={right} size={11.5} bold anchor="end" />
        </g>
      ) : null}
    </g>
  );

  const note = (T, lines) =>
    lines.map(([txt, color, tip], k) => (
      <g key={`nt-${T}-${k}`} {...tipProps(tip)}>
        <text x={STRIP_X} y={T + 107 + k * 17} className={s.ts} style={{fill: color, fontWeight: color ? 700 : 400}}>
          {txt}
        </text>
        <TipMark x={STRIP_X} y={T + 107 + k * 17} text={txt} size={11.5} bold={!!color} anchor="start" />
      </g>
    ));

  // 패널 ③: 두 번 검색하는 흐름
  const BOX_W = 100;
  const BOX_STEP = 112;
  const BOX_X = (i) => 12 + i * BOX_STEP;
  const BOX_Y = T3 + 70;
  const BOX_H = 46;
  const steps = [
    {tag: '검색 1', body: '연차 규정 관리 팀', tip: TIP_STEP_1, color: 'var(--va)'},
    {tag: '읽고 알게 됨', body: '인사팀이 관리', tip: TIP_STEP_READ, color: 'var(--vb)'},
    {tag: '검색 2', body: '인사팀 팀장', tip: TIP_STEP_2, color: 'var(--va)'},
    {tag: '답', body: '김민수', tip: TIP_STEP_ANS, color: 'var(--vok)'},
  ];

  return (
    <Viz
      title="기본 RAG가 틀리는 자리와 k를 늘렸을 때의 대가"
      caption="위 두 줄의 칸은 검색 결과를 점수 순으로 줄 세운 목록이고, 칸 하나가 청크 하나입니다. 청크 이름과 순위는 설명을 위한 예입니다. 아래 막대는 청크 하나가 500 token이라고 둔 계산입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="기본 RAG가 틀리는 세 자리와 k를 늘렸을 때의 대가. 첫째, 질문 ERR-4021에서 1위는 ERR-4012 청크이고 정답 청크는 20위 안에도 없다. 둘째, 정답이 20위라서 k=5 밖이라 prompt에 못 들어간다. 셋째, 연차 규정을 관리하는 팀의 팀장을 물으면 첫 검색으로 인사팀을 알아야 둘째 검색어 인사팀 팀장을 쓸 수 있다. 넷째, k를 5에서 20으로 늘리면 근거 부분이 2,500 token에서 10,000 token으로 4배가 된다."
        >
          <defs>
            <marker id="arpArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 패널 ①: 정답이 목록에 없음 ---------- */}
          {header(T1, '1', '정답이 목록 안에 없음', TIP_P1, '질문: ERR-4021', TIP_QUERY1)}
          {stripLabels(T1, [
            [0, '1위 ERR-4012', 'start', TIP_RANK(1)],
            [4, '5위', 'middle', TIP_RANK(5)],
            [19, '20위', 'end', TIP_RANK(20)],
          ])}
          {strip(T1, -1, 0)}
          {note(T1, [
            ['1위는 번호가 다른 ERR-4012 청크입니다', 'var(--vbad)', TIP_WRONG],
            ['정답 ERR-4021 청크는 20위 안에도 없습니다', 'var(--vok)', TIP_ANS1],
          ])}
          <line x1={12} y1={T2 - 4} x2={W - 12} y2={T2 - 4} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 패널 ②: 정답이 20위 ---------- */}
          {header(T2, '2', '정답이 20위라 k=5 밖', TIP_P2)}
          {stripLabels(T2, [
            [0, '1위', 'middle', TIP_RANK(1)],
            [4, '5위', 'middle', TIP_RANK(5)],
            [19, '20위 정답', 'end', TIP_ANS2],
          ])}
          {strip(T2, 19, -1, TIP_ANS2)}
          {note(T2, [
            ['정답이 20위라서 prompt에 못 들어갑니다', 'var(--vok)', TIP_ANS2],
            ['순서만 바로잡으면 되는 경우입니다', null, TIP_P2],
          ])}
          <line x1={12} y1={T3 - 4} x2={W - 12} y2={T3 - 4} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 패널 ③: 첫 결과를 읽어야 둘째 검색어가 나옴 ---------- */}
          {header(T3, '3', '첫 검색 결과를 읽어야 다음 검색어가 나옴', TIP_P3)}
          <g {...tipProps(TIP_STEP_Q)}>
            <rect x={12} y={T3 + 28} width={W - 24} height={26} rx={7} fill={SURF} stroke={LINE} strokeWidth={1.5} />
            <text x={W / 2} y={T3 + 45} textAnchor="middle" className={s.t}>
              질문: 연차 규정을 관리하는 팀의 팀장은 누구인가요?
            </text>
            <TipMark x={W / 2} y={T3 + 45} text="질문: 연차 규정을 관리하는 팀의 팀장은 누구인가요?" />
          </g>
          <line x1={BOX_X(0) + BOX_W / 2} y1={T3 + 56} x2={BOX_X(0) + BOX_W / 2} y2={BOX_Y - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#arpArrow)" />
          {[0, 1, 2].map((i) => (
            <line key={`ar-${i}`} x1={BOX_X(i) + BOX_W + 1} y1={BOX_Y + BOX_H / 2} x2={BOX_X(i + 1) - 1} y2={BOX_Y + BOX_H / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#arpArrow)" />
          ))}
          {steps.map((st, i) => (
            <g key={`st-${i}`} {...tipProps(st.tip)}>
              <rect x={BOX_X(i)} y={BOX_Y} width={BOX_W} height={BOX_H} rx={8} fill={tint(st.color, 14)} stroke={st.color} strokeWidth={1.5} />
              <text x={BOX_X(i) + BOX_W / 2} y={BOX_Y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: st.color}}>
                {st.tag}
              </text>
              <TipMark x={BOX_X(i) + BOX_W / 2} y={BOX_Y + 19} text={st.tag} bold />
              <text x={BOX_X(i) + BOX_W / 2} y={BOX_Y + 37} textAnchor="middle" className={s.ts}>
                {st.body}
              </text>
            </g>
          ))}
          <g {...tipProps(TIP_P3)}>
            <text x={12} y={BOX_Y + BOX_H + 22} className={s.ts}>
              검색어 &apos;인사팀 팀장&apos;은 첫 결과를 읽기 전에는 쓸 수 없습니다
            </text>
            <TipMark x={12} y={BOX_Y + BOX_H + 22} text="검색어 '인사팀 팀장'은 첫 결과를 읽기 전에는 쓸 수 없습니다" size={11.5} anchor="start" />
          </g>
          <line x1={12} y1={T4 - 4} x2={W - 12} y2={T4 - 4} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 패널 ④: k를 늘리면 ---------- */}
          {header(T4, '4', '그냥 k를 늘리면: 근거 부분의 길이', TIP_P4)}
          {[
            {k: 'k=5', w: 75, txt: '2,500 token', tip: TIP_BAR5, color: 'var(--va)'},
            {k: 'k=20', w: 300, txt: '10,000 token', tip: TIP_BAR20, color: 'var(--vb)'},
          ].map((b, i) => {
            const y = T4 + 30 + i * 28;
            return (
              <g key={`bar-${b.k}`} {...tipProps(b.tip)}>
                <text x={12} y={y + 14} className={s.t} style={{fontWeight: 700}}>
                  {b.k}
                </text>
                <rect x={56} y={y} width={b.w} height={20} rx={4} fill={tint(b.color, 30)} stroke={b.color} strokeWidth={1.5} />
                <text x={56 + b.w + 8} y={y + 14} className={s.t} style={{fontVariantNumeric: 'tabular-nums'}}>
                  {b.txt}
                </text>
                <TipMark x={56 + b.w + 8} y={y + 14} text={b.txt} anchor="start" />
              </g>
            );
          })}
          <text x={12} y={T4 + 98} className={s.ts}>
            청크 하나를 500 token으로 둔 계산이고, 무관한 청크도 같이 들어옵니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
