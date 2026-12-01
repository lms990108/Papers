import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../Viz';

// 에이전트 스택 전체 구조. 위쪽은 요청 하나가 흐르는 온라인 경로, 아래쪽은 문서를 미리 색인하는 오프라인 경로.
// 번호는 문서의 "부품 12가지 한눈에" 표의 번호와 같다. 번호를 누르면 그 부품이 없을 때 생기는 문제를 보여 준다.
// 좌표 설계: viewBox 500 x 546. 온라인 영역 y 2~394, 오프라인 영역 y 406~540. 가장 오른쪽 상자의 오른쪽 끝은 x = 492.

const W = 500;
const H = 546;

const BLUE = 'var(--va)';
const PURPLE = 'var(--vc)';
const ORANGE = 'var(--vb)';
const GREY = 'var(--ifm-color-emphasis-500)';
const tint = (c, p = 10) => `color-mix(in srgb, ${c} ${p}%, transparent)`;

// 이름과 "없으면 생기는 문제"는 agent-stack.md의 표 문구를 그대로 쓴다.
const PARTS = [
  {n: 1, short: '파서', name: '문서 파서', problem: '표·스캔 PDF가 깨져 들어가 검색 자체가 틀림'},
  {n: 2, short: '오케스트레이션', name: '오케스트레이션', problem: '루프·재시도·분기를 직접 짬'},
  {n: 3, short: '상태 저장소', name: '상태 저장소', problem: '긴 작업이 중간에 죽으면 처음부터, 승인 대기 불가'},
  {n: 4, short: '메모리', name: '메모리 계층', problem: '세션이 끝나면 사용자 정보를 잊음'},
  {n: 5, short: '그래프 DB', name: '그래프 DB', problem: '관계를 따라가는 질문에 약함'},
  {n: 6, short: '캐시', name: '캐시', problem: '같은 질문에 같은 비용을 반복'},
  {n: 7, short: '도구 연결', name: '도구 연결', problem: '도구마다 연결 코드를 새로 짬'},
  {n: 8, short: '게이트웨이', name: '게이트웨이', problem: '모델 교체·폴백·비용 집계가 앱마다 제각각'},
  {n: 9, short: '서빙 엔진', name: '서빙 엔진', problem: '직접 호스팅한 모델이 느리고 GPU 낭비'},
  {n: 10, short: '관측·평가', name: '관측·평가', problem: '틀린 답의 원인을 모름'},
  {n: 11, short: '가드레일', name: '가드레일·보안', problem: '주입·권한 우회에 무방비'},
  {n: 12, short: '큐·워크플로', name: '큐·워크플로 엔진', problem: '오래 걸리는 일이 요청을 막음'},
];

export default function StackMap() {
  const [sel, setSel] = useState(null);
  const pick = (n) => setSel((v) => (v === n ? null : n));
  const part = PARTS.find((p) => p.n === sel);

  // 번호 동그라미
  const Badge = ({n, cx, cy, r = 11}) => (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={sel === n ? ORANGE : 'var(--ifm-background-color)'} stroke={ORANGE} strokeWidth={2} />
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        className={s.ts}
        style={{fontWeight: 700, fill: sel === n ? 'var(--ifm-background-color)' : 'var(--ifm-font-color-base)'}}
      >
        {n}
      </text>
    </g>
  );

  // 번호가 있는 상자(누를 수 있음). 번호 동그라미는 오른쪽 위 모서리에 걸친다.
  const NumBox = ({n, x, y, w, h, c, l1, l2}) => (
    <g onClick={() => pick(n)} style={{cursor: 'pointer'}}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={sel === n ? tint(ORANGE, 24) : tint(c)} stroke={sel === n ? ORANGE : c} strokeWidth={sel === n ? 3 : 2} />
      <text x={x + w / 2} y={y + 24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{l1}</text>
      {l2 ? <text x={x + w / 2} y={y + 41} textAnchor="middle" className={s.ts}>{l2}</text> : null}
      <Badge n={n} cx={x + w - 12} cy={y} />
    </g>
  );

  // 번호가 없는 상자
  const Plain = ({x, y, w, h, c, l1, l2}) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={tint(c, 6)} stroke={c} strokeWidth={1.5} />
      <text x={x + w / 2} y={l2 ? y + h / 2 - 2 : y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{l1}</text>
      {l2 ? <text x={x + w / 2} y={y + h / 2 + 14} textAnchor="middle" className={s.ts}>{l2}</text> : null}
    </g>
  );

  // 검색 상자 안쪽 칸. 번호가 있으면 왼쪽에 동그라미를 둔다.
  const Chip = ({n, x, y, w, label}) => {
    const on = n && sel === n;
    return (
      <g onClick={n ? () => pick(n) : undefined} style={n ? {cursor: 'pointer'} : undefined}>
        <rect x={x} y={y} width={w} height={24} rx={6} fill={on ? tint(ORANGE, 24) : 'var(--ifm-background-color)'} stroke={on ? ORANGE : BLUE} strokeWidth={on ? 3 : 1.5} />
        {n ? <Badge n={n} cx={x + 14} cy={y + 12} r={10} /> : null}
        <text x={n ? x + 32 : x + w / 2} y={y + 17} textAnchor={n ? 'start' : 'middle'} className={s.t}>{label}</text>
      </g>
    );
  };

  // 가로로 긴 띠(관측, 큐). 왼쪽에 번호 동그라미를 둔다.
  const Band = ({n, y, label}) => (
    <g onClick={() => pick(n)} style={{cursor: 'pointer'}}>
      <rect x={8} y={y} width={484} height={28} rx={8} fill={sel === n ? tint(ORANGE, 24) : 'var(--ifm-color-emphasis-100)'} stroke={sel === n ? ORANGE : GREY} strokeWidth={sel === n ? 3 : 1.5} strokeDasharray={sel === n ? undefined : '5 4'} />
      <Badge n={n} cx={26} cy={y + 14} r={10} />
      <text x={46} y={y + 19} className={s.t}>{label}</text>
    </g>
  );

  const line = (x1, y1, x2, y2, extra = {}) => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={GREY} strokeWidth={1.6} {...extra} />
  );
  const next = {markerEnd: 'url(#sm-a)'};
  const both = {markerStart: 'url(#sm-a)', markerEnd: 'url(#sm-a)'};

  return (
    <Viz
      title="에이전트 스택 전체 구조"
      caption="위쪽 파란 영역은 요청 하나가 지나가는 온라인 경로, 아래쪽 보라 영역은 문서를 미리 색인해 두는 오프라인 경로입니다. 주황 동그라미의 숫자는 아래 표의 부품 번호와 같습니다."
    >
      <Controls>
        {PARTS.map((p) => (
          <Btn key={p.n} on={sel === p.n} onClick={() => pick(p.n)}>{`${p.n} ${p.short}`}</Btn>
        ))}
      </Controls>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        style={{maxWidth: 520}}
        role="img"
        aria-label="에이전트 스택 구조도. 온라인 경로는 사용자, 가드레일, 에이전트 루프를 거쳐 검색, 도구, 메모리를 부르고 게이트웨이를 통해 모델에 이르며, 오프라인 경로는 원본 문서, 파서, 청킹, 임베딩, 벡터 DB와 그래프 DB로 이어집니다. 부품 번호는 1부터 12입니다."
      >
        <defs>
          <marker id="sm-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill={GREY} />
          </marker>
        </defs>

        {/* 온라인 경로 */}
        <rect x={2} y={2} width={496} height={392} rx={12} fill={tint(BLUE, 3)} stroke="var(--vgrid)" />
        <text x={10} y={18} className={s.ts} style={{fontWeight: 700}}>온라인: 요청 하나</text>

        <Plain x={8} y={28} w={72} h={46} c={BLUE} l1="사용자" />
        {line(80, 51, 102, 51, next)}
        <NumBox n={11} x={102} y={28} w={104} h={46} c={BLUE} l1="가드레일" l2="입출력 검사" />
        {line(206, 51, 228, 51, next)}
        <NumBox n={2} x={228} y={28} w={132} h={46} c={BLUE} l1="에이전트 루프" l2="프레임워크" />
        {line(360, 51, 388, 51, both)}
        <NumBox n={3} x={388} y={28} w={104} h={46} c={BLUE} l1="상태 저장소" l2="checkpointer" />

        {/* 루프에서 세 갈래로 */}
        {line(294, 74, 294, 92)}
        {line(84, 92, 416, 92)}
        {line(84, 92, 84, 105, next)}
        {line(250, 92, 250, 105, next)}
        {line(416, 92, 416, 105, next)}

        <g>
          <rect x={8} y={106} width={152} height={112} rx={8} fill={tint(BLUE)} stroke={BLUE} strokeWidth={2} />
          <text x={84} y={126} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>검색</text>
          <Chip x={18} y={134} w={132} label="벡터 DB" />
          <Chip n={5} x={18} y={160} w={132} label="그래프 DB" />
          <Chip n={6} x={18} y={186} w={132} label="응답 캐시" />
        </g>
        <g>
          <NumBox n={7} x={174} y={106} w={152} h={112} c={BLUE} l1="도구" />
          <text x={250} y={152} textAnchor="middle" className={s.ts}>MCP 서버</text>
          <text x={250} y={172} textAnchor="middle" className={s.ts}>함수 호출</text>
        </g>
        <g>
          <NumBox n={4} x={340} y={106} w={152} h={112} c={BLUE} l1="메모리" />
          <text x={416} y={152} textAnchor="middle" className={s.ts}>장기 기억 저장소</text>
        </g>

        {/* 세 갈래가 모델 쪽으로 */}
        {line(84, 218, 84, 236)}
        {line(250, 218, 250, 236)}
        {line(416, 218, 416, 236)}
        {line(84, 236, 416, 236)}
        {line(120, 236, 120, 251, next)}

        <NumBox n={8} x={40} y={252} w={160} h={48} c={BLUE} l1="게이트웨이" l2="교체·폴백·집계" />
        {line(200, 276, 270, 276, both)}
        <NumBox n={9} x={270} y={252} w={222} h={48} c={BLUE} l1="모델" l2="API 또는 서빙 엔진" />
        {line(235, 276, 235, 316, {strokeDasharray: '4 3'})}
        <g onClick={() => pick(6)} style={{cursor: 'pointer'}}>
          <rect x={145} y={316} width={180} height={24} rx={6} fill={sel === 6 ? tint(ORANGE, 24) : 'var(--ifm-background-color)'} stroke={sel === 6 ? ORANGE : BLUE} strokeWidth={sel === 6 ? 3 : 1.5} />
          <Badge n={6} cx={159} cy={328} r={10} />
          <text x={177} y={333} className={s.t}>응답 / prompt 캐시</text>
        </g>

        <Band n={10} y={354} label="모든 구간: trace 기록·평가" />

        {/* 오프라인 경로 */}
        <rect x={2} y={406} width={496} height={134} rx={12} fill={tint(PURPLE, 3)} stroke="var(--vgrid)" />
        <text x={10} y={422} className={s.ts} style={{fontWeight: 700}}>오프라인: 색인</text>

        <Plain x={8} y={434} w={84} h={46} c={PURPLE} l1="원본 문서" />
        {line(92, 457, 108, 457, next)}
        <NumBox n={1} x={108} y={434} w={84} h={46} c={PURPLE} l1="파서" />
        {line(192, 457, 208, 457, next)}
        <Plain x={208} y={434} w={84} h={46} c={PURPLE} l1="청킹" />
        {line(292, 457, 308, 457, next)}
        <Plain x={308} y={434} w={84} h={46} c={PURPLE} l1="임베딩" />
        {line(392, 457, 408, 457, next)}
        <Plain x={408} y={434} w={84} h={46} c={PURPLE} l1="벡터 DB" l2="그래프 DB" />

        {[150, 250, 350, 450].map((x) => (
          <React.Fragment key={x}>{line(x, 480, x, 498, {strokeDasharray: '3 3'})}</React.Fragment>
        ))}
        <Band n={12} y={498} label="큐·워크플로 엔진: 재시도와 배치" />
      </svg>
      <Note>
        {part
          ? `${part.n}. ${part.name} — 이 부품이 없으면: ${part.problem}.`
          : '번호 칸을 누르면 그 부품이 없을 때 생기는 문제가 여기에 나옵니다.'}
      </Note>
    </Viz>
  );
}
