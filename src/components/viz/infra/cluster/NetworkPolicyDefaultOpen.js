import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// NetworkPolicy가 하나도 없을 때 agent-api에 접근할 수 있는 연결을 그린 정적 그림.
// 필요한 연결(초록 실선): ingest-api → agent-api, agent-api → vector-db.
// 필요 없지만 열려 있는 연결(빨강 점선): batch의 reindex → agent-api, dev의 debug-shell → agent-api, agent-api → 클러스터 밖 아무 곳.
// 정책이 없으면 쿠버네티스는 모든 파드 사이, 파드와 바깥 사이의 연결을 막지 않는다.

const W = 460;
const H = 314;

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Pod({x, y, w = 112, h = 40, title, sub, color = 'var(--vok)', tip}) {
  const cx = x + w / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 14)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={cx} y={y + 17} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
        {title}
      </text>
      <TipMark x={cx} y={y + 17} text={title} size={12} bold dy={3} />
      <text x={cx} y={y + 32} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
        {sub}
      </text>
    </g>
  );
}

function Ns({x, y, w, h, name, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={9} fill="none" stroke="var(--ifm-color-emphasis-500)" strokeWidth={1.3} strokeDasharray="6 4" pointerEvents="all" />
      <text x={x + 10} y={y + 17} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
        namespace {name}
      </text>
      <TipMark x={x + 10} y={y + 17} text={`namespace ${name}`} size={11.5} bold anchor="start" dy={3} />
    </g>
  );
}

function Link({d, ok, tip, end}) {
  const color = ok ? 'var(--vok)' : 'var(--vbad)';
  const [ex, ey, ang] = end;
  const a = (ang * Math.PI) / 180;
  const p1 = `${ex - 8 * Math.cos(a) - 4 * Math.sin(a)},${ey - 8 * Math.sin(a) + 4 * Math.cos(a)}`;
  const p2 = `${ex - 8 * Math.cos(a) + 4 * Math.sin(a)},${ey - 8 * Math.sin(a) - 4 * Math.cos(a)}`;
  return (
    <g {...tip}>
      <path d={d} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
      <path d={d} fill="none" stroke={color} strokeWidth={1.8} strokeDasharray={ok ? undefined : '5 4'} pointerEvents="none" />
      <polygon points={`${ex},${ey} ${p1} ${p2}`} fill={color} pointerEvents="none" />
    </g>
  );
}

export default function NetworkPolicyDefaultOpen() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="정책이 하나도 없을 때 agent-api에 접근할 수 있는 연결"
      caption="초록 실선은 시스템이 실제로 쓰는 연결이고 빨간 점선은 아무도 쓰지 않지만 열려 있는 연결입니다. NetworkPolicy가 없으면 다른 namespace의 파드도, 실험용으로 띄운 파드도 agent-api의 18081에 그대로 접근할 수 있습니다. agent-api가 클러스터 밖 아무 곳으로 나가는 것도 막지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="namespace rag 안에 ingest-api, agent-api, vector-db 파드가 있다. ingest-api에서 agent-api로, agent-api에서 vector-db로 초록 실선이 있다. 오른쪽 namespace batch의 reindex 파드와 namespace dev의 debug-shell 파드에서 agent-api로 빨간 점선이 있고, agent-api에서 아래 클러스터 밖 상자로도 빨간 점선이 있다."
        >
          <Ns x={8} y={8} w={262} h={204} name="rag" tip={tipProps('예제 시스템이 사는 namespace입니다. ingest-api는 받은 문서를 덤프로 쓰고 agent-api에 색인을 맡기며, agent-api는 vector-db에 색인을 넣습니다.')} />
          <Ns x={290} y={8} w={162} h={92} name="batch" tip={tipProps('밤마다 재색인을 돌리는 CronJob이 사는 namespace입니다. reindex는 vector-db만 쓰면 되고 agent-api를 부를 일이 없다고 합시다.')} />
          <Ns x={290} y={120} w={162} h={92} name="dev" tip={tipProps('개발자가 실험용 파드를 띄우는 namespace입니다. 여기서 띄운 debug-shell은 어떤 이미지를 돌리는지 아무도 모릅니다.')} />

          <Pod x={22} y={36} title="ingest-api" sub="app=ingest-api" tip={tipProps('ingest-api 파드입니다. agent-api를 불러 색인을 맡기는 유일한 정상 호출자입니다.')} />
          <Pod x={150} y={96} title="agent-api" sub=":18081 · 인증 없음" color="var(--vc)" tip={tipProps('agent-api 파드입니다. 클러스터 안에서만 불린다고 생각해 따로 인증을 두지 않았습니다. 18081로 들어오는 요청은 누가 보냈든 색인 작업으로 처리합니다.')} />
          <Pod x={22} y={156} title="vector-db" sub="app=vector-db" tip={tipProps('벡터 DB StatefulSet의 파드입니다. agent-api가 색인을 넣습니다.')} />
          <Pod x={315} y={44} title="reindex" sub="CronJob 파드" tip={tipProps('batch namespace의 reindex 파드입니다. 정책이 없으므로 agent-api에도 접근할 수 있습니다. 설정 실수 하나로 재색인 요청이 agent-api로 몰릴 수 있습니다.')} />
          <Pod x={315} y={156} title="debug-shell" sub="누가 띄웠는지 모름" color="var(--vb)" tip={tipProps('dev namespace의 실험용 파드입니다. 취약한 이미지가 뚫려 공격자가 이 파드를 쥐면 agent-api를 마음대로 부를 수 있습니다.')} />

          <g pointerEvents="none">
            <rect x={8} y={242} width={444} height={44} rx={9} fill={tint('var(--ifm-color-emphasis-500)', 8)} stroke="var(--ifm-color-emphasis-500)" strokeWidth={1.2} />
          </g>
          <g {...tipProps('클러스터 밖입니다. 정책이 없으면 파드는 인터넷이든 사내망이든 아무 곳으로나 나갈 수 있습니다. agent-api가 뚫리면 데이터를 밖으로 보내는 길도 열려 있습니다.')}>
            <rect x={8} y={242} width={444} height={44} fill="none" pointerEvents="all" />
            <text x={230} y={268} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              클러스터 밖 (인터넷, 사내망 아무 곳)
            </text>
            <TipMark x={230} y={268} text="클러스터 밖 (인터넷, 사내망 아무 곳)" size={12} bold dy={3} />
          </g>

          <Link d="M134 66 L178 96" ok end={[178, 96, 34]} tip={tipProps('ingest-api → agent-api:18081. 시스템이 쓰는 연결입니다. 정책을 만든 뒤에도 이것만은 열어 둬야 합니다.')} />
          <Link d="M178 136 L134 166" ok end={[134, 166, 146]} tip={tipProps('agent-api → vector-db. 색인을 넣는 연결로, 역시 필요한 연결입니다.')} />
          <Link d="M315 70 C 290 80, 280 100, 264 108" end={[264, 108, 150]} tip={tipProps('batch의 reindex → agent-api. 필요 없지만 막혀 있지 않습니다.')} />
          <Link d="M315 172 C 290 160, 280 136, 264 124" end={[264, 124, 210]} tip={tipProps('dev의 debug-shell → agent-api. 필요 없지만 막혀 있지 않습니다. NetworkPolicy가 먼저 막아야 할 연결이 이런 것입니다.')} />
          <Link d="M206 136 L206 240" end={[206, 240, 90]} tip={tipProps('agent-api → 클러스터 밖. 들어오는 쪽(ingress)뿐 아니라 나가는 쪽(egress)도 기본으로 모두 열려 있습니다.')} />

          <g pointerEvents="none">
            <line x1={14} y1={302} x2={40} y2={302} stroke="var(--vok)" strokeWidth={1.8} />
            <text x={46} y={306} className={s.ts}>필요한 연결</text>
            <line x1={140} y1={302} x2={166} y2={302} stroke="var(--vbad)" strokeWidth={1.8} strokeDasharray="5 4" />
            <text x={172} y={306} className={s.ts}>필요 없지만 열려 있는 연결</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
