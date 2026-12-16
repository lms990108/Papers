import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// VectorIndex 커스텀 리소스를 맡는 Operator가 도는 순서를 번호 화살표로 보여 주는 정적 그림.
// ① CRD 등록 ② VectorIndex docs 저장 ③ Operator가 watch로 알아챔 ④ vector-db 컬렉션과 CronJob을 만듦 ⑤ status를 씀.
// 예제 이름(vectorindexes.rag.example.com, vector-index-operator, reindex-docs)은 설명을 위한 것이다.
// 색: 사람이 적는 것 파랑(--va), API 서버 보라(--vc), Operator 주황(--vb), 실제로 생기는 자원 초록(--vok).
// 좌표: viewBox 460 x 320.

const W = 460;
const H = 320;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const C_USER = 'var(--va)';
const C_API = 'var(--vc)';
const C_OP = 'var(--vb)';
const C_RES = 'var(--vok)';

const USER = {x: 12, y: 44, w: 112, h: 58};
const API = {x: 150, y: 24, w: 172, h: 160};
const CRD = {x: 160, y: 46, w: 152, h: 48};
const CR = {x: 160, y: 104, w: 152, h: 70};
const OP = {x: 346, y: 70, w: 104, h: 62};
const VDB = {x: 190, y: 232, w: 136, h: 50};
const CJ = {x: 336, y: 232, w: 114, h: 50};

function Arrow({x1, y1, x2, y2, color = MUTED, dashed = false}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const p1 = `${x2},${y2}`;
  const p2 = `${hx - 4 * Math.sin(a)},${hy + 4 * Math.cos(a)}`;
  const p3 = `${hx + 4 * Math.sin(a)},${hy - 4 * Math.cos(a)}`;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.6} strokeDasharray={dashed ? '4 3' : undefined} />
      <polygon points={`${p1} ${p2} ${p3}`} fill={color} />
    </g>
  );
}

function Num({x, y, n, tip}) {
  return (
    <g {...tip}>
      <circle cx={x} cy={y} r={9} fill={SURF} stroke={BASE} strokeWidth={1.3} pointerEvents="all" />
      <text x={x} y={y + 4} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 700}}>
        {n}
      </text>
    </g>
  );
}

function Box({b, color, title, lines = [], tip, fill = 14, bold = true}) {
  return (
    <g {...tip}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={7} fill={tint(color, fill)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={b.x + 8} y={b.y + 16} className={s.t} style={{fontWeight: bold ? 700 : 600, fontSize: 12}}>
        {title}
      </text>
      <TipMark x={b.x + 8} y={b.y + 16} text={title} size={12} bold={bold} anchor="start" dy={3} />
      {lines.map((l, i) => (
        <text key={l} x={b.x + 8} y={b.y + 31 + i * 13} className={s.ts} style={{fontSize: 10.5}}>
          {l}
        </text>
      ))}
    </g>
  );
}

export default function ApiAndCrdOperatorFlow() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="커스텀 리소스 하나가 실제 자원이 되기까지"
      caption="파랑은 사람이 적는 것, 보라는 API 서버에 저장된 것, 주황은 Operator, 초록은 Operator가 만든 실제 자원입니다. ①②까지는 저장만 되고, ③④⑤는 Operator가 조정 루프로 계속 되풀이합니다. Operator가 없으면 ②에서 멈춥니다. 이름은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽 사람이 CRD와 VectorIndex docs를 API 서버에 apply한다. 오른쪽 vector-index-operator가 API 서버의 VectorIndex를 watch로 알아채고, 아래쪽 vector-db에 docs 컬렉션을, CronJob reindex-docs를 만든 뒤, VectorIndex의 status에 Ready를 쓴다."
        >
          {/* 상자 */}
          <Box
            b={USER}
            color={C_USER}
            title="사람"
            lines={['kubectl apply', 'CRD, VectorIndex']}
            tip={tipProps('사람은 원하는 상태만 적습니다. CRD로 새 kind를 등록하고, 그 kind의 객체 VectorIndex docs에 컬렉션 이름과 차원을 적습니다.')}
          />
          <g {...tipProps('API 서버와 그 뒤의 etcd입니다. CRD도 커스텀 리소스도 다른 객체처럼 여기에 저장됩니다. API 서버는 저장하고 검사할 뿐 컬렉션을 만들지는 않습니다.')}>
            <rect x={API.x} y={API.y} width={API.w} height={API.h} rx={9} fill={tint(C_API, 6)} stroke={C_API} strokeWidth={1.5} pointerEvents="all" />
            <text x={API.x + 8} y={API.y + 16} className={s.ts} style={{fill: BASE, fontWeight: 700}}>
              API 서버 (etcd에 저장)
            </text>
            <TipMark x={API.x + 8} y={API.y + 16} text="API 서버 (etcd에 저장)" size={11} bold anchor="start" dy={3} />
          </g>
          <Box
            b={CRD}
            color={C_API}
            fill={16}
            title="CRD"
            lines={['vectorindexes.', 'rag.example.com']}
            tip={tipProps('CRD가 등록되면 /apis/rag.example.com/v1alpha1/.../vectorindexes 경로가 생기고, 스키마로 값을 검사합니다. kubectl get vi가 이때부터 됩니다.')}
          />
          <Box
            b={CR}
            color={C_API}
            fill={16}
            title="VectorIndex docs"
            lines={['spec: dimension 1024', 'spec: reindex 0 2 * * *', 'status: phase Ready']}
            tip={tipProps('커스텀 리소스 객체입니다. spec은 사람이 적은 원하는 상태, status는 Operator가 적는 현재 상태입니다. status subresource를 켜 두면 둘을 고치는 권한을 나눌 수 있습니다.')}
          />
          <Box
            b={OP}
            color={C_OP}
            title="Operator"
            lines={['vector-index-', 'operator (파드)']}
            tip={tipProps('VectorIndex를 맡는 컨트롤러입니다. rag namespace에 Deployment로 떠 있고, VectorIndex 변경을 watch하다가 원하는 상태와 실제가 다르면 차이를 메웁니다. 이 운영 지식이 코드로 들어 있어 Operator라고 부릅니다.')}
          />
          <Box
            b={VDB}
            color={C_RES}
            title="vector-db"
            lines={['StatefulSet', '컬렉션 docs 생성']}
            tip={tipProps('Operator가 vector-db의 API를 불러 docs 컬렉션을 만듭니다. 이미 있으면 차원이 맞는지만 확인합니다.')}
          />
          <Box
            b={CJ}
            color={C_RES}
            title="CronJob"
            lines={['reindex-docs', '주인: VectorIndex']}
            tip={tipProps('Operator가 spec.reindexSchedule대로 만든 CronJob입니다. ownerReference가 VectorIndex docs를 가리켜, VectorIndex를 지우면 함께 지워집니다. 누가 이것만 지우면 Operator가 다시 만듭니다.')}
          />

          {/* 화살표 */}
          <Arrow x1={USER.x + USER.w} y1={62} x2={CRD.x} y2={66} color={C_USER} />
          <Arrow x1={USER.x + USER.w} y1={86} x2={CR.x} y2={132} color={C_USER} />
          <Arrow x1={CR.x + CR.w} y1={118} x2={OP.x} y2={92} color={C_OP} dashed />
          <Arrow x1={OP.x} y1={118} x2={CR.x + CR.w} y2={160} color={C_OP} />
          <Arrow x1={OP.x + 30} y1={OP.y + OP.h} x2={VDB.x + VDB.w - 20} y2={VDB.y} color={C_OP} />
          <Arrow x1={OP.x + 70} y1={OP.y + OP.h} x2={CJ.x + 64} y2={CJ.y} color={C_OP} />

          {/* 번호 */}
          <Num x={142} y={64} n="①" tip={tipProps('① CRD를 apply해 API 서버에 VectorIndex라는 kind를 등록합니다.')} />
          <Num x={142} y={109} n="②" tip={tipProps('② VectorIndex docs를 apply합니다. 스키마 검사를 통과하면 저장되고, 여기까지는 아무 일도 일어나지 않습니다.')} />
          <Num x={331} y={105} n="③" tip={tipProps('③ Operator가 API 서버에 VectorIndex 변경을 watch해 두었다가 docs가 생긴 것을 알아챕니다. 주기적으로 전체를 다시 훑어 놓친 것도 맞춥니다.')} />
          <Num x={372} y={196} n="④" tip={tipProps('④ 원하는 상태와 실제를 비교해 없는 것을 만듭니다. vector-db에 docs 컬렉션, CronJob reindex-docs. 이미 맞으면 아무것도 하지 않습니다.')} />
          <Num x={331} y={140} n="⑤" tip={tipProps('⑤ 결과를 VectorIndex docs의 status에 씁니다. kubectl get vi의 PHASE 칸이 Ready로 찹니다.')} />

          <text x={W / 2} y={H - 16} textAnchor="middle" className={s.ts}>
            ③④⑤는 한 번으로 끝나지 않고 조정 루프로 계속 되풀이됩니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
