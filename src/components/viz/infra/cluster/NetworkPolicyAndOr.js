import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// NetworkPolicy의 from 목록에서 namespaceSelector와 podSelector를 한 항목에 두느냐(AND) 두 항목으로 나누느냐(OR)에 따라
// 허용되는 파드가 어떻게 달라지는지 보여 주는 정적 그림. 정책은 namespace rag의 agent-api에 걸린다.
// (A) - namespaceSelector: batch + podSelector: app=reindex (한 항목) → batch의 reindex만
// (B) - namespaceSelector: batch / - podSelector: app=reindex (두 항목) → batch의 모든 파드, 또는 rag(정책의 namespace)의 reindex
// 아래 표: 보내는 파드 네 개가 각각 허용되는지.

const W = 460;
const H = 292;

const SURF = 'var(--ifm-background-surface-color)';
const MONO = 'var(--ifm-font-family-monospace)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROWS = [
  {
    ns: 'batch',
    pod: 'reindex',
    a: true,
    b: true,
    tipA: 'batch namespace이고 app=reindex이므로 한 항목의 두 조건을 모두 만족합니다. 허용됩니다.',
    tipB: '첫 항목(namespace가 batch)에 맞으므로 허용됩니다. 둘째 항목에도 맞지만 하나만 맞아도 됩니다.',
  },
  {
    ns: 'batch',
    pod: 'debug-shell',
    a: false,
    b: true,
    tipA: 'namespace는 batch지만 app=reindex가 아니라 한 항목의 두 조건 중 하나가 빠집니다. 막힙니다.',
    tipB: '첫 항목은 namespace만 봅니다. batch의 파드라면 무엇이든 허용됩니다. 의도하지 않은 구멍입니다.',
  },
  {
    ns: 'rag',
    pod: 'reindex',
    a: false,
    b: true,
    tipA: 'app=reindex지만 namespace가 batch가 아니라 막힙니다.',
    tipB: '둘째 항목의 podSelector만 있는 항목은 정책과 같은 namespace(rag)의 파드를 고릅니다. rag에 누가 띄운 app=reindex 파드가 허용됩니다.',
  },
  {
    ns: 'dev',
    pod: 'reindex',
    a: false,
    b: false,
    tipA: 'namespace가 batch가 아니라 막힙니다.',
    tipB: 'namespace가 batch가 아니고, podSelector만 있는 항목은 rag의 파드만 보므로 dev의 파드는 어느 항목에도 맞지 않습니다. 막힙니다.',
  },
];

function Panel({x, title, sub, items, badge, color, tip}) {
  return (
    <g>
      <g {...tip}>
        <rect x={x} y={6} width={218} height={120} rx={9} fill={tint(color, 7)} stroke={color} strokeWidth={1.4} pointerEvents="all" />
        <text x={x + 10} y={24} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
          {title}
        </text>
        <TipMark x={x + 10} y={24} text={title} size={12.5} bold anchor="start" dy={3} />
        <text x={x + 10} y={39} className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
        <text x={x + 12} y={60} className={s.t} style={{fontFamily: MONO, fontSize: 10.5}}>
          ingress:
        </text>
        <text x={x + 20} y={74} className={s.t} style={{fontFamily: MONO, fontSize: 10.5}}>
          - from:
        </text>
      </g>
      {items.map((it, i) => (
        <g key={i} pointerEvents="none">
          <rect x={x + 28} y={it.y} width={180} height={it.lines.length * 14 + 8} rx={5} fill={SURF} stroke={color} strokeWidth={1.2} />
          {it.lines.map((ln, j) => (
            <text key={j} x={x + 34} y={it.y + 15 + j * 14} className={s.t} style={{fontFamily: MONO, fontSize: 10.5}}>
              {ln}
            </text>
          ))}
        </g>
      ))}
      <g pointerEvents="none">
        <rect x={x + 150} y={10} width={60} height={20} rx={10} fill={color} />
        <text x={x + 180} y={24} textAnchor="middle" className={s.t} style={{fill: SURF, fontWeight: 700, fontSize: 11}}>
          {badge}
        </text>
      </g>
    </g>
  );
}

function Mark({x, y, ok, tip}) {
  const color = ok ? 'var(--vok)' : 'var(--vbad)';
  return (
    <g {...tip}>
      <rect x={x - 34} y={y - 14} width={68} height={22} rx={11} fill={tint(color, 16)} stroke={color} strokeWidth={1.2} pointerEvents="all" />
      <text x={x} y={y + 1.5} textAnchor="middle" className={s.t} style={{fill: color, fontWeight: 700, fontSize: 11.5}}>
        {ok ? '허용' : '막힘'}
      </text>
    </g>
  );
}

export default function NetworkPolicyAndOr() {
  const {tipProps, tipLayer} = useSvgTip();
  const top = 150;
  const rowH = 32;

  return (
    <Viz
      title="같은 항목이면 AND, 다른 항목이면 OR"
      caption="두 정책 모두 namespace rag의 agent-api에 걸려 있고, 다른 점은 from 목록의 '-' 개수뿐입니다. (A)는 항목 하나에 두 조건을 함께 적어 'batch namespace에 있으면서 app=reindex인 파드'만 받습니다. (B)는 항목을 둘로 나눠 'batch namespace의 아무 파드' 또는 'rag namespace의 app=reindex 파드'를 받습니다. 표의 칸에 마우스를 올리면 이유가 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 (A)는 from 아래 항목 하나에 namespaceSelector batch와 podSelector app=reindex가 함께 있고 AND라고 표시되어 있다. 오른쪽 (B)는 namespaceSelector batch 항목과 podSelector app=reindex 항목이 따로 있고 OR이라고 표시되어 있다. 아래 표에서 batch의 reindex는 A와 B 모두 허용, batch의 debug-shell은 A 막힘 B 허용, rag의 reindex는 A 막힘 B 허용, dev의 reindex는 A와 B 모두 막힘이다."
        >
          <Panel
            x={8}
            title="(A) 항목 하나"
            sub="두 조건을 모두 만족해야 함"
            badge="AND"
            color="var(--va)"
            items={[{y: 82, lines: ['- namespaceSelector: batch', '  podSelector: app=reindex']}]}
            tip={tipProps('(A): from 목록에 항목(-)이 하나이고, 그 안에 namespaceSelector와 podSelector가 같은 들여쓰기로 나란히 있습니다. 한 항목 안의 조건은 모두 맞아야 합니다.')}
          />
          <Panel
            x={234}
            title="(B) 항목 둘"
            sub="둘 중 하나만 맞아도 됨"
            badge="OR"
            color="var(--vb)"
            items={[
              {y: 78, lines: ['- namespaceSelector: batch']},
              {y: 100, lines: ['- podSelector: app=reindex']},
            ]}
            tip={tipProps('(B): podSelector 앞에 "-"가 하나 더 붙어 항목이 둘이 됐습니다. from 목록의 항목들은 하나만 맞아도 허용됩니다. podSelector만 있는 항목은 정책이 사는 namespace(rag)의 파드를 고릅니다.')}
          />

          <g pointerEvents="none">
            <text x={14} y={top - 6} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              agent-api로 보내는 파드
            </text>
            <text x={300} y={top - 6} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--va)'}}>
              (A)
            </text>
            <text x={400} y={top - 6} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--vb)'}}>
              (B)
            </text>
            <line x1={8} y1={top} x2={452} y2={top} stroke="var(--ifm-color-emphasis-300)" />
          </g>
          {ROWS.map((r, i) => {
            const y = top + 22 + i * rowH;
            return (
              <g key={i}>
                <text x={14} y={y + 1} className={s.t} style={{fontSize: 12}}>
                  <tspan style={{fontWeight: 700}}>{r.ns}</tspan>
                  <tspan className={s.ts} dx={4}>namespace의</tspan>
                  <tspan style={{fontFamily: MONO, fontSize: 11.5}} dx={4}>
                    {r.pod}
                  </tspan>
                </text>
                <Mark x={300} y={y} ok={r.a} tip={tipProps(`(A) ${r.ns}의 ${r.pod}: ${r.tipA}`)} />
                <Mark x={400} y={y} ok={r.b} tip={tipProps(`(B) ${r.ns}의 ${r.pod}: ${r.tipB}`)} />
                {i < ROWS.length - 1 ? (
                  <line x1={8} y1={y + 16} x2={452} y2={y + 16} stroke="var(--ifm-color-emphasis-200)" pointerEvents="none" />
                ) : null}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
