import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 벡터 저장소 네 부류가 "앱과 어떻게 붙고, 벡터와 인덱스가 어디에 있는가"를 나란히 그린 정적 그림.
// 색: 파랑 = 벡터와 인덱스, 초록 = 오브젝트 스토리지(원본), 회색 = 앱과 기존 데이터, 점선 = 캐시나 복제본.
// 좌표: viewBox 460 x 358. 범례 y 0~26, 패널 2x2(폭 222, 높이 150), 위 줄 y 30~180, 아래 줄 y 190~340.
// 패널 안 좌표는 translate로 패널 왼쪽 위를 원점으로 쓴다.

const W = 460;
const H = 358;
const PW = 222;
const PH = 150;
const PX = [4, 234];
const PY = [30, 190];

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BLUE = 'var(--va)';
const GREEN = 'var(--vok)';
const GREY = 'var(--ifm-color-emphasis-500)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TIP = {
  legVec: '벡터와 그 위에 만든 검색 인덱스(HNSW 같은 구조)입니다. 질문과 가까운 벡터를 찾는 데 쓰입니다.',
  legObj: 'S3 같은 오브젝트 스토리지입니다. 저장 단가가 낮은 대신 읽을 때마다 왕복 시간이 걸립니다.',
  legGrey: '앱이나, 벡터가 아닌 기존 데이터(주문, 사용자 같은 일반 테이블)입니다.',
  legDash: '점선은 진짜 원본이 아니라 빠르게 읽으려고 따로 둔 사본(캐시)이나 복제본입니다.',
  t1: '라이브러리나 임베디드 DB를 앱 안에서 부르는 방식입니다. FAISS, hnswlib, Chroma, LanceDB 같은 제품이 여기에 들어갑니다.',
  t2: '이미 쓰는 DB에 벡터 검색을 추가하는 방식입니다. pgvector를 쓰는 Postgres, Elasticsearch, Redis 같은 제품이 여기에 들어갑니다.',
  t3: '벡터 검색을 본업으로 만든 별도 서버입니다. Milvus, Qdrant, Weaviate, Pinecone, Vespa 같은 제품이 여기에 들어갑니다.',
  t4: '원본을 오브젝트 스토리지에 두고 메모리와 SSD는 캐시로 쓰는 방식입니다. turbopuffer, Amazon S3 Vectors 같은 제품이 여기에 들어갑니다.',
  app: '검색을 요청하는 쪽입니다.',
  proc: '앱과 같은 프로세스입니다. 검색 라이브러리가 앱 안에서 돌아가므로 따로 띄우는 서버가 없습니다.',
  vec1: '앱 안에서 벡터와 인덱스를 직접 들고 있습니다. 한 머신의 메모리와 디스크에 다 들어가야 하고, 복제와 갱신은 직접 구현합니다.',
  dbServer: '이미 운영 중인 DB 서버입니다. 새 시스템을 들이지 않고 같은 서버를 씁니다.',
  table: '기존 데이터입니다. 같은 DB 안에 있어서 벡터 검색과 한 번에 조회(JOIN)할 수 있는 경우가 많습니다.',
  vec2: '같은 DB 서버에 벡터 열과 벡터 인덱스를 추가합니다. 대신 검색 부하도 기존 DB가 함께 받습니다.',
  shard: '벡터를 여러 서버(샤드)에 나눠 담습니다. 데이터가 한 서버를 넘어도 늘릴 수 있습니다. 점선은 장애에 대비한 복제본입니다.',
  cache: '자주 읽는 데이터를 메모리와 SSD에 올려 둔 곳입니다. 처음 읽을 때만 오브젝트 스토리지까지 갑니다.',
  obj: '벡터의 원본이 있는 곳입니다. 단가가 낮아 데이터가 많아도 저장 비용이 덜 듭니다.',
};

const markerDef = (
  <marker id="vdArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
  </marker>
);

function Box({x, y, w, h, label, sub, c = GREY, fill = 'none', dash, tipProps, tip, bold = true, size}) {
  const two = !!sub;
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={fill} stroke={c} strokeWidth={1.5} strokeDasharray={dash} pointerEvents="all" />
      <text x={x + w / 2} y={y + (two ? h / 2 - 2 : h / 2 + 4)} textAnchor="middle" className={s.ts} style={{fontWeight: bold ? 700 : 500, fill: 'var(--ifm-font-color-base)', fontSize: size}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + (two ? h / 2 - 2 : h / 2 + 4)} text={label} size={size || 11.5} bold={bold} dy={3} />
      {two ? (
        <text x={x + w / 2} y={y + h / 2 + 12} textAnchor="middle" className={s.ts} style={{fontSize: size}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, y1, x2, y2}) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vdArrow)" />;
}

function Panel({i, title, tipTitle, cap, tipProps, children}) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return (
    <g transform={`translate(${PX[col]} ${PY[row]})`}>
      <rect x={0.5} y={0.5} width={PW - 1} height={PH - 1} rx={8} fill="none" stroke={LINE} />
      <g {...tipProps(tipTitle)}>
        <text x={12} y={20} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
          {title}
        </text>
        <TipMark x={12} y={20} text={title} size={12.5} bold anchor="start" />
      </g>
      {children}
      {cap.map((c, k) => (
        <text key={k} x={PW / 2} y={PH - 22 + k * 15} textAnchor="middle" className={s.ts}>
          {c}
        </text>
      ))}
    </g>
  );
}

function Legend({tipProps}) {
  const y = 14;
  const items = [
    {x: 8, c: BLUE, fill: tint(BLUE, 30), label: '벡터·인덱스', tip: TIP.legVec, w: 64},
    {x: 102, c: GREEN, fill: tint(GREEN, 30), label: '오브젝트 스토리지', tip: TIP.legObj, w: 92},
    {x: 226, c: GREY, fill: 'none', label: '앱·기존 데이터', tip: TIP.legGrey, w: 76},
    {x: 336, c: GREY, fill: 'none', dash: '3 2', label: '캐시·복제본', tip: TIP.legDash, w: 64},
  ];
  return items.map((it) => (
    <g key={it.label} {...tipProps(it.tip)}>
      <rect x={it.x} y={y - 9} width={11} height={11} rx={2.5} fill={it.fill} stroke={it.c} strokeWidth={1.5} strokeDasharray={it.dash} />
      <text x={it.x + 16} y={y} className={s.ts}>
        {it.label}
      </text>
      <TipMark x={it.x + 16} y={y} text={it.label} size={11.5} anchor="start" />
    </g>
  ));
}

export default function VectorDbFourKinds() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="벡터 저장소 네 부류: 앱과 어떻게 붙고 벡터는 어디에 있나"
      caption="같은 벡터 검색이라도 앱 안에서 도는지, 기존 DB에 얹는지, 전용 서버를 따로 두는지, 오브젝트 스토리지에 원본을 두는지에 따라 메모리·디스크 비용과 운영 부담이 달라집니다. 제품은 한 칸에 딱 들어맞지 않고 구조가 가까운 쪽을 보는 틀입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="벡터 저장소 네 부류의 구조를 비교한 그림이다. 첫째 라이브러리는 서버 없이 앱 프로세스 안에 벡터와 인덱스가 있다. 둘째 범용 DB 확장은 앱이 기존 DB 서버에 접속하고 그 안에 기존 테이블과 벡터 인덱스가 같이 있다. 셋째 전용 벡터 DB는 앱이 여러 샤드로 나뉜 벡터 서버에 접속한다. 넷째 오브젝트 스토리지형은 앱이 메모리와 SSD 캐시를 거쳐 오브젝트 스토리지의 원본을 읽는다."
        >
          <defs>{markerDef}</defs>
          <Legend tipProps={tipProps} />

          {/* 1. 라이브러리·임베디드 */}
          <Panel i={0} title="1. 라이브러리·임베디드" tipTitle={TIP.t1} cap={['서버가 없고', '앱 안에서 검색이 돌아감']} tipProps={tipProps}>
            <g {...tipProps(TIP.proc)}>
              <rect x={10} y={32} width={202} height={80} rx={8} fill="none" stroke={GREY} strokeWidth={1.5} pointerEvents="all" />
              <text x={20} y={49} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
                내 앱 프로세스
              </text>
              <TipMark x={20} y={49} text="내 앱 프로세스" size={11.5} bold anchor="start" dy={3} />
            </g>
            <Box x={34} y={62} w={154} h={38} label="벡터 + 인덱스" sub="(메모리·로컬 디스크)" c={BLUE} fill={tint(BLUE, 22)} tip={TIP.vec1} tipProps={tipProps} />
          </Panel>

          {/* 2. 범용 DB의 벡터 확장 */}
          <Panel i={1} title="2. 범용 DB의 벡터 확장" tipTitle={TIP.t2} cap={['이미 쓰는 DB 하나에', '벡터를 같이 둠']} tipProps={tipProps}>
            <Box x={10} y={58} w={40} h={30} label="앱" c={GREY} tip={TIP.app} tipProps={tipProps} />
            <Arrow x1={52} y1={73} x2={68} y2={73} />
            <g {...tipProps(TIP.dbServer)}>
              <rect x={70} y={32} width={142} height={80} rx={8} fill="none" stroke={GREY} strokeWidth={1.5} pointerEvents="all" />
              <text x={80} y={49} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
                기존 DB 서버
              </text>
              <TipMark x={80} y={49} text="기존 DB 서버" size={11.5} bold anchor="start" dy={3} />
            </g>
            <Box x={78} y={58} w={60} h={46} label="기존" sub="테이블" c={GREY} tip={TIP.table} tipProps={tipProps} />
            <Box x={144} y={58} w={60} h={46} label="벡터" sub="+ 인덱스" c={BLUE} fill={tint(BLUE, 22)} tip={TIP.vec2} tipProps={tipProps} />
          </Panel>

          {/* 3. 전용 벡터 DB */}
          <Panel i={2} title="3. 전용 벡터 DB" tipTitle={TIP.t3} cap={['벡터 검색이 본업,', '샤드·복제·필터를 이 용도로 설계']} tipProps={tipProps}>
            <Box x={10} y={58} w={40} h={30} label="앱" c={GREY} tip={TIP.app} tipProps={tipProps} />
            {[0, 1, 2].map((k) => {
              const y = 34 + k * 26;
              return (
                <g key={`sh-${k}`}>
                  <rect x={106} y={y + 3} width={96} height={22} rx={6} fill="none" stroke={BLUE} strokeWidth={1.2} strokeDasharray="3 2" pointerEvents="none" />
                  <Arrow x1={52} y1={73} x2={91} y2={y + 11} />
                  <Box x={92} y={y} w={96} h={22} label={`샤드 ${k + 1}`} c={BLUE} fill={tint(BLUE, 22)} tip={TIP.shard} tipProps={tipProps} />
                </g>
              );
            })}
          </Panel>

          {/* 4. 오브젝트 스토리지 기반 */}
          <Panel i={3} title="4. 오브젝트 스토리지형" tipTitle={TIP.t4} cap={['원본은 오브젝트 스토리지에,', '메모리·SSD는 캐시']} tipProps={tipProps}>
            <Box x={16} y={33} w={190} h={20} label="내 앱" c={GREY} tip={TIP.app} tipProps={tipProps} />
            <Arrow x1={111} y1={55} x2={111} y2={61} />
            <Box x={16} y={62} w={190} h={20} label="캐시 (메모리·SSD)" c={BLUE} fill={tint(BLUE, 14)} dash="4 3" tip={TIP.cache} tipProps={tipProps} />
            <Arrow x1={111} y1={84} x2={111} y2={90} />
            <Box x={16} y={91} w={190} h={20} label="오브젝트 스토리지 (원본)" c={GREEN} fill={tint(GREEN, 24)} tip={TIP.obj} tipProps={tipProps} />
          </Panel>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
