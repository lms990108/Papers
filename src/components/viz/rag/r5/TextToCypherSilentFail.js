import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 질문에서 LLM이 쓴 Cypher가 맞을 때와 한 군데 틀렸을 때를 나란히 놓고, 틀려도 오류 없이 빈 결과가 돌아와 "없다"는 답이 되는 과정을 보여 주는 정적 그림.
// 위: 그래프에 실제로 들어 있는 노드와 관계(김민수 -LEADS-> 인사팀 -MANAGES-> 연차 규정). 빨간 점선은 왼쪽 쿼리가 찾는 길(없는 길).
// 가운데: 질문 -> LLM. 아래: 왼쪽(틀린 쿼리 -> 빈 결과 -> "그런 사람은 없다"), 오른쪽(맞는 쿼리 -> 김민수 -> "김민수").
// 좌표: viewBox 460 x 424. 그래프 y 0~112, 질문 y 130, LLM y 174, 갈래 y 202~226, 쿼리 y 244, 결과 y 316, 답 y 372.

const W = 460;
const H = 424;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CC = 'var(--vc)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const MONO = 'var(--ifm-font-family-monospace)';

// 그래프
const NODE_Y = 28;
const NODE_H = 40;
const NODE_W = 104;
const NODE_X = [20, 178, 336];
const NODES = [
  {name: '김민수', kind: 'Person', tip: '김민수는 Person 라벨이 붙은 노드입니다. 라벨은 노드의 종류이고, 이 그래프에서 현재 팀장입니다.'},
  {name: '인사팀', kind: 'Team', tip: '인사팀은 Team 라벨이 붙은 노드입니다. 사람(김민수)이 이끌고, 규정(연차 규정)을 관리합니다.'},
  {name: '연차 규정', kind: 'Rule', tip: '연차 규정은 Rule 라벨이 붙은 노드입니다. 노드 이름은 띄어쓰기까지 이대로 저장되어 있습니다.'},
];
const EDGE_Y = NODE_Y + NODE_H / 2;
const EDGES = [
  {label: 'LEADS', from: NODE_X[0] + NODE_W, to: NODE_X[1], tip: 'LEADS는 사람이 팀을 이끈다는 관계입니다. 화살표는 김민수에서 인사팀 쪽으로만 나 있습니다. 이 이름과 방향은 그래프를 만든 사람이 정했습니다.'},
  {label: 'MANAGES', from: NODE_X[1] + NODE_W, to: NODE_X[2], tip: 'MANAGES는 팀이 규정을 관리한다는 관계입니다. 인사팀에서 연차 규정 쪽으로 나 있고, 사람과 규정 사이에는 이 관계가 없습니다.'},
];

// 갈래
const COL_W = 210;
const COL_X = [15, 235];
const COL_CX = COL_X.map((x) => x + COL_W / 2); // 120, 340
const Q_Y = 244;
const Q_H = 56;
const R_Y = 316;
const R_H = 40;
const A_Y = 372;
const A_H = 40;

const TIP_QUESTION = '사용자가 에이전트에게 한 질문입니다. 그래프로 답하려면 누군가 이 질문을 Cypher로 써야 합니다.';
const TIP_LLM = 'LLM은 질문 글만 보고 쿼리를 씁니다. 관계 이름을 LEADS로 쓸지 한국어로 지을지, 화살표가 어느 쪽인지는 그래프를 만든 사람이 정한 것이라 스키마를 주지 않으면 알 수 없습니다.';
const TIP_BAD_HEAD = '쿼리 문법은 맞지만 그래프의 모양과 다른 경우입니다. 여기서는 MANAGES를 사람과 규정 사이에 걸어 팀 노드를 건너뛰었습니다.';
const TIP_OK_HEAD = '스키마대로 사람 → 팀 → 규정 두 홉을 이은 경우입니다.';
const TIP_BAD_Q = '김민수에서 규정으로 MANAGES를 직접 잇는 패턴입니다. 그래프에는 이 길이 없습니다. 문법은 맞아서 오류는 나지 않습니다.';
const TIP_OK_Q = '그래프의 길과 같은 패턴입니다. p는 Person, t는 Team, r은 Rule 노드에 붙인 이름이고, 규정 이름은 그래프에 저장된 표기와 같습니다.';
const TIP_BAD_R = 'DB는 그런 패턴이 없다는 이유로 빈 결과를 돌려줍니다. 오류가 아니라서 에이전트는 쿼리가 틀렸는지 데이터가 없는지 알 수 없습니다. Neo4j는 알림(UnknownRelationshipTypeWarning)을 달 수 있지만 행만 읽으면 보이지 않습니다.';
const TIP_OK_R = '패턴이 그래프와 맞아 김민수 한 행이 돌아옵니다.';
const TIP_BAD_A = '빈 결과를 읽은 에이전트가 "그런 사람은 없다"고 답합니다. 사용자는 이 답을 믿습니다. 사실 없음이 아니라 쿼리가 틀린 것인데도 겉으로는 구분되지 않습니다.';
const TIP_OK_A = '맞는 결과를 읽고 답한 경우입니다.';
const TIP_MISSING_PATH = '왼쪽 쿼리가 찾는 길입니다. 김민수에서 연차 규정으로 곧바로 가는 MANAGES 관계는 그래프에 없어서 아무것도 찾지 못합니다.';

function Arrow({x1, y1, x2, y2, color = MUTED, dash}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = (d, off) => x2 - 7 * Math.cos(a) + off * Math.sin(a) * d;
  const hy = (d, off) => y2 - 7 * Math.sin(a) - off * Math.cos(a) * d;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2 - 6 * Math.cos(a)} y2={y2 - 6 * Math.sin(a)} stroke={color} strokeWidth={1.6} strokeDasharray={dash} />
      <polygon points={`${x2},${y2} ${hx(1, 4)},${hy(1, 4)} ${hx(1, -4)},${hy(1, -4)}`} fill={color} />
    </g>
  );
}

export default function TextToCypherSilentFail() {
  const {tipProps, tipLayer} = useSvgTip();
  const missY = NODE_Y + NODE_H + 2;
  const missX1 = NODE_X[0] + NODE_W / 2;
  const missX2 = NODE_X[2] + NODE_W / 2;

  // 상자: 제목 줄(굵게, 점선 밑줄) + 보조 줄
  const Card = ({x, y, w, h, color, tip, title, sub, bold = true}) => (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={tint(color, 14)} stroke={color} strokeWidth={1.6} pointerEvents="all" />
      <text x={x + w / 2} y={y + (sub ? 17 : h / 2 + 4.5)} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 500}}>
        {title}
      </text>
      <TipMark x={x + w / 2} y={y + (sub ? 17 : h / 2 + 4.5)} text={title} bold={bold} />
      {sub ? (
        <text x={x + w / 2} y={y + 33} textAnchor="middle" className={s.ts} style={{fill: color, fontWeight: 600}}>
          {sub}
        </text>
      ) : null}
    </g>
  );

  const colors = [BAD, OK];
  const heads = ['쿼리가 틀렸을 때', '쿼리가 맞았을 때'];
  const headTips = [TIP_BAD_HEAD, TIP_OK_HEAD];
  const queryLines = [
    ['(p:Person)', '  -[:MANAGES]->', "(r:Rule {name: '연차 규정'})"],
    ['(p:Person)-[:LEADS]->(t:Team)', '  -[:MANAGES]->', "(r:Rule {name: '연차 규정'})"],
  ];
  const queryTips = [TIP_BAD_Q, TIP_OK_Q];

  return (
    <Viz
      title="같은 질문, 쿼리 한 군데 차이로 달라지는 답"
      caption="위는 그래프에 실제로 들어 있는 노드와 관계이고, 빨간 점선은 왼쪽 쿼리가 찾으려는 길(그래프에는 없음)입니다. 왼쪽은 MANAGES를 팀을 건너뛰고 걸어서 문법은 맞지만 길이 없고, DB가 오류 없이 빈 결과를 돌려주니 에이전트가 없다고 답합니다. 오른쪽은 스키마대로 두 홉을 이어 김민수가 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위에는 그래프가 있다. 김민수 노드가 LEADS 관계로 인사팀 노드를 이끌고, 인사팀 노드가 MANAGES 관계로 연차 규정 노드를 관리한다. 질문은 연차 규정을 관리하는 팀의 팀장이 누구인가이고, LLM이 Cypher를 쓰면 두 갈래로 나뉜다. 왼쪽은 MANAGES를 사람과 규정 사이에 건 틀린 쿼리로, DB가 오류 없이 빈 결과를 돌려주고 에이전트가 그런 사람은 없다고 답한다. 오른쪽은 사람, 팀, 규정을 두 관계로 이은 맞는 쿼리로, 김민수가 결과로 나와 김민수 팀장이라고 답한다."
        >
          {/* ---------- 그래프 ---------- */}
          <text x={W / 2} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            그래프에 실제로 들어 있는 것
          </text>

          {EDGES.map((e) => (
            <g key={e.label} {...tipProps(e.tip)}>
              <line x1={e.from} y1={EDGE_Y} x2={e.to - 1} y2={EDGE_Y} stroke={MUTED} strokeWidth={1.8} />
              <polygon points={`${e.to},${EDGE_Y} ${e.to - 8},${EDGE_Y - 4.5} ${e.to - 8},${EDGE_Y + 4.5}`} fill={MUTED} />
              <line x1={e.from} y1={EDGE_Y} x2={e.to} y2={EDGE_Y} stroke="transparent" strokeWidth={16} pointerEvents="stroke" />
              <text x={(e.from + e.to) / 2} y={EDGE_Y - 7} textAnchor="middle" className={s.ts} style={{fontFamily: MONO, fontSize: 11, fontWeight: 600}}>
                {e.label}
              </text>
              <TipMark x={(e.from + e.to) / 2} y={EDGE_Y - 7} w={e.label.length * 6.6} dy={3} />
            </g>
          ))}

          {NODES.map((n, i) => (
            <g key={n.name} {...tipProps(n.tip)}>
              <rect x={NODE_X[i]} y={NODE_Y} width={NODE_W} height={NODE_H} rx={9} fill={tint(CA, 14)} stroke={CA} strokeWidth={1.6} pointerEvents="all" />
              <text x={NODE_X[i] + NODE_W / 2} y={NODE_Y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {n.name}
              </text>
              <TipMark x={NODE_X[i] + NODE_W / 2} y={NODE_Y + 18} text={n.name} bold />
              <text x={NODE_X[i] + NODE_W / 2} y={NODE_Y + 33} textAnchor="middle" className={s.ts} style={{fontFamily: MONO, fontSize: 11}}>
                {n.kind}
              </text>
            </g>
          ))}

          {/* 왼쪽 쿼리가 찾는 길(없음) */}
          <g {...tipProps(TIP_MISSING_PATH)}>
            <path d={`M${missX1} ${missY} Q${W / 2} ${missY + 56} ${missX2} ${missY}`} fill="none" stroke={BAD} strokeWidth={1.8} strokeDasharray="5 4" />
            <path d={`M${missX1} ${missY} Q${W / 2} ${missY + 56} ${missX2} ${missY}`} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <polygon points={`${missX2},${missY + 1} ${missX2 - 7},${missY + 9} ${missX2 - 1},${missY + 11}`} fill={BAD} />
            <text x={W / 2} y={missY + 44} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 600}}>
              왼쪽 쿼리가 찾는 길: MANAGES (그래프에 없음)
            </text>
            <TipMark x={W / 2} y={missY + 44} text="왼쪽 쿼리가 찾는 길: MANAGES (그래프에 없음)" size={11.5} bold />
          </g>

          {/* ---------- 질문 -> LLM ---------- */}
          <g {...tipProps(TIP_QUESTION)}>
            <rect x={40} y={128} width={380} height={30} rx={8} fill={SURF} stroke={LINE} strokeWidth={1.4} pointerEvents="all" />
            <text x={W / 2} y={147} textAnchor="middle" className={s.t}>
              질문: 연차 규정을 관리하는 팀의 팀장은 누구인가요?
            </text>
            <TipMark x={W / 2} y={147} text="질문: 연차 규정을 관리하는 팀의 팀장은 누구인가요?" />
          </g>
          <Arrow x1={W / 2} y1={158} x2={W / 2} y2={172} />
          <g {...tipProps(TIP_LLM)}>
            <rect x={150} y={174} width={160} height={28} rx={8} fill={tint(CC, 14)} stroke={CC} strokeWidth={1.6} pointerEvents="all" />
            <text x={W / 2} y={193} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              LLM이 Cypher를 씀
            </text>
            <TipMark x={W / 2} y={193} text="LLM이 Cypher를 씀" bold />
          </g>

          {/* 갈래 */}
          <path d={`M${W / 2} 203 L${W / 2} 214 L${COL_CX[0]} 214 L${COL_CX[0]} 228`} fill="none" stroke={BAD} strokeWidth={1.6} strokeLinejoin="round" />
          <path d={`M${W / 2} 214 L${COL_CX[1]} 214 L${COL_CX[1]} 228`} fill="none" stroke={OK} strokeWidth={1.6} strokeLinejoin="round" />

          {[0, 1].map((c) => {
            const cx0 = COL_CX[c];
            const color = colors[c];
            return (
              <g key={c}>
                <g {...tipProps(headTips[c])}>
                  <text x={cx0} y={242} textAnchor="middle" className={s.t} style={{fill: color, fontWeight: 700}}>
                    {heads[c]}
                  </text>
                  <TipMark x={cx0} y={242} text={heads[c]} bold />
                </g>

                {/* 쿼리 */}
                <g {...tipProps(queryTips[c])}>
                  <rect x={COL_X[c]} y={Q_Y + 6} width={COL_W} height={Q_H} rx={7} fill={SURF} stroke={color} strokeWidth={1.6} pointerEvents="all" />
                  {queryLines[c].map((ln, i) => (
                    <text key={i} x={COL_X[c] + 8} y={Q_Y + 6 + 17 + i * 15} className={s.ts} style={{fontFamily: MONO, fontSize: 10.5, fill: BASE}}>
                      {ln}
                    </text>
                  ))}
                </g>

                <Arrow x1={cx0} y1={Q_Y + 6 + Q_H} x2={cx0} y2={R_Y - 2} color={color} />

                {/* DB 결과 */}
                {c === 0 ? (
                  <Card x={COL_X[c]} y={R_Y} w={COL_W} h={R_H} color={color} tip={TIP_BAD_R} title="[ ]  빈 결과" sub="오류는 나지 않음" />
                ) : (
                  <Card x={COL_X[c]} y={R_Y} w={COL_W} h={R_H} color={color} tip={TIP_OK_R} title="[ 김민수 ]" sub="한 행이 돌아옴" />
                )}

                <Arrow x1={cx0} y1={R_Y + R_H} x2={cx0} y2={A_Y - 2} color={color} />

                {/* 에이전트의 답 */}
                {c === 0 ? (
                  <Card x={COL_X[c]} y={A_Y} w={COL_W} h={A_H} color={color} tip={TIP_BAD_A} title="그런 사람은 없습니다" sub="틀린 답, 사용자가 믿음" />
                ) : (
                  <Card x={COL_X[c]} y={A_Y} w={COL_W} h={A_H} color={color} tip={TIP_OK_A} title="김민수 팀장입니다" sub="맞는 답" />
                )}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
