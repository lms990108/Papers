import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// RAG 파이프라인에서 지표가 어느 구간을 재는지(위)와, 최종 답이 똑같이 틀려도 단계별로 보면 원인이 다르다는 점(아래, 경우 A~D)을 보여 주는 정적 그림.
// 색: 검색 쪽 파랑(--va), 생성 쪽 보라(--vc), 통과 초록(--vok), 실패 빨강(--vbad).
// 좌표: viewBox 460 x 424. 파이프라인 y 0~108, 구분선 y 116, 경우 표 y 130부터.

const W = 460;
const H = 424;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CC = 'var(--vc)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 파이프라인
const HEAD1_Y = 16;
const BOX_W = 64;
const BOX_H = 30;
const GAP = 24;
const BOX_X0 = (W - (5 * BOX_W + 4 * GAP)) / 2;
const boxX = (i) => BOX_X0 + i * (BOX_W + GAP);
const BOX_Y = 28;
const BR_Y = 70;

const STAGES = [
  {name: '질문', tip: '사용자가 던진 질문입니다. 예: 연차는 며칠인가요?'},
  {name: '검색', tip: '질문과 비슷한 청크를 찾아 오는 단계입니다.'},
  {name: '청크', tip: '검색이 가져온 청크입니다. 이 청크가 그대로 prompt의 context가 됩니다.'},
  {name: '생성', tip: 'LLM이 질문과 청크를 읽고 답을 쓰는 단계입니다.'},
  {name: '답', tip: '사용자에게 나가는 최종 답입니다.'},
];
const STAGE_COLOR = [MUTED, CA, CA, CC, CC];

const BRACKETS = [
  {from: 1, to: 2, color: CA, lines: ['context recall', 'context precision'], tip: '검색이 가져온 청크를 재는 지표입니다. context recall은 필요한 정보를 빠뜨렸는지, context precision은 쓸모 있는 청크가 위쪽에 있는지 봅니다.'},
  {from: 3, to: 4, color: CC, lines: ['faithfulness', 'response relevancy'], tip: '생성이 쓴 답을 재는 지표입니다. faithfulness는 답의 주장이 청크에서 뒷받침되는지, response relevancy는 답이 질문에 맞는지 봅니다.'},
];

// 경우 표
const DIV_Y = 118;
const HEAD2_Y = 140;
const Q_Y = 150;
const TH_Y = 168;
const TH_H = 22;
const ROW_Y0 = 198;
const ROW_PITCH = 48;
const CELL_H = 24;
const NOTE_Y = 404;
const COLS = [
  {key: 'case', label: '경우', x: 14, w: 32},
  {key: 'chunk', label: '검색된 청크', x: 50, w: 100},
  {key: 'ans', label: '답', x: 154, w: 58},
  {key: 'final', label: '최종 채점', x: 216, w: 58},
  {key: 'ret', label: '검색', x: 278, w: 52},
  {key: 'gen', label: '생성', x: 334, w: 52},
  {key: 'doc', label: '문서', x: 390, w: 56},
];
const COL = Object.fromEntries(COLS.map((c) => [c.key, c]));

const THTIP = {
  case: '아래 표의 네 가지 경우 이름입니다.',
  chunk: '그 경우에 검색이 가져온 청크의 내용입니다.',
  ans: '모델이 낸 답입니다. 정답은 15일입니다.',
  final: '답을 정답 15일과 비교한 결과입니다. 최종 답만 보면 이 열밖에 알 수 없습니다.',
  ret: '검색 단계의 점검입니다. 답이 든 청크를 가져왔으면 통과입니다.',
  gen: '생성 단계의 점검입니다. 답이 가져온 청크의 내용을 따랐으면(faithfulness) 통과입니다.',
  doc: '색인된 문서 자체의 점검입니다. 문서가 최신이고 맞으면 통과입니다.',
};

const CASES = [
  {id: 'A', chunk: '병가 청크만', ans: '20일', final: false, ret: false, gen: false, doc: true, fix: '청킹과 검색 설정',
    tips: {chunk: '연차 청크를 못 가져오고 병가 청크만 가져왔습니다.', ans: '20일은 어느 청크에도 없는 숫자로, 모델이 지어낸 답입니다.', ret: '검색 실패입니다. 답이 든 연차 청크가 결과에 없습니다.', gen: '생성도 실패입니다. 청크에 없는 20일을 지어냈으므로 faithfulness가 낮습니다.', doc: '문서 자체는 정상입니다.'},
    fixTip: '고칠 곳은 검색입니다. 연차 청크가 위로 올라오도록 청크 크기와 경계, top-k, 임베딩 모델을 봅니다.'},
  {id: 'B', chunk: '연차 15일 포함', ans: '14일', final: false, ret: true, gen: false, doc: true, fix: 'prompt와 context 구성',
    tips: {chunk: '"연차는 15일입니다"가 든 청크를 가져왔습니다.', ans: '청크에는 15일이 있는데 모델이 14일이라고 썼습니다.', ret: '검색은 성공했습니다.', gen: '생성 실패입니다. 청크의 15일을 따르지 않아 faithfulness가 낮습니다.', doc: '문서 자체는 정상입니다.'},
    fixTip: '고칠 곳은 생성입니다. 근거만 쓰라는 지시와 context 구성을 봅니다.'},
  {id: 'C', chunk: '개정 전 12일', ans: '12일', final: false, ret: true, gen: true, doc: false, fix: '문서 갱신',
    tips: {chunk: '개정 전 규정 "연차는 12일입니다"를 가져왔습니다.', ans: '청크를 그대로 따라 12일이라고 답했습니다.', ret: '검색은 질문에 맞는 청크를 가져왔습니다.', gen: '생성은 청크에 충실했습니다. faithfulness는 높습니다.', doc: '색인된 문서가 낡아서 정답과 다릅니다.'},
    fixTip: '고칠 곳은 문서입니다. 검색도 생성도 정상이므로 색인된 문서를 최신으로 갱신합니다.'},
  {id: 'D', chunk: '병가 청크만', ans: '15일', final: true, ret: false, gen: false, doc: true, fix: '검색 (점수에 안 보이는 실패)',
    tips: {chunk: '연차 청크 없이 병가 청크만 가져왔습니다.', ans: '15일이 맞지만 청크에는 없는 내용으로, 모델의 일반 지식이 우연히 맞았습니다.', ret: '검색 실패입니다. 답이 든 청크가 없습니다.', gen: '청크에 근거가 없는 답이라 faithfulness가 낮습니다.', doc: '문서 자체는 정상입니다.'},
    fixTip: '최종 답은 맞아 보여도 검색은 실패한 상태입니다. 규정이 바뀌면 바로 틀리므로 검색을 고쳐야 합니다.'},
];

function Arrow({x1, x2, y}) {
  return <line x1={x1} y1={y} x2={x2} y2={y} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#rsbArrow)" />;
}

function Mark({c, ok, word, tip, tipProps}) {
  const color = ok ? OK : BAD;
  return (
    <g {...tipProps(tip)}>
      <rect x={c.x} y={c.y} width={c.w} height={CELL_H} rx={5} fill={tint(color, ok ? 20 : 18)} stroke={color} strokeWidth={1.2} pointerEvents="all" />
      <text x={c.x + c.w / 2} y={c.y + 16.5} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: color, fontSize: 12.5}}>
        {word}
      </text>
    </g>
  );
}

export default function RagEvaluationStageBlame() {
  const {tipProps, tipLayer} = useSvgTip();
  const midY = BOX_Y + BOX_H / 2;

  return (
    <Viz
      title="최종 답이 똑같이 틀려도 원인은 단계마다 다릅니다"
      caption="위: 지표는 RAG의 구간별로 따로 답을 잽니다. 아래: 연차를 묻는 질문(정답 15일)에서 경우 A, B, C는 최종 답이 모두 틀림이지만 검색, 생성, 문서 중 실패한 곳이 다르고, D는 맞은 답 뒤에 검색 실패가 숨어 있습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 질문, 검색, 청크, 생성, 답으로 이어지는 RAG 흐름이다. 검색에서 청크까지는 context recall과 context precision이, 생성에서 답까지는 faithfulness와 response relevancy가 잰다. 아래 표는 연차 질문의 네 경우다. 경우 A는 병가 청크만 가져와 20일이라 답해 검색과 생성이 모두 실패했다. 경우 B는 15일이 든 청크를 가져왔지만 14일이라 답해 생성이 실패했다. 경우 C는 개정 전 12일 청크를 가져와 12일이라 답해 검색과 생성은 정상이고 문서가 낡았다. 경우 D는 병가 청크만 가져왔는데 15일이라고 답해 최종 답은 맞지만 검색이 실패했다."
        >
          <defs>
            <marker id="rsbArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 파이프라인 ---------- */}
          <text x={CX} y={HEAD1_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            지표가 재는 구간
          </text>
          {STAGES.slice(0, -1).map((_, i) => (
            <Arrow key={`ar-${i}`} x1={boxX(i) + BOX_W + 2} x2={boxX(i + 1) - 2} y={midY} />
          ))}
          {STAGES.map((st, i) => (
            <g key={`st-${st.name}`} {...tipProps(st.tip)}>
              <rect x={boxX(i)} y={BOX_Y} width={BOX_W} height={BOX_H} rx={8} fill={i === 0 || i === 4 ? SURF : tint(STAGE_COLOR[i], 16)} stroke={STAGE_COLOR[i]} strokeWidth={1.5} pointerEvents="all" />
              <text x={boxX(i) + BOX_W / 2} y={BOX_Y + 19.5} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                {st.name}
              </text>
            </g>
          ))}
          {BRACKETS.map((b) => {
            const x1 = boxX(b.from);
            const x2 = boxX(b.to) + BOX_W;
            const mid = (x1 + x2) / 2;
            return (
              <g key={`br-${b.from}`} {...tipProps(b.tip)}>
                <path d={`M${x1} ${BR_Y - 4} L${x1} ${BR_Y} L${x2} ${BR_Y} L${x2} ${BR_Y - 4}`} fill="none" stroke={b.color} strokeWidth={1.5} />
                <rect x={x1 - 10} y={BR_Y - 6} width={x2 - x1 + 20} height={40} fill="none" pointerEvents="all" />
                {b.lines.map((t, j) => (
                  <g key={t}>
                    <text x={mid} y={BR_Y + 16 + j * 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: b.color}}>
                      {t}
                    </text>
                    <TipMark x={mid} y={BR_Y + 16 + j * 15} text={t} size={11.5} bold dy={2.5} />
                  </g>
                ))}
              </g>
            );
          })}

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 경우 표 ---------- */}
          <text x={CX} y={HEAD2_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            질문: 연차는 며칠인가요? (정답은 15일)
          </text>

          {COLS.map((c) => (
            <g key={`th-${c.key}`} {...tipProps(THTIP[c.key])}>
              <rect
                x={c.x}
                y={TH_Y}
                width={c.w}
                height={TH_H}
                rx={5}
                fill={c.key === 'ret' ? tint(CA, 16) : c.key === 'gen' ? tint(CC, 16) : 'var(--ifm-color-emphasis-200)'}
                stroke={c.key === 'ret' ? CA : c.key === 'gen' ? CC : MUTED}
                strokeWidth={1.2}
                pointerEvents="all"
              />
              <text x={c.x + c.w / 2} y={TH_Y + 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>
                {c.label}
              </text>
              <TipMark x={c.x + c.w / 2} y={TH_Y + 15} text={c.label} size={11.5} bold dy={2.5} />
            </g>
          ))}

          {CASES.map((cs, r) => {
            const y = ROW_Y0 + r * ROW_PITCH;
            const at = (key) => ({...COL[key], y});
            return (
              <g key={`case-${cs.id}`}>
                <g {...tipProps(`경우 ${cs.id}입니다.`)}>
                  <rect x={COL.case.x} y={y} width={COL.case.w} height={CELL_H} rx={5} fill="var(--ifm-color-emphasis-200)" stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
                  <text x={COL.case.x + COL.case.w / 2} y={y + 16.5} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                    {cs.id}
                  </text>
                </g>
                <g {...tipProps(cs.tips.chunk)}>
                  <rect x={COL.chunk.x} y={y} width={COL.chunk.w} height={CELL_H} rx={5} fill="none" stroke={LINE} pointerEvents="all" />
                  <text x={COL.chunk.x + COL.chunk.w / 2} y={y + 16.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>
                    {cs.chunk}
                  </text>
                </g>
                <g {...tipProps(cs.tips.ans)}>
                  <rect x={COL.ans.x} y={y} width={COL.ans.w} height={CELL_H} rx={5} fill="none" stroke={LINE} pointerEvents="all" />
                  <text x={COL.ans.x + COL.ans.w / 2} y={y + 16.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>
                    {cs.ans}
                  </text>
                </g>
                <Mark c={at('final')} ok={cs.final} word={cs.final ? '맞음' : '틀림'} tipProps={tipProps} tip={cs.final ? '최종 답만 보면 맞는 것으로 채점됩니다.' : '최종 답만 보면 틀린 것으로 채점됩니다. A, B, C가 똑같이 틀림으로 보입니다.'} />
                <Mark c={at('ret')} ok={cs.ret} word={cs.ret ? '통과' : '실패'} tipProps={tipProps} tip={cs.tips.ret} />
                <Mark c={at('gen')} ok={cs.gen} word={cs.gen ? '통과' : '실패'} tipProps={tipProps} tip={cs.tips.gen} />
                <Mark c={at('doc')} ok={cs.doc} word={cs.doc ? '정상' : '낡음'} tipProps={tipProps} tip={cs.tips.doc} />
                <g {...tipProps(cs.fixTip)}>
                  <rect x={COL.chunk.x} y={y + CELL_H + 2} width={W - COL.chunk.x - 14} height={16} fill="none" pointerEvents="all" />
                  <text x={COL.chunk.x + 4} y={y + CELL_H + 14} className={s.ts}>
                    고칠 곳: {cs.fix}
                  </text>
                </g>
              </g>
            );
          })}

          <text x={CX} y={NOTE_Y} textAnchor="middle" className={s.ts}>
            최종 채점 열은 A, B, C가 같지만 검색, 생성, 문서 열은 서로 다릅니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
