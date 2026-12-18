import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 구조 그림(정적). Elasticsearch 자원 rag-es 하나를 apply하면 ECK operator가 만드는 쿠버네티스 자원.
// 위: Elasticsearch 자원 → elastic-operator. 가운데: nodeSet마다 StatefulSet 하나, 파드마다 PVC 하나.
// 아래: Service 둘, Secret 둘, PDB 하나. agent-api·indexer는 rag-es-es-http 로 붙는다.

const W = 460;
const H = 430;

const SURF = 'var(--ifm-background-surface-color)';
const BASE = 'var(--ifm-font-color-base)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, label, sub, color, tip, tipProps, bold = true, size = 11.5}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 16)} stroke={color} strokeWidth={1.4} pointerEvents="all" />
      <text x={x + w / 2} y={sub ? y + h / 2 - 3 : y + h / 2 + 4} textAnchor="middle" className={s.t} style={{fontSize: size, fontWeight: bold ? 700 : 500}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={sub ? y + h / 2 - 3 : y + h / 2 + 4} text={label} size={size} bold={bold} dy={3} />
      {sub ? (
        <text x={x + w / 2} y={y + h / 2 + 12} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, y1, x2, y2}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const p1 = `${hx - 4 * Math.sin(a)},${hy + 4 * Math.cos(a)}`;
  const p2 = `${hx + 4 * Math.sin(a)},${hy - 4 * Math.cos(a)}`;
  return (
    <g>
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={MUTED} strokeWidth={1.4} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={MUTED} />
    </g>
  );
}

function StsPanel({x, y, name, nodeSet, roles, size, color, tipProps}) {
  const w = 205;
  const h = 150;
  const podW = 58;
  return (
    <g>
      <g {...tipProps(`StatefulSet ${name}: nodeSet "${nodeSet}" 하나가 StatefulSet 하나가 됩니다. 업데이트 전략은 OnDelete라 파드를 언제 바꿀지는 operator가 정합니다.`)}>
        <rect x={x} y={y} width={w} height={h} rx={8} fill={tint(color, 6)} stroke={color} strokeWidth={1.2} strokeDasharray="5 3" pointerEvents="all" />
        <text x={x + 8} y={y + 16} className={s.ts} style={{fontSize: 10.5, fontWeight: 700}}>
          {`StatefulSet ${name}`}
        </text>
        <text x={x + 8} y={y + 30} className={s.ts} style={{fontSize: 9.5}}>
          {roles}
        </text>
      </g>
      {[0, 1, 2].map((i) => {
        const px = x + 8 + i * (podW + 7);
        const pname = `${name}-${i}`;
        return (
          <g key={i}>
            <g {...tipProps(`파드 ${pname}: Elasticsearch 노드 하나입니다. 이름 끝 번호가 고정이라 재시작해도 같은 이름, 같은 PVC로 다시 뜹니다.`)}>
              <rect x={px} y={y + 40} width={podW} height={46} rx={5} fill={tint(color, 26)} stroke={color} strokeWidth={1.2} pointerEvents="all" />
              <text x={px + podW / 2} y={y + 60} textAnchor="middle" className={s.ts} style={{fontSize: 10, fontWeight: 600}}>
                {`${nodeSet}-${i}`}
              </text>
              <text x={px + podW / 2} y={y + 75} textAnchor="middle" className={s.ts} style={{fontSize: 9}}>
                파드
              </text>
            </g>
            <line x1={px + podW / 2} y1={y + 86} x2={px + podW / 2} y2={y + 100} stroke={MUTED} />
            <g {...tipProps(`PVC elasticsearch-data-${pname}: volumeClaimTemplates로 파드마다 하나씩 만든 디스크(${size})입니다. 파드가 다른 노드로 옮겨도 이 PVC를 다시 붙입니다.`)}>
              <rect x={px + 4} y={y + 100} width={podW - 8} height={36} rx={4} fill={tint(MUTED, 10)} stroke={MUTED} strokeWidth={1} pointerEvents="all" />
              <text x={px + podW / 2} y={y + 116} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fontWeight: 600}}>
                PVC
              </text>
              <text x={px + podW / 2} y={y + 129} textAnchor="middle" className={s.ts} style={{fontSize: 9}}>
                {size}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}

export default function EckNodeSets() {
  const {tipProps, tipLayer} = useSvgTip();
  const blue = 'var(--va)';
  const orange = 'var(--vb)';
  const purple = 'var(--vc)';
  const green = 'var(--vok)';

  return (
    <Viz
      title="Elasticsearch 자원 하나를 apply하면 operator가 만드는 것"
      caption="사용자는 위 왼쪽의 Elasticsearch 자원 rag-es만 적습니다. elastic-operator가 nodeSet마다 StatefulSet을 만들고 파드마다 PVC를 붙이며, 접속용 Service, 비밀번호와 인증서 Secret, PodDisruptionBudget도 만듭니다. 앱은 rag-es-es-http Service로 붙습니다. PVC 크기는 이 페이지의 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="Elasticsearch 자원 rag-es를 elastic-operator가 읽어, master nodeSet은 StatefulSet rag-es-es-master와 파드 3개, data nodeSet은 StatefulSet rag-es-es-data와 파드 3개로 만든다. 파드마다 PVC가 하나씩 붙는다. 그 밖에 Service rag-es-es-http 포트 9200과 rag-es-es-transport, Secret rag-es-es-elastic-user와 rag-es-es-http-certs-public, PDB rag-es-es-default가 생긴다. agent-api와 indexer는 rag-es-es-http로 붙는다."
        >
          <Box
            x={20}
            y={14}
            w={190}
            h={58}
            label="Elasticsearch rag-es"
            sub="nodeSets: master×3, data×3"
            color={BASE}
            tipProps={tipProps}
            tip="사용자가 적는 것은 이 자원 하나입니다. 버전, nodeSet, 디스크, 리소스를 여기에 적고, 바꿀 때도 여기만 고칩니다."
          />
          <Box
            x={250}
            y={14}
            w={190}
            h={58}
            label="elastic-operator"
            sub="namespace elastic-system"
            color={purple}
            tipProps={tipProps}
            tip="elastic-operator: Elasticsearch 자원을 지켜보며 실제 자원을 그 내용에 맞춥니다. 누가 StatefulSet을 손으로 고쳐도 다시 되돌립니다."
          />
          <Arrow x1={210} y1={43} x2={250} y2={43} />
          <text x={230} y={36} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
            읽음
          </text>
          <Arrow x1={345} y1={72} x2={345} y2={98} />
          <text x={352} y={90} className={s.ts} style={{fontSize: 9.5}}>
            만들고 계속 맞춤
          </text>

          <StsPanel x={20} y={104} name="rag-es-es-master" nodeSet="master" roles="node.roles: master" size="10Gi" color={purple} tipProps={tipProps} />
          <StsPanel x={235} y={104} name="rag-es-es-data" nodeSet="data" roles="data_hot, data_content, ingest" size="320Gi" color={blue} tipProps={tipProps} />

          {/* 아래: Service, Secret, PDB */}
          <Box
            x={20}
            y={330}
            w={135}
            h={46}
            label="rag-es-es-http"
            sub="Service :9200"
            color={green}
            size={11}
            tipProps={tipProps}
            tip="rag-es-es-http: 앱이 붙는 Service입니다(포트 9200, TLS). 주소는 https://rag-es-es-http.rag.svc:9200입니다."
          />
          <Box
            x={163}
            y={330}
            w={135}
            h={46}
            label="rag-es-es-transport"
            sub="Service :9300"
            color={green}
            size={11}
            tipProps={tipProps}
            tip="rag-es-es-transport: 노드끼리 shard를 주고받고 클러스터 상태를 나누는 통신용 Service입니다. 앱은 쓰지 않습니다."
          />
          <Box
            x={306}
            y={330}
            w={134}
            h={46}
            label="rag-es-es-default"
            sub="PodDisruptionBudget"
            color={orange}
            size={11}
            tipProps={tipProps}
            tip="rag-es-es-default: 클러스터가 green일 때만 파드 하나를 내려도 된다는 PDB입니다. kubectl drain이 이 규칙을 지킵니다."
          />
          <Box
            x={20}
            y={272}
            w={205}
            h={46}
            label="rag-es-es-elastic-user"
            sub="Secret: elastic 비밀번호"
            color={MUTED}
            size={11}
            tipProps={tipProps}
            tip="rag-es-es-elastic-user: 관리자 계정 elastic의 비밀번호가 든 Secret입니다. 앱에는 이 계정 대신 권한을 좁힌 API key를 줍니다."
          />
          <Box
            x={235}
            y={272}
            w={205}
            h={46}
            label="rag-es-es-http-certs-public"
            sub="Secret: ca.crt"
            color={MUTED}
            size={11}
            tipProps={tipProps}
            tip="rag-es-es-http-certs-public: HTTP TLS 인증서를 검증할 CA(ca.crt)가 든 Secret입니다. 앱 파드에 볼륨으로 붙여 신뢰하게 합니다."
          />

          <g {...tipProps('agent-api(검색)와 indexer(bulk 색인)는 rag-es-es-http Service 하나로 붙습니다. 어느 파드가 요청을 받든 Elasticsearch가 알맞은 shard로 넘깁니다.')}>
            <rect x={20} y={392} width={135} height={30} rx={6} fill={tint(BASE, 6)} stroke={BASE} strokeWidth={1} strokeDasharray="3 2" pointerEvents="all" />
            <text x={87.5} y={411} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
              agent-api · indexer
            </text>
          </g>
          <Arrow x1={87.5} y1={392} x2={87.5} y2={378} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
