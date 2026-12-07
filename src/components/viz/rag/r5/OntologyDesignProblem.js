import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {LINE, MUTED, SURF, C, tint, Node, Edge, Pill, Small} from './GraphFigKit';

// 문제점 절의 상황 그림(정적). 온톨로지 없이 자유롭게 뽑은 세 쌍 네 개를 한 그래프에 그리고, 각각 무엇이 문제인지 번호로 짚는다.
// 좌표: viewBox 460 x 290. 김민수 상자 x 24~108, y 18~94 / 인사팀 상자 x 352~436, y 18~94 / 연차 규정 상자 x 24~108, y 142~170.
// 간선 ①②③은 두 상자 사이 y 36, 56, 76. ④는 x 66에서 연차 규정 위쪽(142)과 김민수 아래쪽(94) 사이.

const W = 460;
const H = 290;
const LEFT = 108;
const RIGHT = 352;
const MIDX = (LEFT + RIGHT) / 2;
const Y = [36, 56, 76];

const COLORS = {1: C.ok, 2: C.team, 3: C.person, 4: C.bad};

function Badge({cx, cy, n, tip}) {
  return (
    <g {...tip}>
      <circle cx={cx} cy={cy} r={9} fill={SURF} stroke={COLORS[n]} strokeWidth={1.8} />
      <text x={cx} y={cy + 4.3} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12, fill: COLORS[n]}}>
        {n}
      </text>
    </g>
  );
}

export default function OntologyDesignProblem() {
  const {tipProps, tipLayer} = useSvgTip();

  const legend = [
    {n: 1, text: '정상: 김민수가 인사팀을 이끈다', tip: '이 세 쌍은 문제가 없습니다. 아래 질의가 찾으려는 사실입니다.'},
    {n: 2, text: '같은 뜻인데 관계 이름이 다름', tip: '"이끈다"와 "팀장이다"는 같은 사실을 말하지만 문자열이 달라, 이름으로 찾는 질의는 둘 중 하나만 찾습니다.'},
    {n: 3, text: '방향이 반대: 인사팀이 김민수를 이끈다', tip: '같은 관계 이름인데 주어와 목적어가 뒤집혔습니다. 질의가 방향까지 맞춰 찾으면 이 세 쌍은 건너뛰고, 방향을 무시하면 엉뚱한 답이 섞입니다.'},
    {n: 4, text: '불가능: 규정이 사람을 이끈다', tip: '규정은 사람을 이끌 수 없습니다. 주어와 목적어의 종류가 이 관계에 맞지 않는데도 그래프에 들어왔습니다.'},
  ];

  return (
    <Viz
      title="약속 없이 뽑은 세 쌍이 쌓이면"
      caption="자유 추출로 쌓인 세 쌍 네 개를 한 그래프에 그렸습니다. 번호는 위 코드 블록의 순서와 같습니다. 질의는 관계 이름을 정확히 따라가므로, 같은 사실이 이름 둘로 나뉘면 일부만 찾습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="김민수 노드와 인사팀 노드 사이에 세 쌍 세 개가 있다. 1번은 김민수가 인사팀을 이끈다로 정상이다. 2번은 김민수가 인사팀의 팀장이다로 같은 뜻인데 관계 이름이 다르다. 3번은 인사팀이 김민수를 이끈다로 방향이 반대다. 4번은 연차 규정이 김민수를 이끈다로 규정이 사람을 이끄는 불가능한 사실이다. 김민수가 이끄는 팀을 묻는 질의는 이끈다라는 이름만 따라가므로 1번은 찾고 2번은 놓친다."
        >
          {/* 노드 */}
          <Node cx={(24 + LEFT) / 2} y={18} w={LEFT - 24} h={76} label="김민수" color={C.person} tip={tipProps('사람 노드입니다. 이 사람과 이어진 세 쌍이 네 개입니다.')} />
          <Node cx={(RIGHT + 436) / 2} y={18} w={436 - RIGHT} h={76} label="인사팀" color={C.team} tip={tipProps('팀 노드입니다. 김민수와 이어진 세 쌍이 세 개입니다.')} />
          <Node cx={(24 + LEFT) / 2} y={142} w={LEFT - 24} h={28} label="연차 규정" color={C.rule} tip={tipProps('규정 노드입니다.')} />

          {/* 간선 ①②③ */}
          <Edge x1={LEFT} y1={Y[0]} x2={RIGHT} y2={Y[0]} color={COLORS[1]} sw={2.4} tip={tipProps('(김민수, 이끈다, 인사팀)')} />
          <Edge x1={LEFT} y1={Y[1]} x2={RIGHT} y2={Y[1]} color={COLORS[2]} sw={2.4} tip={tipProps('(김민수, 팀장이다, 인사팀)')} />
          <Edge x1={RIGHT} y1={Y[2]} x2={LEFT} y2={Y[2]} color={COLORS[3]} sw={2.4} tip={tipProps('(인사팀, 이끈다, 김민수)')} />
          <Pill x={MIDX} y={Y[0]} label="이끈다" color={COLORS[1]} tip={tipProps('김민수가 인사팀을 이끈다는 관계 이름입니다.')} />
          <Pill x={MIDX} y={Y[1]} label="팀장이다" color={COLORS[2]} tip={tipProps('"이끈다"와 같은 뜻이지만 다른 문자열로 적힌 관계 이름입니다.')} />
          <Pill x={MIDX} y={Y[2]} label="이끈다" color={COLORS[3]} tip={tipProps('화살표가 인사팀에서 김민수로 향합니다. 같은 이름인데 방향이 반대입니다.')} />
          <Badge cx={132} cy={Y[0]} n={1} tip={tipProps(legend[0].tip)} />
          <Badge cx={132} cy={Y[1]} n={2} tip={tipProps(legend[1].tip)} />
          <Badge cx={132} cy={Y[2]} n={3} tip={tipProps(legend[2].tip)} />

          {/* 간선 ④ */}
          <Edge x1={66} y1={142} x2={66} y2={94} color={COLORS[4]} sw={2.4} tip={tipProps('(연차 규정, 이끈다, 김민수)')} />
          <Pill x={66} y={118} label="이끈다" color={COLORS[4]} tip={tipProps('규정이 사람을 이끈다는 불가능한 관계입니다.')} />
          <Badge cx={36} cy={118} n={4} tip={tipProps(legend[3].tip)} />

          {/* 번호 풀이 */}
          {legend.map((l, i) => (
            <g key={l.n}>
              <Badge cx={142} cy={138 + i * 22} n={l.n} tip={tipProps(l.tip)} />
              <Small x={158} y={142 + i * 22} tip={tipProps(l.tip)}>
                {l.text}
              </Small>
            </g>
          ))}

          {/* 질의 */}
          <rect x={8} y={236} width={444} height={46} rx={8} fill={tint(C.bad, 8)} stroke={C.bad} strokeWidth={1.2} />
          <g {...tipProps('김민수가 이끄는 팀을 묻는 질의입니다. 관계 이름 "이끈다"와 방향 김민수 → 팀을 정확히 따라가서 찾습니다.')}>
            <text x={W / 2} y={255} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              질의: 김민수가 이끄는 팀은?
            </text>
            <TipMark x={W / 2} y={255} text="질의: 김민수가 이끄는 팀은?" bold />
          </g>
          <Small x={W / 2} y={272} anchor="middle" color={C.bad} bold tip={tipProps('질의는 1번만 찾고 2번은 이름이 달라 놓칩니다. 사실은 그래프에 둘 다 있는데 일부만 돌려받습니다.')}>
            '이끈다'만 따라가므로 1번만 찾고 2번은 놓침
          </Small>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
