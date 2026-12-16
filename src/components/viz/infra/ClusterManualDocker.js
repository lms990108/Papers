import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 서버 세 대에 docker run으로 컨테이너를 직접 띄웠을 때 서버 B가 멈추면 생기는 세 가지 문제를 보여 주는 정적 그림.
//   ① 멈춘 agent-api를 다시 띄울 주체가 없음  ② 어느 서버에 다시 띄울지 사람이 골라야 함  ③ 옮기면 주소가 바뀌어 설정을 고쳐야 함
// 색: 살아 있는 컨테이너 파랑(--va), 멈춘 서버 빨강(--vbad), 사람이 하는 일 주황(--vb).
// 좌표: viewBox 460 x 330. 서버 줄 y 52~168, 번호 설명 y 212~318.

const W = 460;
const H = 330;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const RUN = 'var(--va)';
const BAD = 'var(--vbad)';
const HUMAN = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SV_Y = 52;
const SV_H = 116;
const SV_W = 136;
const SV_X = [16, 162, 308];

const SERVERS = [
  {name: '서버 A', ip: '10.0.0.11', app: 'ingest-api', port: ':18083', tip: '서버 A에 ssh로 들어가 docker run으로 ingest-api를 띄웠습니다. 설정에 agent-api 주소를 http://10.0.0.12:18081로 적어 두었습니다.'},
  {name: '서버 B', ip: '10.0.0.12', app: 'agent-api', port: ':18081', down: true, tip: '서버 B가 멈췄습니다. 그 위에서 돌던 agent-api도 함께 사라졌습니다. docker의 재시작 옵션은 같은 서버 안에서만 다시 띄우므로 서버가 죽으면 소용이 없습니다.'},
  {name: '서버 C', ip: '10.0.0.13', app: null, tip: '자원이 남는 서버입니다. 여기에 agent-api를 띄우면 되지만, 그 결정과 실행은 사람이 해야 합니다.'},
];

const NOTES = [
  {n: '①', text: '멈춘 agent-api를 누가 다시 띄우나? 아무도 없음', tip: '컨테이너를 띄운 것은 사람이 친 명령 한 번입니다. 그 뒤로 "agent-api가 하나 떠 있어야 한다"는 사실을 기억하고 지켜보는 프로그램이 없습니다.'},
  {n: '②', text: '어디에 띄우나? 남는 서버를 사람이 골라 docker run', tip: '서버마다 CPU와 메모리가 얼마나 남았는지 보고 고르는 일을 사람이 합니다. 서버가 많아지면 이 판단이 빨리 틀어집니다.'},
  {n: '③', text: '옮기면 주소가 10.0.0.13으로 바뀌어 A의 설정도 고침', tip: 'ingest-api는 agent-api를 IP로 부르고 있었습니다. 컨테이너가 옮겨 가면 부르는 쪽 설정을 모두 찾아 고치고 다시 띄워야 합니다.'},
];

export default function ClusterManualDocker() {
  const {tipProps, tipLayer} = useSvgTip();
  const aMid = SV_X[0] + SV_W / 2;
  const bMid = SV_X[1] + SV_W / 2;
  const cMid = SV_X[2] + SV_W / 2;
  const appY = SV_Y + 46;

  return (
    <Viz
      title="서버 세 대에 컨테이너를 손으로 띄웠는데 한 대가 멈췄다"
      caption="ingest-api는 서버 A에서, agent-api는 서버 B에서 docker run으로 띄웠습니다. 서버 B가 멈추면 세 가지 일이 모두 사람 몫으로 남습니다. IP 주소는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="서버 A(10.0.0.11)의 ingest-api가 서버 B(10.0.0.12)의 agent-api를 IP로 부른다. 서버 B가 멈춰 agent-api가 사라졌다. 서버 C(10.0.0.13)는 비어 있다. 문제는 세 가지다. 첫째 멈춘 agent-api를 다시 띄울 주체가 없다. 둘째 어디에 다시 띄울지 사람이 골라 ssh로 docker run을 해야 한다. 셋째 서버 C로 옮기면 주소가 바뀌어 서버 A의 설정도 고쳐야 한다."
        >
          <defs>
            <marker id="cmdArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
            <marker id="cmdArrowH" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={HUMAN} />
            </marker>
          </defs>

          {/* A -> B 호출: 서버 위쪽으로 돌아가는 선 */}
          <g {...tipProps('ingest-api가 받은 문서를 색인시키려고 agent-api를 부르는 길입니다. 주소가 IP로 박혀 있어서 agent-api가 다른 서버로 옮기면 이 선이 끊깁니다.')}>
            <path d={`M${aMid} ${SV_Y - 2} V${SV_Y - 20} H${bMid} V${SV_Y - 4}`} fill="none" stroke={MUTED} strokeWidth={1.5} markerEnd="url(#cmdArrow)" />
            <path d={`M${aMid} ${SV_Y - 2} V${SV_Y - 20} H${bMid} V${SV_Y - 4}`} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <rect x={aMid + 6} y={SV_Y - 44} width={200} height={18} fill="none" pointerEvents="all" />
            <text x={aMid + 8} y={SV_Y - 28} className={s.ts} style={{fontFamily: 'var(--ifm-font-family-monospace)', fontSize: 10.5}}>
              AGENT_API=http://10.0.0.12:18081
            </text>
          </g>

          {/* C로 옮기는 사람의 손: 점선 */}
          <g {...tipProps('사람이 서버 C에 ssh로 들어가 docker run으로 agent-api를 다시 띄웁니다. 그다음 서버 A의 AGENT_API도 10.0.0.13으로 고쳐 ingest-api를 다시 띄워야 합니다.')}>
            <path d={`M${bMid + 30} ${SV_Y + SV_H + 2} V${SV_Y + SV_H + 22} H${cMid} V${SV_Y + SV_H + 4}`} fill="none" stroke={HUMAN} strokeWidth={1.6} strokeDasharray="5 3" markerEnd="url(#cmdArrowH)" />
            <path d={`M${bMid + 30} ${SV_Y + SV_H + 2} V${SV_Y + SV_H + 22} H${cMid} V${SV_Y + SV_H + 4}`} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={(bMid + cMid) / 2 + 15} y={SV_Y + SV_H + 36} textAnchor="middle" className={s.ts} style={{fill: HUMAN, fontWeight: 700}}>
              사람이 옮겨 띄움?
            </text>
          </g>

          {SERVERS.map((sv, i) => {
            const x = SV_X[i];
            const mid = x + SV_W / 2;
            return (
              <g key={sv.name} {...tipProps(sv.tip)}>
                <rect
                  x={x}
                  y={SV_Y}
                  width={SV_W}
                  height={SV_H}
                  rx={9}
                  fill={sv.down ? tint(BAD, 8) : tint(MUTED, 5)}
                  stroke={sv.down ? BAD : MUTED}
                  strokeWidth={sv.down ? 2 : 1.2}
                  pointerEvents="all"
                />
                <text x={x + 10} y={SV_Y + 18} className={s.t} style={{fontWeight: 700}}>
                  {sv.name}
                </text>
                <TipMark x={x + 10} y={SV_Y + 18} text={sv.name} bold anchor="start" />
                <text x={x + SV_W - 10} y={SV_Y + 18} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
                  {sv.ip}
                </text>
                {sv.app ? (
                  <>
                    <rect
                      x={x + 12}
                      y={appY - 14}
                      width={SV_W - 24}
                      height={40}
                      rx={6}
                      fill={sv.down ? 'none' : tint(RUN, 14)}
                      stroke={sv.down ? BAD : RUN}
                      strokeWidth={1.4}
                      strokeDasharray={sv.down ? '4 3' : undefined}
                    />
                    <text x={mid} y={appY + 2} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5, opacity: sv.down ? 0.5 : 1}}>
                      {sv.app}
                    </text>
                    <text x={mid} y={appY + 18} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, opacity: sv.down ? 0.5 : 1}}>
                      컨테이너 {sv.port}
                    </text>
                  </>
                ) : (
                  <text x={mid} y={appY + 8} textAnchor="middle" className={s.ts}>
                    (비어 있음)
                  </text>
                )}
                <text x={mid} y={SV_Y + SV_H - 14} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: sv.down ? BAD : undefined, fontWeight: sv.down ? 700 : 400}}>
                  {sv.down ? '멈춤' : sv.app ? 'docker run으로 띄움' : '자원 남음'}
                </text>
              </g>
            );
          })}
          {/* 서버 B 위의 X */}
          <line x1={SV_X[1] + 14} y1={SV_Y + 8} x2={SV_X[1] + SV_W - 14} y2={SV_Y + SV_H - 8} stroke={BAD} strokeWidth={2} strokeOpacity={0.55} pointerEvents="none" />
          <line x1={SV_X[1] + SV_W - 14} y1={SV_Y + 8} x2={SV_X[1] + 14} y2={SV_Y + SV_H - 8} stroke={BAD} strokeWidth={2} strokeOpacity={0.55} pointerEvents="none" />

          {/* 번호 설명 */}
          {NOTES.map((nt, i) => {
            const y = 236 + i * 32;
            return (
              <g key={nt.n} {...tipProps(nt.tip)}>
                <rect x={16} y={y - 16} width={W - 32} height={26} rx={6} fill={tint(HUMAN, 7)} stroke="none" pointerEvents="all" />
                <text x={26} y={y + 1} className={s.t} style={{fontWeight: 700, fill: HUMAN}}>
                  {nt.n}
                </text>
                <text x={46} y={y + 1} className={s.t} style={{fontSize: 12.5}}>
                  {nt.text}
                </text>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
