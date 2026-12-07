import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark, textWidth} from '../../SvgTip';
import {BASE, LINE, MUTED, C, tint, Node, Edge, Pill, Small} from './GraphFigKit';

// 문제점 절의 상황 그림(정적). 같은 청크, 같은 질문인데 "그 팀"을 인사팀으로 풀었는지에 따라 그래프 길이 끊기거나 이어진다.
// 좌표: viewBox 460 x 352. 원문 상자 y 22~98, 질문 y 118, 패널 y 130~344(왼쪽 x 8~226, 오른쪽 x 234~452).
// 행(노드 위쪽 y): R1 166, R2 226, R3 286 (높이 26).

const W = 460;
const H = 352;

const SENTS = [
  [
    {t: '인사팀', k: 'team'},
    {t: '은 '},
    {t: '연차 규정', k: 'rule'},
    {t: '을 관리합니다.'},
  ],
  [
    {t: '그 팀', k: 'pron'},
    {t: '의 팀장 '},
    {t: '김민수', k: 'person'},
    {t: '는 HR팀과 협의했습니다.'},
  ],
];
const SPAN_TIP = {
  team: '개체(엔티티)입니다. 문장 속에 나온 이름이고, 그래프에서는 노드가 됩니다. 종류는 팀입니다.',
  rule: '개체입니다. 종류는 규정입니다.',
  person: '개체입니다. 종류는 사람입니다.',
  pron: '대명사입니다. 바로 앞 문장의 인사팀을 가리키지만 이 문장만 보면 어느 팀인지 알 수 없습니다. 무엇을 가리키는지 찾는 일이 coreference 해소입니다.',
};
const SPAN_COLOR = {team: C.team, rule: C.rule, person: C.person, pron: MUTED};

const DOC_X = 20;
const LINE_Y = [50, 82];

const PY = 130;
const R1 = PY + 36;
const R2 = PY + 96;
const R3 = PY + 156;
const NH = 26;
const LX = 62;
const LX2 = 170;
const RX = 343;

export default function EntityExtractionProblem() {
  const {tipProps, tipLayer} = useSvgTip();

  const renderSentence = (parts, li) => {
    let x = DOC_X;
    return parts.map((p, i) => {
      const w = textWidth(p.t, 13);
      if (p.k) x += 4; // 강조 상자가 앞 글자와 겹치지 않게 띄운다
      const x0 = x;
      x += w + (p.k ? 4 : 0);
      if (!p.k) {
        return (
          <text key={`${li}-${i}`} x={x0} y={LINE_Y[li]} xmlSpace="preserve" className={s.t} style={{whiteSpace: 'pre'}}>
            {p.t}
          </text>
        );
      }
      const color = SPAN_COLOR[p.k];
      const dashed = p.k === 'pron';
      return (
        <g key={`${li}-${i}`} {...tipProps(SPAN_TIP[p.k])}>
          <rect
            x={x0 - 3}
            y={LINE_Y[li] - 14}
            width={w + 6}
            height={21}
            rx={5}
            fill={dashed ? tint(MUTED, 12) : tint(color, 20)}
            stroke={color}
            strokeWidth={1.2}
            strokeDasharray={dashed ? '3 2' : undefined}
            pointerEvents="all"
          />
          <text x={x0} y={LINE_Y[li]} className={s.t} style={{fontWeight: 600}}>
            {p.t}
          </text>
          <TipMark x={x0} y={LINE_Y[li]} w={w} anchor="start" />
        </g>
      );
    });
  };

  return (
    <Viz
      title="같은 문장, 같은 질문인데 '그 팀'을 풀었는지에 따라"
      caption="위: 추출기가 읽는 청크 한 개. 왼쪽 아래: '그 팀'이 인사팀임을 놓친 그래프에서는 질문이 연차 규정에서 인사팀까지만 가고 멈춥니다. 오른쪽 아래: 풀어 낸 그래프에서는 김민수까지 이어집니다. 초록 굵은 선이 질문이 따라가는 길입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="청크 원문은 두 문장이다. 인사팀은 연차 규정을 관리합니다. 그 팀의 팀장 김민수는 HR팀과 협의했습니다. 질문은 연차 규정을 관리하는 팀의 팀장은 누구인가이다. 그 팀을 인사팀으로 풀지 못한 그래프에서는 김민수가 그 팀이라는 별개 노드에 붙어 있고 인사팀 노드에는 팀장 간선이 없어 질문이 인사팀에서 멈춘다. 푼 그래프에서는 김민수가 인사팀의 팀장으로 이어져 답이 김민수로 나온다."
        >
          <Small x={12} y={16} bold tip={tipProps('추출기가 한 번에 읽는 글 조각(청크)입니다. 여기서는 두 문장입니다.')}>
            청크 원문
          </Small>
          <rect x={8} y={22} width={444} height={76} rx={8} fill="none" stroke={LINE} strokeWidth={1} />
          {SENTS.map((parts, li) => renderSentence(parts, li))}

          <g {...tipProps('그래프에서 간선 두 개를 따라가야 답이 나오는 질문입니다. 연차 규정을 관리하는 팀을 찾고, 그 팀의 팀장을 찾습니다.')}>
            <text x={W / 2} y={120} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              질문: 연차 규정을 관리하는 팀의 팀장은?
            </text>
            <TipMark x={W / 2} y={120} text="질문: 연차 규정을 관리하는 팀의 팀장은?" bold />
          </g>

          {/* ---------- 왼쪽: 그 팀을 못 풀었을 때 ---------- */}
          <rect x={8} y={PY} width={218} height={214} rx={10} fill="none" stroke={LINE} strokeWidth={1} />
          <Small x={117} y={PY + 20} anchor="middle" bold size={13} tip={tipProps('추출기가 "그 팀"을 인사팀으로 연결하지 못해, "그 팀"이라는 이름 그대로 노드를 만든 경우입니다.')}>
            그 팀을 못 풀었을 때
          </Small>

          <Edge x1={LX} y1={R1 + NH} x2={LX} y2={R2} tip={tipProps('(김민수, 이끈다, 그 팀): 둘째 문장에서 그대로 뽑은 관계입니다. 팀장 김민수가 "그 팀"이라는 노드에 붙었습니다.')} />
          <Pill x={LX} y={(R1 + NH + R2) / 2} label="이끈다" tip={tipProps('김민수가 팀을 이끈다는 관계입니다. 화살표는 이끄는 쪽(김민수)에서 이끌리는 쪽으로 향합니다.')} />
          <Edge x1={LX2} y1={R2 + NH} x2={LX2} y2={R3} color={C.ok} sw={3} tip={tipProps('(인사팀, 관리한다, 연차 규정): 첫 문장에서 뽑은 관계입니다. 질문이 따라가는 길의 첫 간선입니다.')} />
          <Pill x={LX2} y={(R2 + NH + R3) / 2} label="관리한다" color={C.ok} tip={tipProps('인사팀이 연차 규정을 관리한다는 관계입니다.')} />

          <Node cx={LX} y={R1} w={64} label="김민수" color={C.person} tip={tipProps('사람 노드입니다. 이 노드에서 이어진 팀은 "그 팀"뿐입니다.')} />
          <Node cx={LX} y={R2} w={58} label="그 팀" color={MUTED} dashed textColor={MUTED} tip={tipProps('"그 팀"이라는 글자 그대로 만들어진 노드입니다. 실제로는 인사팀이지만 그래프는 모릅니다.')} />
          <Node cx={LX2} y={R2} w={64} label="인사팀" color={C.team} tip={tipProps('연차 규정을 관리하는 팀입니다. 팀장 간선이 하나도 없습니다.')} />
          <Node cx={LX2} y={R3} w={76} label="연차 규정" color={C.rule} tip={tipProps('질문의 출발점인 규정 노드입니다.')} />

          <g {...tipProps('"그 팀" 노드와 인사팀 노드를 같은 팀으로 잇는 연결이 없습니다. 추출기가 "그 팀"이 인사팀임을 풀지 못해서, 두 노드는 서로 모르는 사이입니다.')}>
            <line x1={94} y1={R2 + NH / 2} x2={134} y2={R2 + NH / 2} stroke={C.bad} strokeWidth={1.8} strokeDasharray="4 3" />
            <circle cx={114} cy={R2 + NH / 2} r={9} fill={tint(C.bad, 14)} stroke={C.bad} strokeWidth={1.5} />
            <text x={114} y={R2 + NH / 2 + 4.5} textAnchor="middle" className={s.t} style={{fill: C.bad, fontWeight: 700}}>
              ?
            </text>
          </g>
          <Small x={114} y={R2 + NH + 14} anchor="middle" color={C.bad} tip={tipProps('두 노드 사이에 간선이 없습니다.')}>
            연결 없음
          </Small>

          <Small x={117} y={PY + 200} anchor="middle" bold color={C.bad} size={12.5} tip={tipProps('연차 규정에서 인사팀까지는 갔지만, 인사팀에서 팀장으로 가는 간선이 없어 답이 비어 있습니다.')}>
            답 없음 (길이 끊김)
          </Small>

          {/* ---------- 오른쪽: 그 팀을 풀었을 때 ---------- */}
          <rect x={234} y={PY} width={218} height={214} rx={10} fill="none" stroke={LINE} strokeWidth={1} />
          <Small x={343} y={PY + 20} anchor="middle" bold size={13} tip={tipProps('추출기가 "그 팀"을 바로 앞 문장의 인사팀으로 풀어, 둘째 문장의 팀장 관계를 인사팀 노드에 붙인 경우입니다.')}>
            인사팀으로 풀었을 때
          </Small>

          <Edge x1={RX} y1={R1 + NH} x2={RX} y2={R2} color={C.ok} sw={3} tip={tipProps('(김민수, 이끈다, 인사팀): "그 팀"을 인사팀으로 풀어서 얻은 관계입니다. 질문이 따라가는 길의 둘째 간선입니다.')} />
          <Pill x={RX} y={(R1 + NH + R2) / 2} label="이끈다" color={C.ok} tip={tipProps('김민수가 인사팀을 이끈다는 관계입니다.')} />
          <Edge x1={RX} y1={R2 + NH} x2={RX} y2={R3} color={C.ok} sw={3} tip={tipProps('(인사팀, 관리한다, 연차 규정): 질문이 따라가는 길의 첫 간선입니다.')} />
          <Pill x={RX} y={(R2 + NH + R3) / 2} label="관리한다" color={C.ok} tip={tipProps('인사팀이 연차 규정을 관리한다는 관계입니다.')} />

          <Node cx={RX} y={R1} w={64} label="김민수" color={C.person} tip={tipProps('사람 노드입니다. 이제 인사팀의 팀장으로 이어집니다.')} />
          <Node cx={RX} y={R2} w={64} label="인사팀" color={C.team} tip={tipProps('첫 문장의 "인사팀"과 둘째 문장의 "그 팀"이 한 노드로 모였습니다.')} />
          <Node cx={RX} y={R3} w={76} label="연차 규정" color={C.rule} tip={tipProps('질문의 출발점인 규정 노드입니다.')} />
          <Small x={RX + 38} y={R2 + 17} color={C.ok} bold tip={tipProps('둘째 문장의 "그 팀"이 이 노드를 가리킨다고 풀었다는 표시입니다.')}>
            = 그 팀
          </Small>

          <Small x={343} y={PY + 200} anchor="middle" bold color={C.ok} size={12.5} tip={tipProps('연차 규정 → 인사팀 → 김민수 순서로 간선 두 개를 따라가 답을 찾았습니다.')}>
            답: 김민수
          </Small>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
