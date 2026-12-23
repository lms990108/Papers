import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {LINE, MUTED, C, tint, Node, Edge, Pill, Small} from './GraphFigKit';

// 문제점 절의 상황 그림(정적). 청크 셋에서 같은 팀이 "인사팀", "HR팀", "인사부"로 뽑혀 노드 셋이 되고, 그 결과 질문의 길이 끊긴다.
// 좌표: viewBox 460 x 356. 청크 카드 y 8~72, 화살표 y 72~100, 그래프 패널 y 100~296, 질문 상자 y 304~348.
// 열 가운데 x: 78, 230, 382. 행(노드 위쪽 y): 130, 190, 250 (높이 26).

const W = 460;
const H = 356;
const CARD_X = [6, 158, 310];
const CARD_W = 144;
const COL = CARD_X.map((x) => x + CARD_W / 2);
const NH = 26;
const R1 = 130;
const R2 = 190;
const R3 = 250;

const CHUNKS = [
  {title: '청크 1', l1: '인사팀은 연차 규정을', l2: '관리합니다.'},
  {title: '청크 2', l1: '김민수 팀장이 HR팀을', l2: '이끕니다.'},
  {title: '청크 3', l1: '인사부가 복지 규정을', l2: '담당합니다.'},
];

export default function GraphConstructionProblem() {
  const {tipProps, tipLayer} = useSvgTip();
  const mid = (a, b) => (a + b) / 2;

  return (
    <Viz
      title="같은 팀이 이름 셋으로 뽑히면 질문의 길이 끊긴다"
      caption="위: 같은 문서에서 나온 청크 셋. 청크마다 LLM이 따로 읽고 세 쌍을 뽑습니다. 가운데: 쌓인 그래프에서 인사팀, HR팀, 인사부는 같은 팀이지만 노드가 셋입니다. 아래: 질문의 길은 김민수에서 HR팀까지만 가고, 규정은 다른 노드에 붙어 있어 도달하지 못합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="청크 세 개에서 LLM이 각각 세 쌍을 뽑는다. 청크 1은 인사팀이 연차 규정을 관리한다, 청크 2는 김민수가 HR팀을 이끈다, 청크 3은 인사부가 복지 규정을 담당한다. 쌓인 그래프에는 같은 팀인 인사팀, HR팀, 인사부가 서로 연결 없이 별개 노드 셋으로 있다. 김민수가 이끄는 팀이 관리하는 규정을 묻는 질문은 김민수에서 HR팀까지 가고, HR팀에는 규정으로 가는 간선이 없어 답이 비어 있다."
        >
          {CHUNKS.map((c, i) => (
            <g key={c.title} {...tipProps('청크는 문서를 잘라 놓은 조각입니다. LLM은 청크마다 따로 읽고 개체와 관계를 뽑기 때문에, 다른 청크에서 같은 팀을 어떻게 불렀는지 모릅니다.')}>
              <rect x={CARD_X[i]} y={8} width={CARD_W} height={64} rx={8} fill={tint(MUTED, 8)} stroke={LINE} strokeWidth={1} pointerEvents="all" />
              <text x={CARD_X[i] + 10} y={25} className={s.ts} style={{fontWeight: 700}}>
                {c.title}
              </text>
              <TipMark x={CARD_X[i] + 10} y={25} text={c.title} bold anchor="start" />
              <text x={CARD_X[i] + 10} y={44} className={s.t} style={{fontSize: 11.5}}>
                {c.l1}
              </text>
              <text x={CARD_X[i] + 10} y={60} className={s.t} style={{fontSize: 11.5}}>
                {c.l2}
              </text>
            </g>
          ))}

          {COL.map((x, i) => (
            <g key={`arrow-${i}`}>
              <Edge x1={x} y1={72} x2={x} y2={100} />
              <Pill x={x} y={86} label="추출" tip={tipProps('LLM이 청크를 읽고 (주어, 관계, 목적어) 세 쌍을 뽑아 그래프에 넣는 단계입니다.')} />
            </g>
          ))}

          <rect x={6} y={100} width={448} height={196} rx={10} fill="none" stroke={LINE} strokeWidth={1} />
          <Small x={16} y={118} bold tip={tipProps('청크 셋에서 뽑힌 세 쌍이 저장된 그래프입니다. 점은 노드(개체), 화살표는 간선(관계)입니다.')}>
            그래프에 쌓인 모습
          </Small>

          {/* 열 1: 인사팀 -> 연차 규정 */}
          <Edge x1={COL[0]} y1={R2 + NH} x2={COL[0]} y2={R3} tip={tipProps('(인사팀, 관리한다, 연차 규정): 청크 1에서 뽑은 세 쌍입니다.')} />
          <Pill x={COL[0]} y={mid(R2 + NH, R3)} label="관리한다" tip={tipProps('인사팀이 연차 규정을 관리한다는 관계입니다.')} />
          <Node cx={COL[0]} y={R2} w={64} label="인사팀" color={C.team} tip={tipProps('청크 1이 이 팀을 "인사팀"이라고 불러서 만들어진 노드입니다.')} />
          <Node cx={COL[0]} y={R3} w={76} label="연차 규정" color={C.rule} tip={tipProps('질문이 찾는 규정 노드입니다. 인사팀 노드에 붙어 있습니다.')} />

          {/* 열 2: 김민수 -> HR팀, 규정으로 가는 간선 없음 */}
          <Edge x1={COL[1]} y1={R1 + NH} x2={COL[1]} y2={R2} color={C.ok} sw={3} tip={tipProps('(김민수, 이끈다, HR팀): 청크 2에서 뽑은 세 쌍입니다. 질문이 따라가는 길의 첫 간선입니다.')} />
          <Pill x={COL[1]} y={mid(R1 + NH, R2)} label="이끈다" color={C.ok} tip={tipProps('김민수가 HR팀을 이끈다는 관계입니다.')} />
          <Edge x1={COL[1]} y1={R2 + NH} x2={COL[1]} y2={R3} color={C.bad} dash="4 3" tip={tipProps('HR팀 노드에서 규정으로 가는 간선이 없습니다. 규정을 관리하는 청크는 이 팀을 "인사팀"이나 "인사부"라고 불렀기 때문입니다.')} />
          <Pill x={COL[1]} y={mid(R2 + NH, R3)} label="간선 없음" color={C.bad} dashed tip={tipProps('이 팀이 관리하는 규정이 HR팀 노드에는 하나도 붙어 있지 않습니다.')} />
          <Node cx={COL[1]} y={R1} w={64} label="김민수" color={C.person} tip={tipProps('사람 노드입니다. HR팀 노드에 붙어 있습니다.')} />
          <Node cx={COL[1]} y={R2} w={64} label="HR팀" color={C.team} tip={tipProps('청크 2가 이 팀을 "HR팀"이라고 불러서 만들어진 노드입니다. 사람이 보면 인사팀과 같은 팀입니다.')} />
          <Node cx={COL[1]} y={R3} w={76} label="규정 없음" color={C.bad} dashed textColor={C.bad} bold={false} tip={tipProps('길이 이어지지 못한 자리입니다. 실제로는 이 팀(인사팀)이 관리하는 규정이 있는데 다른 노드에 붙어 있습니다.')} />

          {/* 열 3: 인사부 -> 복지 규정 */}
          <Edge x1={COL[2]} y1={R2 + NH} x2={COL[2]} y2={R3} tip={tipProps('(인사부, 관리한다, 복지 규정): 청크 3에서 뽑은 세 쌍입니다.')} />
          <Pill x={COL[2]} y={mid(R2 + NH, R3)} label="관리한다" tip={tipProps('인사부가 복지 규정을 관리한다는 관계입니다.')} />
          <Node cx={COL[2]} y={R2} w={64} label="인사부" color={C.team} tip={tipProps('청크 3이 이 팀을 "인사부"라고 불러서 만들어진 노드입니다.')} />
          <Node cx={COL[2]} y={R3} w={76} label="복지 규정" color={C.rule} tip={tipProps('인사부 노드에 붙은 규정입니다.')} />

          {/* 같은 팀인데 이어지지 않음 */}
          {[
            [COL[0] + 32, COL[1] - 32],
            [COL[1] + 32, COL[2] - 32],
          ].map(([xa, xb], i) => (
            <g key={`same-${i}`}>
              <line x1={xa + 4} y1={R2 + NH / 2} x2={xb - 4} y2={R2 + NH / 2} stroke={MUTED} strokeWidth={1.3} strokeDasharray="3 3" />
              <Small x={(xa + xb) / 2} y={R2 + NH / 2 - 5} anchor="middle" color={MUTED} tip={tipProps('사람이 보면 같은 팀이지만, 그래프에서는 두 노드를 잇는 간선이 없습니다. 이름이 문자열로 다르면 서로 다른 개체로 저장됩니다.')}>
                같은 팀
              </Small>
            </g>
          ))}

          <rect x={6} y={304} width={448} height={44} rx={8} fill={tint(C.bad, 8)} stroke={C.bad} strokeWidth={1.2} />
          <g {...tipProps('김민수가 이끄는 팀을 찾고, 그 팀이 관리하는 규정을 찾는 질문입니다. 간선 두 개를 따라가야 합니다.')}>
            <text x={W / 2} y={322} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              질문: 김민수가 이끄는 팀이 관리하는 규정은?
            </text>
            <TipMark x={W / 2} y={322} text="질문: 김민수가 이끄는 팀이 관리하는 규정은?" bold />
          </g>
          <Small x={W / 2} y={339} anchor="middle" color={C.bad} bold tip={tipProps('김민수에서 HR팀까지는 갔지만, HR팀 노드에서 규정으로 가는 간선이 없어 답이 비어 있습니다.')}>
            김민수 → HR팀에서 길이 끊겨 답이 비어 있음
          </Small>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
