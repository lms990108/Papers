import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// RAG가 틀린 답을 냈을 때 원인이 검색인지 생성인지 가려야 하고, 그러려면 유사도 점수가 아니라 사람이 표시한 정답 라벨이 필요하다는 점을 보여 주는 정적 그림.
// 색: 검색 쪽 파랑(--va), 생성 쪽 보라(--vc), 정답은 초록(--vok), 오답 표시는 회색, 강조는 주황(--vb).
// 좌표: viewBox 460 x 404. 위 패널(원인 둘) y 0~140, 구분선 y 150, 아래 패널(순위 표) y 170부터.

const W = 460;
const H = 404;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CC = 'var(--vc)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 위 패널
const HEAD1_Y = 18;
const ANS_X = 20;
const ANS_Y = 46;
const ANS_W = 96;
const ANS_H = 48;
const CAUSE_X = 176;
const CAUSE_W = 264;
const CAUSE_H = 42;
const CAUSE_Y = [26, 76];
const NOTE1_Y = 134;
const DIV_Y = 150;

// 아래 패널
const HEAD2_Y = 174;
const Q_Y = 186;
const Q_H = 26;
const TH_Y = 222;
const TH_H = 22;
const ROW_Y = 248;
const ROW_H = 34;
const COLS = [
  {x: 20, w: 38}, // 순위
  {x: 62, w: 208}, // 청크
  {x: 274, w: 74}, // 유사도 점수
  {x: 352, w: 88}, // 사람 라벨
];
const NOTE2_Y = [372, 390];

const ROWS = [
  {rank: 1, text: '병가는 연차와 별도입니다.', score: '0.91', label: '정답 아님', ok: false},
  {rank: 2, text: '연차는 15일입니다.', score: '0.88', label: '정답', ok: true},
  {rank: 3, text: '복지 포인트는 연 20만 원', score: '0.85', label: '정답 아님', ok: false},
];

const TIP = {
  wrong: 'RAG가 낸 답이 틀렸다는 사실 하나만 알 때입니다. 이것만으로는 어디를 고칠지 알 수 없습니다.',
  retrieval: '검색 단계의 실패입니다. 답이 든 청크가 검색 결과 상위 k개에 없으면 모델은 그 정보를 읽을 방법이 없습니다. 고칠 곳은 청킹, 임베딩 모델, top-k입니다.',
  generation: '생성 단계의 실패입니다. 답이 든 청크가 prompt에 들어갔는데 모델이 그 내용을 쓰지 않았거나 잘못 읽은 경우입니다. 고칠 곳은 prompt와 context 구성입니다.',
  question: '검색에 던진 질문 한 개입니다. 실제로는 이런 질문을 수십 개 모아 같은 방법으로 잽니다.',
  thRank: '검색 결과의 순서입니다. 질문과의 유사도가 높은 청크가 위쪽 순위입니다.',
  thChunk: '문서를 잘라 만든 청크의 내용입니다. 검색은 이 청크를 순위대로 돌려줍니다.',
  thScore: '질문 벡터와 청크 벡터가 닮은 정도입니다. 높다고 해서 그 청크에 답이 들어 있다는 뜻은 아닙니다.',
  thLabel: '사람이 문서를 읽고 "이 질문의 답이 들어 있다"고 표시한 결과입니다. 검색이 잘 됐는지는 이 라벨과 대조해야만 알 수 있습니다.',
};
const tipChunk = (r) => `검색 결과 ${r.rank}위 청크입니다.${r.ok ? ' 질문의 답(15일)이 들어 있습니다.' : ' 질문의 답은 들어 있지 않습니다.'}`;
const tipScore = (r) => `이 청크의 유사도 점수는 ${r.score}입니다.${r.rank === 1 ? ' 셋 중 가장 높지만 답은 이 청크에 없습니다.' : r.ok ? ' 1위보다 낮지만 답은 이 청크에 있습니다.' : ' 답과 관계없는 청크입니다.'}`;
const tipLabel = (r) => (r.ok ? '사람이 정답 청크로 표시했습니다. 검색 지표는 이 표시를 기준으로 셉니다.' : '사람이 정답 청크로 표시하지 않았습니다. 지표에서는 오답으로 셉니다.');

function Arrow({x1, y1, x2, y2}) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#rmsArrow)" />;
}

export default function RetrievalMetricsSituation() {
  const {tipProps, tipLayer} = useSvgTip();
  const ansMidY = ANS_Y + ANS_H / 2;

  return (
    <Viz
      title="틀린 답의 원인을 가르려면 정답 라벨이 필요합니다"
      caption="위: RAG가 틀린 답을 냈을 때 원인은 검색 쪽이거나 생성 쪽입니다. 아래: 검색 결과의 유사도 점수는 답이 어느 청크에 있는지 알려 주지 않아서, 사람이 표시한 정답 라벨과 대조해야 검색이 잘 됐는지 말할 수 있습니다. 청크와 점수는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 RAG가 틀린 답을 냈을 때 원인이 둘로 갈린다는 것을 보여 준다. 하나는 검색이 정답 청크를 가져오지 못한 경우이고 다른 하나는 가져왔는데 모델이 제대로 쓰지 못한 경우이다. 아래 표는 연차는 며칠인가요라는 질문에 검색된 청크 세 개를 보여 준다. 1위 병가 청크는 유사도 0.91로 가장 높지만 정답이 아니고, 2위 연차는 15일입니다 청크는 0.88이지만 사람이 정답으로 표시했다. 유사도 점수는 답의 유무를 알려 주지 못하고 사람이 만든 정답 라벨이 있어야 검색을 평가할 수 있다."
        >
          <defs>
            <marker id="rmsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 원인 둘 ---------- */}
          <text x={CX} y={HEAD1_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            틀린 답의 원인은 둘 중 하나
          </text>

          <g {...tipProps(TIP.wrong)}>
            <rect x={ANS_X} y={ANS_Y} width={ANS_W} height={ANS_H} rx={8} fill={tint(CB, 14)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
            <text x={ANS_X + ANS_W / 2} y={ansMidY - 3} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              RAG의 답
            </text>
            <text x={ANS_X + ANS_W / 2} y={ansMidY + 13} textAnchor="middle" className={s.ts}>
              틀림
            </text>
          </g>

          <Arrow x1={ANS_X + ANS_W + 2} y1={ansMidY - 6} x2={CAUSE_X - 2} y2={CAUSE_Y[0] + CAUSE_H / 2} />
          <Arrow x1={ANS_X + ANS_W + 2} y1={ansMidY + 6} x2={CAUSE_X - 2} y2={CAUSE_Y[1] + CAUSE_H / 2} />

          <g {...tipProps(TIP.retrieval)}>
            <rect x={CAUSE_X} y={CAUSE_Y[0]} width={CAUSE_W} height={CAUSE_H} rx={8} fill={tint(CA, 14)} stroke={CA} strokeWidth={1.5} pointerEvents="all" />
            <text x={CAUSE_X + 12} y={CAUSE_Y[0] + 18} className={s.t} style={{fontWeight: 700}}>
              검색이 정답 청크를 못 가져옴
            </text>
            <TipMark x={CAUSE_X + 12} y={CAUSE_Y[0] + 18} text="검색이 정답 청크를 못 가져옴" bold anchor="start" />
            <text x={CAUSE_X + 12} y={CAUSE_Y[0] + 34} className={s.ts}>
              고칠 곳: 청킹, 임베딩 모델, top-k
            </text>
          </g>
          <g {...tipProps(TIP.generation)}>
            <rect x={CAUSE_X} y={CAUSE_Y[1]} width={CAUSE_W} height={CAUSE_H} rx={8} fill={tint(CC, 14)} stroke={CC} strokeWidth={1.5} pointerEvents="all" />
            <text x={CAUSE_X + 12} y={CAUSE_Y[1] + 18} className={s.t} style={{fontWeight: 700}}>
              가져왔는데 모델이 못 읽음
            </text>
            <TipMark x={CAUSE_X + 12} y={CAUSE_Y[1] + 18} text="가져왔는데 모델이 못 읽음" bold anchor="start" />
            <text x={CAUSE_X + 12} y={CAUSE_Y[1] + 34} className={s.ts}>
              고칠 곳: prompt, context 구성
            </text>
          </g>

          <text x={CX} y={NOTE1_Y} textAnchor="middle" className={s.ts}>
            끝에서 끝 정확도만 보면 두 경우 모두 그냥 &apos;틀림&apos;입니다
          </text>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 유사도 점수 vs 정답 라벨 ---------- */}
          <text x={CX} y={HEAD2_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            검색 단계만 따로 재기
          </text>

          <g {...tipProps(TIP.question)}>
            <rect x={20} y={Q_Y} width={W - 40} height={Q_H} rx={7} fill={SURF} stroke={BASE} strokeWidth={1.2} pointerEvents="all" />
            <text x={CX} y={Q_Y + 17.5} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              질문: 연차는 며칠인가요? (정답은 15일)
            </text>
            <TipMark x={CX} y={Q_Y + 17.5} text="질문: 연차는 며칠인가요? (정답은 15일)" bold />
          </g>

          {[
            ['순위', 0, TIP.thRank],
            ['검색된 청크', 1, TIP.thChunk],
            ['유사도 점수', 2, TIP.thScore],
            ['사람 라벨', 3, TIP.thLabel],
          ].map(([label, i, tip]) => {
            const c = COLS[i];
            const color = i === 3 ? OK : i === 2 ? CA : MUTED;
            return (
              <g key={`th-${label}`} {...tipProps(tip)}>
                <rect x={c.x} y={TH_Y} width={c.w} height={TH_H} rx={5} fill={i >= 2 ? tint(color, 14) : 'var(--ifm-color-emphasis-200)'} stroke={color} strokeWidth={1.2} pointerEvents="all" />
                <text x={c.x + c.w / 2} y={TH_Y + 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>
                  {label}
                </text>
                <TipMark x={c.x + c.w / 2} y={TH_Y + 15} text={label} size={11.5} bold dy={2.5} />
              </g>
            );
          })}

          {ROWS.map((r, i) => {
            const y = ROW_Y + i * ROW_H;
            const hy = ROW_H - 4;
            const ty = y + 21;
            const top = i === 0;
            return (
              <g key={`row-${r.rank}`}>
                <g {...tipProps(`검색 결과 ${r.rank}위입니다.`)}>
                  <rect x={COLS[0].x} y={y} width={COLS[0].w} height={hy} rx={5} fill="none" stroke={LINE} pointerEvents="all" />
                  <text x={COLS[0].x + COLS[0].w / 2} y={ty} textAnchor="middle" className={s.t}>
                    {r.rank}
                  </text>
                </g>
                <g {...tipProps(tipChunk(r))}>
                  <rect x={COLS[1].x} y={y} width={COLS[1].w} height={hy} rx={5} fill={r.ok ? tint(OK, 10) : 'none'} stroke={r.ok ? OK : LINE} strokeWidth={r.ok ? 1.5 : 1} pointerEvents="all" />
                  <text x={COLS[1].x + 10} y={ty} className={s.t}>
                    {r.text}
                  </text>
                </g>
                <g {...tipProps(tipScore(r))}>
                  <rect x={COLS[2].x} y={y} width={COLS[2].w} height={hy} rx={5} fill={top ? tint(CA, 18) : 'none'} stroke={top ? CA : LINE} strokeWidth={top ? 1.5 : 1} pointerEvents="all" />
                  <text x={COLS[2].x + COLS[2].w / 2} y={ty} textAnchor="middle" className={s.t} style={{fontWeight: top ? 700 : 400, fontVariantNumeric: 'tabular-nums'}}>
                    {r.score}
                  </text>
                  <TipMark x={COLS[2].x + COLS[2].w / 2} y={ty} text={r.score} bold={top} />
                </g>
                <g {...tipProps(tipLabel(r))}>
                  <rect x={COLS[3].x} y={y} width={COLS[3].w} height={hy} rx={5} fill={r.ok ? tint(OK, 22) : 'none'} stroke={r.ok ? OK : LINE} strokeWidth={r.ok ? 2 : 1} pointerEvents="all" />
                  <text x={COLS[3].x + COLS[3].w / 2} y={ty} textAnchor="middle" className={s.t} style={{fontWeight: r.ok ? 700 : 400, fill: r.ok ? OK : MUTED}}>
                    {r.label}
                  </text>
                  <TipMark x={COLS[3].x + COLS[3].w / 2} y={ty} text={r.label} bold={r.ok} />
                </g>
              </g>
            );
          })}

          <text x={CX} y={NOTE2_Y[0]} textAnchor="middle" className={s.ts}>
            점수가 가장 높은 것은 1위(0.91)지만 답이 든 청크는 2위입니다
          </text>
          <text x={CX} y={NOTE2_Y[1]} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>
            답이 어디 있는지는 사람이 표시한 라벨만 알려 줍니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
