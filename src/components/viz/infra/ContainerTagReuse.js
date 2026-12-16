import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 같은 tag(dev)로 이미지를 다시 push 했을 때, 이미 옛 이미지를 받아 둔 노드는 IfNotPresent 때문에 옛 이미지를 쓰고
// 처음 받는 노드는 새 이미지를 받아 두 노드가 같은 이름으로 서로 다른 코드를 돌리는 장면을 보여 주는 정적 그림.
// 색: 옛 이미지(v1) 주황(--vb), 새 이미지(v2) 파랑(--va), 문제 표시 빨강(--vbad).
// 좌표: viewBox 460 x 336. 레지스트리 패널 y 28~140, 노드 패널 y 178~296, 결론 y 322.

const W = 460;
const H = 336;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const OLD = 'var(--vb)';
const NEW = 'var(--va)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 레지스트리 패널
const REG = {x: 16, y: 28, w: 428, h: 112};
const CHIP = {x: 36, y: 72, w: 76, h: 28};
const DIG_X = 206;
const DIG_W = 226;
const DIG_H = 28;
const AAA_Y = 58;
const BBB_Y = 98;

// 노드 패널
const NODE_Y = 178;
const NODE_H = 118;
const NODE_W = 206;
const N1_X = 16;
const N2_X = 238;

function Chip({x, y, w, h, label, sub, fill, stroke, dash, tip, bold = true}) {
  const ty = sub ? y + 12 : y + h / 2 + 4.5;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={fill} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} pointerEvents="all" />
      <text x={x + w / 2} y={sub ? y + 13 : ty} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 500, fontSize: 12}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={sub ? y + 13 : ty} text={label} size={12} bold={bold} dy={2.5} />
      {sub ? (
        <text x={x + w / 2} y={y + 25} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

export default function ContainerTagReuse() {
  const {tipProps, tipLayer} = useSvgTip();
  const chipR = CHIP.x + CHIP.w;
  const chipMid = CHIP.y + CHIP.h / 2;

  return (
    <Viz
      title="같은 tag로 다시 push했는데 노드 한 대는 옛 이미지를 쓴다"
      caption="오전에 ingest-api:dev를 올려 노드 1에서 돌렸고, 오후에 코드를 고쳐 같은 dev tag로 다시 올렸습니다. 레지스트리의 dev는 새 이미지를 가리키지만, imagePullPolicy가 IfNotPresent이면 노드 1은 이미 가진 dev를 그대로 씁니다. 처음 받는 노드 2만 새 이미지를 받습니다. digest 값과 시각은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽 레지스트리에서 tag dev가 오전 9시에는 sha256:aaa 이미지(v1)를, 오후 2시 다시 push한 뒤에는 sha256:bbb 이미지(v2)를 가리킨다. 아래쪽 노드 1은 오전에 받아 둔 dev(aaa)가 캐시에 있어 IfNotPresent 규칙에 따라 레지스트리에 묻지 않고 v1을 실행한다. 노드 2는 캐시가 없어 레지스트리에서 받아 v2를 실행한다. 같은 이름으로 두 노드가 서로 다른 코드를 돌린다."
        >
          <defs>
            <marker id="ctrArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
            <marker id="ctrArrowNew" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={NEW} />
            </marker>
          </defs>

          {/* ---------- 레지스트리 ---------- */}
          <text x={16} y={18} className={s.t} style={{fontWeight: 700}}>
            레지스트리
          </text>
          <text x={86} y={18} className={s.ts}>
            registry.example.com/team/ingest-api
          </text>
          <rect x={REG.x} y={REG.y} width={REG.w} height={REG.h} rx={10} fill={tint(MUTED, 6)} stroke={MUTED} strokeWidth={1} />

          {/* tag에서 digest로 가는 화살표: 오전(점선, 지금은 아님)과 오후(실선, 지금) */}
          <line x1={chipR + 2} y1={chipMid} x2={DIG_X - 4} y2={AAA_Y + DIG_H / 2} stroke={MUTED} strokeWidth={1.5} strokeDasharray="4 3" markerEnd="url(#ctrArrow)" />
          <line x1={chipR + 2} y1={chipMid} x2={DIG_X - 4} y2={BBB_Y + DIG_H / 2} stroke={NEW} strokeWidth={2} markerEnd="url(#ctrArrowNew)" />
          <text x={150} y={AAA_Y + 6} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            09:00
          </text>
          <text x={150} y={BBB_Y + 30} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: NEW, fontWeight: 700}}>
            14:00 이후
          </text>

          <Chip
            x={CHIP.x}
            y={CHIP.y}
            w={CHIP.w}
            h={CHIP.h}
            label="tag: dev"
            fill={tint(BASE, 8)}
            stroke={BASE}
            tip={tipProps('tag는 이미지에 붙이는 이름표입니다. 같은 이름으로 다시 push하면 이름표만 새 이미지로 옮겨 갑니다. 레지스트리는 이를 막지 않습니다.')}
          />
          <Chip
            x={DIG_X}
            y={AAA_Y}
            w={DIG_W}
            h={DIG_H}
            label="sha256:aaa… (v1)"
            fill={tint(OLD, 12)}
            stroke={OLD}
            dash="4 3"
            tip={tipProps('09:00에 push한 이미지입니다. digest는 내용에서 계산한 값이라 바뀌지 않습니다. 오후에 dev 이름표가 떠난 뒤에도 이 이미지는 digest로 남아 있습니다.')}
          />
          <Chip
            x={DIG_X}
            y={BBB_Y}
            w={DIG_W}
            h={DIG_H}
            label="sha256:bbb… (v2)"
            fill={tint(NEW, 14)}
            stroke={NEW}
            tip={tipProps('14:00에 코드를 고쳐 같은 dev tag로 다시 push한 이미지입니다. 내용이 다르니 digest도 다릅니다. 지금 레지스트리에서 dev를 물으면 이 이미지가 나옵니다.')}
          />

          {/* ---------- 노드 1: 캐시가 있어 묻지 않음 ---------- */}
          <g {...tipProps('노드 1은 오전에 dev를 받아 둔 노드입니다. IfNotPresent는 노드에 같은 이름의 이미지가 있으면 레지스트리에 묻지 않습니다. 그래서 dev가 새 이미지로 옮겨 간 것을 모릅니다.')}>
            <line x1={N1_X + NODE_W / 2} y1={NODE_Y - 4} x2={N1_X + NODE_W / 2} y2={REG.y + REG.h + 4} stroke={BAD} strokeWidth={1.5} strokeDasharray="3 3" />
            <line x1={N1_X + NODE_W / 2} y1={NODE_Y - 4} x2={N1_X + NODE_W / 2} y2={REG.y + REG.h + 4} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={N1_X + NODE_W / 2 - 9} y={NODE_Y - 22} fontSize={15} fontWeight={700} fill={BAD}>
              ✕
            </text>
            <text x={N1_X + NODE_W / 2 + 10} y={NODE_Y - 18} className={s.ts} style={{fill: BAD, fontWeight: 700}}>
              묻지 않음
            </text>
          </g>
          <rect x={N1_X} y={NODE_Y} width={NODE_W} height={NODE_H} rx={10} fill={tint(MUTED, 4)} stroke={MUTED} strokeWidth={1.2} />
          <text x={N1_X + 12} y={NODE_Y + 20} className={s.t} style={{fontWeight: 700}}>
            노드 1
          </text>
          <text x={N1_X + 58} y={NODE_Y + 20} className={s.ts}>
            오전부터 돌던 노드
          </text>
          <Chip
            x={N1_X + 12}
            y={NODE_Y + 30}
            w={NODE_W - 24}
            h={32}
            label="캐시: ingest-api:dev = aaa"
            sub="오전에 받아 둔 이미지"
            fill={tint(OLD, 12)}
            stroke={OLD}
            bold={false}
            tip={tipProps('노드의 로컬 이미지 저장소입니다. 이 노드는 dev라는 이름으로 aaa 이미지를 이미 갖고 있습니다.')}
          />
          <text x={N1_X + 12} y={NODE_Y + 82} className={s.ts}>
            파드 재시작 → 이미 있으니 그대로
          </text>
          <Chip
            x={N1_X + 12}
            y={NODE_Y + 88}
            w={NODE_W - 24}
            h={22}
            label="v1(옛 코드) 실행"
            fill={tint(BAD, 12)}
            stroke={BAD}
            tip={tipProps('고친 코드를 올렸는데 이 노드의 파드는 여전히 옛 코드를 돌립니다. 로그만 보면 같은 dev 이미지라서 원인을 찾기 어렵습니다.')}
          />

          {/* ---------- 노드 2: 캐시가 없어 받음 ---------- */}
          <line x1={N2_X + 104} y1={NODE_Y - 2} x2={N2_X + 104} y2={BBB_Y + DIG_H + 4} stroke={NEW} strokeWidth={2} markerEnd="url(#ctrArrowNew)" />
          <g {...tipProps('노드 2에는 dev 이미지가 없어서 레지스트리에 dev를 묻고 받습니다. 지금 dev가 가리키는 bbb가 내려옵니다.')}>
            <rect x={N2_X + 110} y={NODE_Y - 30} width={92} height={18} fill="none" pointerEvents="all" />
            <text x={N2_X + 112} y={NODE_Y - 17} className={s.ts} style={{fill: NEW, fontWeight: 700}}>
              pull (받기)
            </text>
            <TipMark x={N2_X + 112} y={NODE_Y - 17} text="pull (받기)" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          <rect x={N2_X} y={NODE_Y} width={NODE_W} height={NODE_H} rx={10} fill={tint(MUTED, 4)} stroke={MUTED} strokeWidth={1.2} />
          <text x={N2_X + 12} y={NODE_Y + 20} className={s.t} style={{fontWeight: 700}}>
            노드 2
          </text>
          <text x={N2_X + 58} y={NODE_Y + 20} className={s.ts}>
            새로 배정된 노드
          </text>
          <Chip
            x={N2_X + 12}
            y={NODE_Y + 30}
            w={NODE_W - 24}
            h={32}
            label="캐시: 없음"
            sub="레지스트리에서 dev를 받음"
            fill={tint(MUTED, 8)}
            stroke={MUTED}
            bold={false}
            tip={tipProps('이 노드는 dev 이미지를 한 번도 받은 적이 없습니다. IfNotPresent여도 없으면 받습니다.')}
          />
          <text x={N2_X + 12} y={NODE_Y + 82} className={s.ts}>
            파드 시작 → 없으니 받음 → bbb
          </text>
          <Chip
            x={N2_X + 12}
            y={NODE_Y + 88}
            w={NODE_W - 24}
            h={22}
            label="v2(새 코드) 실행"
            fill={tint(NEW, 14)}
            stroke={NEW}
            tip={tipProps('이 노드의 파드만 고친 코드를 돌립니다. 요청이 어느 파드로 가느냐에 따라 결과가 달라집니다.')}
          />

          <text x={CX} y={H - 14} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            이름은 둘 다 ingest-api:dev, 돌아가는 코드는 서로 다름
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
