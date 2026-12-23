import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, MUTED, C, Node, Edge, Pill, Small} from './GraphFigKit';

// 엔티티 정규화 "숫자로 보기"의 그림(정적). 같은 트리플 6개를 이름을 합치기 전과 합친 뒤로 그린다.
// 좌표: viewBox 460 x 406. 위 패널 y 0~196, 아래 패널 y 206~402. 패널 안 행(노드 위쪽 y): +34, +86, +138 (높이 26).

const W = 460;
const H = 406;
const NH = 26;
const PH = 196;
const OY = [0, 206];
const T3 = [52, 156, 256, 378]; // 연차 규정, 휴직 규정, 경영지원본부, 복지 규정 가운데 x
const T3_LABEL = ['연차 규정', '휴직 규정', '경영지원본부', '복지 규정'];
const T3_W = [72, 72, 84, 72];
const PILL_T = 0.55;

export default function GraphConstructionMerge() {
  const {tipProps, tipLayer} = useSvgTip();

  const lerp = (a, b, t) => a + (b - a) * t;
  // 팀 노드(x1, 아래 y)에서 대상 노드(x2, 위 y)로 가는 간선과 이름표
  const link = (key, x1, y1, x2, y2, label, color, sw, tipE, tipP) => (
    <g key={key}>
      <Edge x1={x1} y1={y1} x2={x2} y2={y2} color={color} sw={sw} tip={tipProps(tipE)} />
      <Pill x={lerp(x1, x2, PILL_T)} y={lerp(y1, y2, PILL_T)} label={label} color={color} size={9.5} tip={tipProps(tipP)} />
    </g>
  );

  const nodeTip = (name) => `${name}: 질문과 상관없이 청크에서 뽑힌 개체입니다. 그래프에서는 노드 하나입니다.`;

  const rows = (oy) => ({r1: oy + 34, r2: oy + 86, r3: oy + 138});
  const A = rows(OY[0]);
  const B = rows(OY[1]);

  // 위 패널: 합치기 전
  const teamsBefore = [
    {cx: 104, name: '인사팀', targets: [0, 1]},
    {cx: 200, name: 'HR팀', targets: [2]},
    {cx: 322, name: '인사부', targets: [2, 3]},
  ];
  const relOf = {0: '관리한다', 1: '관리한다', 2: '보고한다', 3: '관리한다'};

  return (
    <Viz
      title="이름만 합쳤더니 질문의 길이 이어진다"
      caption="같은 트리플 6개를 합치기 전(위)과 합친 뒤(아래)로 그렸습니다. 굵은 선은 김민수에서 시작하는 두 홉 경로입니다. 초록은 규정에 도달하는 경로이고 회색은 경영지원본부에 도달하는 경로입니다. 합치기 전에는 경로가 하나뿐이고 규정에 도달하지 못하지만, 합친 뒤에는 경로가 넷이고 규정 셋에 도달합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 합치기 전의 그래프다. 인사팀, HR팀, 인사부가 별개 노드이고 노드는 8개, 간선은 6개이다. 김민수에서 두 홉으로 도달하는 경로는 김민수, HR팀, 경영지원본부 하나뿐이고 규정에는 도달하지 못한다. 아래 그림은 세 이름을 인사팀 하나로 합친 뒤의 그래프다. 노드는 6개, 간선은 5개이고 김민수에서 인사팀을 거쳐 연차 규정, 휴직 규정, 복지 규정, 경영지원본부로 두 홉 경로 네 개가 생긴다."
        >
          {/* ---------- 위: 합치기 전 ---------- */}
          <rect x={6} y={OY[0] + 2} width={448} height={PH - 4} rx={10} fill="none" stroke={LINE} strokeWidth={1} />
          <Small x={16} y={OY[0] + 22} bold tip={tipProps('세 청크에서 뽑은 트리플 6개를 이름 그대로 저장한 그래프입니다. 같은 팀이 "인사팀", "HR팀", "인사부"로 갈라져 노드가 3개입니다.')}>
            합치기 전: 노드 8개, 간선 6개
          </Small>

          {link('b-김-HR', 200, A.r1 + NH, 200, A.r2, '이끈다', MUTED, 3, '(김민수, 이끈다, HR팀): 청크 2의 트리플입니다. 김민수에서 시작하는 두 홉 경로의 첫 간선입니다.', '김민수가 HR팀을 이끈다는 관계입니다.')}
          {teamsBefore.map((t) =>
            t.targets.map((ti) => {
              const onPath = t.name === 'HR팀' && ti === 2;
              return link(
                `b-${t.name}-${ti}`,
                t.cx,
                A.r2 + NH,
                T3[ti],
                A.r3,
                relOf[ti],
                MUTED,
                onPath ? 3 : 1.6,
                onPath
                  ? '(HR팀, 보고한다, 경영지원본부): 두 홉 경로의 둘째 간선입니다. 이 경로는 규정이 아니라 경영지원본부에 도달합니다.'
                  : `(${t.name}, ${relOf[ti]}, ${T3_LABEL[ti]}): 청크에서 뽑은 트리플입니다. 김민수는 이 노드에 붙어 있지 않아 이 간선까지 오지 못합니다.`,
                `(${t.name}, ${relOf[ti]}, ${T3_LABEL[ti]}) 관계입니다.`
              );
            })
          )}

          <Node cx={200} y={A.r1} w={64} label="김민수" color={C.person} tip={tipProps(nodeTip('김민수'))} />
          {teamsBefore.map((t) => (
            <Node key={`bt-${t.name}`} cx={t.cx} y={A.r2} w={64} label={t.name} color={C.team} tip={tipProps(`${t.name}: 같은 팀을 청크마다 다르게 부른 이름입니다. 문자열이 달라 서로 다른 노드로 저장됩니다.`)} />
          ))}
          {T3.map((x, i) => (
            <Node key={`bt3-${i}`} cx={x} y={A.r3} w={T3_W[i]} label={T3_LABEL[i]} color={i === 2 ? C.team : C.rule} tip={tipProps(nodeTip(T3_LABEL[i]))} />
          ))}

          <Small x={16} y={OY[0] + 186} bold color={C.bad} tip={tipProps('김민수에서 간선 두 개를 따라가 도달하는 곳을 센 것입니다. 경로는 김민수 → HR팀 → 경영지원본부 하나뿐이고, 규정에는 도달하지 못합니다.')}>
            두 홉 경로 1개, 김민수에서 도달하는 규정 0개
          </Small>

          {/* ---------- 아래: 합친 뒤 ---------- */}
          <rect x={6} y={OY[1] + 2} width={448} height={PH - 4} rx={10} fill="none" stroke={LINE} strokeWidth={1} />
          <Small x={16} y={OY[1] + 22} bold tip={tipProps('인사팀, HR팀, 인사부를 한 노드로 합친 그래프입니다. 노드는 8개에서 6개로, 간선은 6개에서 5개로 줄었습니다.')}>
            합친 뒤: 노드 6개, 간선 5개
          </Small>

          {link('a-김-인', 215, B.r1 + NH, 215, B.r2, '이끈다', C.ok, 3, '(김민수, 이끈다, 인사팀): 이제 김민수가 모든 규정을 관리하는 팀 노드에 붙어 있습니다.', '김민수가 인사팀을 이끈다는 관계입니다.')}
          {T3.map((x, i) =>
            link(
              `a-${i}`,
              215,
              B.r2 + NH,
              x,
              B.r3,
              relOf[i],
              i === 2 ? MUTED : C.ok,
              3,
              i === 2
                ? '(인사팀, 보고한다, 경영지원본부): 합치기 전에는 HR팀과 인사부에서 따로 나온 트리플입니다. 같은 세 쌍이 겹쳐 간선 하나가 되었습니다.'
                : `(인사팀, 관리한다, ${T3_LABEL[i]}): 김민수에서 두 홉으로 도달하는 규정입니다.`,
              i === 2 ? '(인사팀, 보고한다, 경영지원본부) 관계입니다. 합치기 전의 두 간선이 하나로 겹쳤습니다.' : `(인사팀, 관리한다, ${T3_LABEL[i]}) 관계입니다.`
            )
          )}

          <Node cx={215} y={B.r1} w={64} label="김민수" color={C.person} tip={tipProps(nodeTip('김민수'))} />
          <Node cx={215} y={B.r2} w={64} label="인사팀" color={C.team} tip={tipProps('인사팀, HR팀, 인사부 세 노드를 하나로 합친 노드입니다.')} />
          {T3.map((x, i) => (
            <Node key={`at3-${i}`} cx={x} y={B.r3} w={T3_W[i]} label={T3_LABEL[i]} color={i === 2 ? C.team : C.rule} tip={tipProps(nodeTip(T3_LABEL[i]))} />
          ))}
          <Small x={215 + 38} y={B.r2 + 17} color={MUTED} bold tip={tipProps('이 세 이름이 같은 팀이라고 판단해 한 노드로 합쳤습니다.')}>
            = 인사팀 + HR팀 + 인사부
          </Small>

          <Small x={16} y={OY[1] + 186} bold color={C.ok} tip={tipProps('김민수 → 인사팀 → (연차, 휴직, 복지 규정, 경영지원본부) 네 경로가 생겼고, 그중 셋이 규정에 도달합니다.')}>
            두 홉 경로 4개, 김민수에서 도달하는 규정 3개 (연차, 휴직, 복지)
          </Small>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
