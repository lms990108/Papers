import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 브로커 2가 죽을 때 docs.ingest 6개 partition의 리더가 어떻게 바뀌는지와 그 시간 순서를 보여 주는 정적 그림.
// 복제본 배치: p0 1,2,3 / p1 2,3,1 / p2 3,1,2 / p3 1,3,2 / p4 2,1,3 / p5 3,2,1.
// 리더: 장애 전 1,2,3,1,2,3 → 약 9초 뒤 1,3,3,1,1,3 → 리더 되돌린 뒤 1,2,3,1,2,3.
// 색: 브로커 1 --va, 브로커 2 --vc, 브로커 3 --vb. 바뀐 칸은 굵은 테두리.
// 좌표: viewBox 600 x 300. 위 세 칸 중심 x 105, 300, 495. 아래 시간선 y 214.

const W = 600;
const H = 300;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-400)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BROKER_COLOR = {1: 'var(--va)', 2: 'var(--vc)', 3: 'var(--vb)'};
const REPLICAS = ['1,2,3', '2,3,1', '3,1,2', '1,3,2', '2,1,3', '3,2,1'];

const SNAPS = [
  {
    cx: 105,
    title: '장애 전',
    leaders: [1, 2, 3, 1, 2, 3],
    note: '브로커마다 리더 2개',
    tip: '장애 전: 각 partition의 첫 번째 복제본(선호 리더)이 리더입니다. 브로커 1, 2, 3이 리더를 2개씩 맡아 부하가 고릅니다.',
  },
  {
    cx: 300,
    title: '약 9초 뒤',
    leaders: [1, 3, 3, 1, 1, 3],
    changed: [1, 4],
    note: '브로커 2 빠짐, ISR 2개',
    tip: '약 9초 뒤: 컨트롤러가 브로커 2를 끊어 내고, 브로커 2가 리더였던 p1은 ISR의 다음 순서인 브로커 3에게, p4는 브로커 1에게 넘깁니다. 모든 partition의 ISR이 2개라 min.insync.replicas 2를 만족해 쓰기가 계속됩니다.',
  },
  {
    cx: 495,
    title: '리더 되돌린 뒤',
    leaders: [1, 2, 3, 1, 2, 3],
    changed: [1, 4],
    note: '다시 2개씩',
    tip: '리더 되돌린 뒤: 브로커 2가 따라잡아 ISR에 돌아오면, 컨트롤러가 최대 300초마다 확인해 선호 리더인 브로커 2에게 p1과 p4를 돌려줍니다.',
  },
];

const STEPS = [
  {x: 50, n: 1, t: '0초', d: '브로커 2 사라짐', tip: '0초: 브로커 2의 노드가 꺼집니다. p1, p4로 가던 쓰기와 읽기가 응답을 받지 못합니다. 나머지 4개 partition은 영향이 없습니다.'},
  {x: 148, n: 2, t: '0~9초', d: 'heartbeat 끊김', tip: '0~9초: 브로커는 2초마다 컨트롤러에 heartbeat를 보냅니다. broker.session.timeout.ms(기본 9초) 동안 소식이 없으면 컨트롤러가 그 브로커를 끊어 냅니다.'},
  {x: 246, n: 3, t: '약 9초', d: '새 리더 선출', tip: '약 9초: 컨트롤러가 p1, p4의 새 리더를 ISR에서 고르고 모든 partition의 ISR에서 브로커 2를 뺍니다. 이 결정이 메타데이터 로그에 기록되고 브로커들이 받아 갑니다.'},
  {x: 344, n: 4, t: '곧이어', d: '클라이언트 따라옴', tip: '곧이어: 프로듀서와 컨슈머가 NOT_LEADER_OR_FOLLOWER 오류를 받고 메타데이터를 새로 받아 새 리더로 보냅니다. 프로듀서는 delivery.timeout.ms(기본 2분) 안에서 재시도하므로 ingest-api에 오류로 드러나지 않습니다.'},
  {x: 446, n: 5, t: '몇 분 뒤', d: '따라잡아 ISR 복귀', tip: '몇 분 뒤: 브로커 2가 다시 뜨면 자기 로그 끝부터 리더를 따라잡고, 따라잡으면 ISR에 다시 들어갑니다. 디스크를 잃었다면 같은 node.id로 띄워 처음부터 받으므로 더 오래 걸립니다.'},
  {x: 548, n: 6, t: '최대 +5분', d: '리더 되돌림', tip: '최대 5분 뒤: auto.leader.rebalance.enable(기본 true)이면 컨트롤러가 leader.imbalance.check.interval.seconds(기본 300초)마다 확인해 선호 리더에게 리더를 돌려줍니다.'},
];

const CELL = 27;
const GAP = 3;

export default function ReplicationKraftBrokerFailover() {
  const {tipProps, tipLayer} = useSvgTip();
  const rowW = CELL * 6 + GAP * 5;
  const TL_Y = 214;

  return (
    <Viz
      title="브로커 2가 죽을 때 리더가 넘어가는 순서"
      caption="위: docs.ingest 6개 partition(p0~p5)의 리더 브로커. 숫자와 색이 리더 브로커이고 굵은 테두리는 바뀐 칸입니다. 아래: 그 사이에 일어나는 일의 순서. 시간은 기본 설정 기준이며 환경에 따라 다릅니다. 칸과 번호에 마우스를 올리면 설명이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위에 세 상태가 있다. 장애 전 리더는 p0부터 p5까지 1,2,3,1,2,3. 약 9초 뒤 브로커 2가 빠져 1,3,3,1,1,3. 리더를 되돌린 뒤 다시 1,2,3,1,2,3. 아래 시간선에는 0초 브로커 2 사라짐, 0에서 9초 heartbeat 끊김, 약 9초 새 리더 선출, 곧이어 클라이언트 따라옴, 몇 분 뒤 따라잡아 ISR 복귀, 최대 5분 뒤 리더 되돌림의 여섯 단계가 있다."
        >
          {SNAPS.map((sn, si) => {
            const x0 = sn.cx - rowW / 2;
            return (
              <g key={sn.title}>
                <g {...tipProps(sn.tip)}>
                  <rect x={x0 - 6} y={10} width={rowW + 12} height={112} rx={8} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeWidth={1} pointerEvents="all" />
                  <text x={sn.cx} y={28} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                    {sn.title}
                  </text>
                  <TipMark x={sn.cx} y={28} text={sn.title} bold />
                </g>
                {sn.leaders.map((b, i) => {
                  const x = x0 + i * (CELL + GAP);
                  const ch = sn.changed && sn.changed.includes(i);
                  return (
                    <g
                      key={i}
                      {...tipProps(`p${i}: 복제본 ${REPLICAS[i]}, 지금 리더는 브로커 ${b}${si === 1 && ch ? '(브로커 2에게서 넘겨받음)' : ''}${si === 2 && ch ? '(선호 리더로 돌아옴)' : ''}`)}
                    >
                      <rect x={x} y={40} width={CELL} height={44} rx={4} fill={tint(BROKER_COLOR[b], 26)} stroke={BROKER_COLOR[b]} strokeWidth={ch ? 2.4 : 1} />
                      <text x={x + CELL / 2} y={54} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                        p{i}
                      </text>
                      <text x={x + CELL / 2} y={75} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                        {b}
                      </text>
                    </g>
                  );
                })}
                <text x={sn.cx} y={104} textAnchor="middle" className={s.ts}>
                  {sn.note}
                </text>
              </g>
            );
          })}
          {/* 브로커 2 꺼짐 표시 */}
          <g {...tipProps('브로커 2: 이 시점에는 클러스터에서 끊겨 있습니다. 어느 partition의 리더도, ISR 구성원도 아닙니다.')}>
            <text x={300} y={140} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              브로커 2 꺼짐
            </text>
            <TipMark x={300} y={140} text="브로커 2 꺼짐" size={11.5} bold />
          </g>

          {/* 범례 */}
          {[1, 2, 3].map((b, i) => (
            <g key={b}>
              <rect x={190 + i * 80} y={154} width={12} height={12} rx={2} fill={tint(BROKER_COLOR[b], 26)} stroke={BROKER_COLOR[b]} />
              <text x={206 + i * 80} y={164} className={s.ts}>
                브로커 {b}
              </text>
            </g>
          ))}

          {/* 시간선 */}
          <line x1={24} y1={TL_Y} x2={W - 14} y2={TL_Y} stroke={LINE} strokeWidth={1.4} pointerEvents="none" />
          <path d={`M ${W - 16} ${TL_Y - 4} L ${W - 8} ${TL_Y} L ${W - 16} ${TL_Y + 4} Z`} fill={LINE} />
          {STEPS.map((st) => {
            const color = st.n === 1 ? 'var(--vbad)' : st.n >= 5 ? 'var(--vok)' : 'var(--va)';
            return (
              <g key={st.n} {...tipProps(st.tip)}>
                <circle cx={st.x} cy={TL_Y} r={11} fill={tint(color, 20)} stroke={color} strokeWidth={1.4} />
                <text x={st.x} y={TL_Y + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700}}>
                  {st.n}
                </text>
                <text x={st.x} y={TL_Y - 20} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
                  {st.t}
                </text>
                <text x={st.x} y={TL_Y + 32} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                  {st.d}
                </text>
                <TipMark x={st.x} y={TL_Y + 32} text={st.d} size={11.5} />
              </g>
            );
          })}
          <text x={W / 2} y={286} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
            1~4번 사이 10초 남짓 p1, p4의 쓰기가 멈추고, 프로듀서 재시도가 그 공백을 메웁니다.
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
