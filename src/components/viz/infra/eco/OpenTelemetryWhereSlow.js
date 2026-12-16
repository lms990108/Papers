import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// EAI → ingest-api → agent-api 사슬에서 요청 하나가 41초 걸렸을 때, 각자 가진 기록만으로는 어디서 느렸는지 모르는 상황.
// 세 칸: 각 시스템이 남긴 시간 기록. 아래: 칸끼리 이어 주는 공통 식별자가 없고, 35초가 설명되지 않는다.
// 색: EAI 회색, ingest-api 파랑(--va), agent-api 보라(--vc), 모르는 구간 빨강(--vbad).

const W = 460;
const H = 250;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const MONO = 'var(--ifm-font-family-monospace)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Arrow({x1, y1, x2, y2, color = MUTED}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const p1 = `${hx - 3.5 * Math.sin(a)},${hy + 3.5 * Math.cos(a)}`;
  const p2 = `${hx + 3.5 * Math.sin(a)},${hy - 3.5 * Math.cos(a)}`;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.5} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={color} />
    </g>
  );
}

const COLS = [
  {
    x: 6,
    name: 'EAI',
    c: MUTED,
    lines: ['POST /ingest', '응답까지 41.0초', '"느리다"'],
    tip: 'EAI(송신 시스템): 요청을 보내고 응답을 받기까지 41.0초가 걸렸다는 것만 압니다. 그 안에서 무슨 일이 있었는지는 보이지 않습니다.',
  },
  {
    x: 158,
    name: 'ingest-api',
    c: 'var(--va)',
    lines: ['guid=a1b2 received', 'guid=a1b2 done', 'elapsed=40.8s'],
    tip: 'ingest-api 로그: 받은 시각과 끝난 시각, 전체 40.8초만 남아 있습니다. 그 사이 첨부 다운로드, 덤프 쓰기, agent-api 호출이 각각 얼마였는지는 따로 찍지 않았습니다.',
  },
  {
    x: 310,
    name: 'agent-api',
    c: 'var(--vc)',
    lines: ['dump=…/a1b2.json', 'indexed 2 files', 'elapsed=5.1s'],
    tip: 'agent-api 로그: 색인에 5.1초 걸렸다고 남아 있습니다. guid 대신 덤프 파일 경로를 찍어서, 이 줄이 EAI의 그 요청인지 맞춰 보려면 경로와 시각을 손으로 대조해야 합니다.',
  },
];

export default function OpenTelemetryWhereSlow() {
  const {tipProps, tipLayer} = useSvgTip();
  const cw = 144;
  const cy = 34;
  const ch = 104;

  return (
    <Viz
      title="41초 중 35초는 어디로 갔나"
      caption="EAI는 41.0초, ingest-api 로그는 전체 40.8초, agent-api 로그는 5.1초를 말합니다. 셋 다 자기 구간의 합계만 알고, 줄을 이어 줄 공통 식별자도 일정하지 않습니다. ingest-api 안에서 약 35초가 어디에 쓰였는지는 어느 기록에도 없습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 칸이 나란히 있다. EAI 칸은 응답까지 41.0초, ingest-api 칸은 guid a1b2 received, done, elapsed 40.8초, agent-api 칸은 dump 경로, indexed 2 files, elapsed 5.1초를 적고 있다. 아래 막대는 41초 중 agent-api 5.1초를 뺀 약 35초가 설명되지 않음을 빨간색 물음표 구간으로 보여 준다."
        >
          {COLS.map((c, i) => (
            <g key={c.name} {...tipProps(c.tip)}>
              <rect x={c.x} y={cy} width={cw} height={ch} rx={8} fill={tint(c.c, 9)} stroke={c.c} strokeWidth={1.4} pointerEvents="all" />
              <text x={c.x + cw / 2} y={cy - 10} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                {c.name}
              </text>
              <TipMark x={c.x + cw / 2} y={cy - 10} text={c.name} size={12.5} bold dy={3} />
              {c.lines.map((ln, k) => (
                <text key={k} x={c.x + 10} y={cy + 26 + k * 24} className={s.ts} style={{fontFamily: MONO, fontSize: 10.5}}>
                  {ln}
                </text>
              ))}
              {i < 2 ? <Arrow x1={c.x + cw} y1={cy + ch / 2} x2={COLS[i + 1].x - 1} y2={cy + ch / 2} color={MUTED} /> : null}
            </g>
          ))}

          {/* 시간 막대 */}
          <text x={6} y={170} className={s.ts} style={{fontWeight: 700}}>
            EAI가 기다린 41.0초를 나눠 보면
          </text>
          {(() => {
            const x0 = 6;
            const x1 = 454;
            const sc = (x1 - x0) / 41;
            const unknownEnd = x0 + 35.9 * sc;
            return (
              <g>
                <g {...tipProps('설명되지 않는 약 35초: ingest-api가 요청을 받은 뒤 agent-api를 부르기 전까지입니다. 첨부 다운로드인지, 덤프 쓰기인지, 어디서 기다렸는지 로그만으로는 알 수 없습니다.')}>
                  <rect x={x0} y={182} width={unknownEnd - x0} height={26} rx={4} fill={tint('var(--vbad)', 14)} stroke="var(--vbad)" strokeWidth={1.3} pointerEvents="all" />
                  <text x={(x0 + unknownEnd) / 2} y={199} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700, fill: 'var(--vbad)'}}>
                    ? 약 35초
                  </text>
                  <TipMark x={(x0 + unknownEnd) / 2} y={199} text="? 약 35초" size={12} bold dy={3} />
                </g>
                <g {...tipProps('agent-api 5.1초: agent-api 로그가 말해 주는 구간입니다. ingest-api가 부른 시각과 맞춰 보면 대략 끝부분입니다.')}>
                  <rect x={unknownEnd} y={182} width={x1 - unknownEnd} height={26} rx={4} fill={tint('var(--vc)', 16)} stroke="var(--vc)" strokeWidth={1.3} pointerEvents="all" />
                  <text x={(unknownEnd + x1) / 2} y={199} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                    5.1초
                  </text>
                </g>
                {[0, 10, 20, 30, 41].map((v) => (
                  <text key={v} x={x0 + v * sc} y={226} textAnchor={v === 0 ? 'start' : v === 41 ? 'end' : 'middle'} className={s.ts} style={{fontSize: 10}}>
                    {v}초
                  </text>
                ))}
              </g>
            );
          })()}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
