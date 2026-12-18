import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 입구가 둘인 색인 파이프라인 구조도(정적).
// 왼쪽: 원천(게시판 DB, EAI). 가운데: Kafka Connect 클러스터(worker 2개, Debezium task 1개)와 topic 둘. 오른쪽: indexer → ES.
// 색: Connect 보라(--vc), topic 주황(--vb), 우리 앱 파랑(--va), 바깥 시스템 회색.
// 좌표: viewBox 460 x 336.

const W = 460;
const H = 336;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, color, title, sub, sub2, tip, tipProps, dash, fillPct = 14, titleSize = 12}) {
  const cx = x + w / 2;
  const lines = [sub, sub2].filter(Boolean);
  const top = y + h / 2 - (lines.length * 14) / 2 + 4;
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, fillPct)} stroke={color} strokeWidth={1.4} strokeDasharray={dash} pointerEvents="all" />
      <text x={cx} y={top} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: titleSize}}>
        {title}
      </text>
      <TipMark x={cx} y={top} text={title} size={titleSize} bold dy={3} />
      {lines.map((l, i) => (
        <text key={l} x={cx} y={top + 15 + i * 13} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {l}
        </text>
      ))}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED}) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.5} markerEnd="url(#ccf-arrow)" />;
}

export default function ConnectCdcFlow() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="DB 변경과 API 호출, 두 입구를 가진 색인 파이프라인"
      caption="왼쪽 위: 게시판 DB의 변경은 Kafka Connect 클러스터에서 도는 Debezium task가 WAL을 읽어 topic board.public.board_posts에 씁니다. 왼쪽 아래: EAI의 호출은 지금처럼 ingest-api가 docs.ingest에 씁니다. indexer는 두 topic을 함께 구독하고, 청킹·임베딩·색인은 그대로입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="구조도. 게시판 DB에서 Kafka Connect 클러스터의 worker-0에 있는 Debezium task로, 다시 topic board.public.board_posts로 간다. EAI는 ingest-api를 거쳐 topic docs.ingest로 간다. 두 topic은 indexer로 모이고 indexer는 Elasticsearch docs-v1에 색인한다."
        >
          <defs>
            <marker id="ccf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 원천 */}
          <Box
            x={8} y={30} w={118} h={62} color={MUTED}
            title="게시판 DB" sub="PostgreSQL" sub2="WAL (변경 로그)"
            tip="게시판 DB(PostgreSQL)입니다. wal_level=logical로 두면 커밋된 변경이 WAL에 논리적으로 남고, replication slot이 Debezium이 어디까지 읽었는지 기억합니다."
            tipProps={tipProps}
          />
          <Box
            x={8} y={186} w={118} h={36} color={MUTED}
            title="EAI"
            tip="외부 연계 시스템입니다. 문서가 바뀌면 ingest-api를 호출해 {op, doc_id, version, …} 이벤트를 보냅니다."
            tipProps={tipProps}
          />
          <Box
            x={8} y={244} w={118} h={40} color="var(--va)"
            title="ingest-api" sub="Python 수신 API"
            tip="ingest-api: 받은 이벤트를 key=doc_id로 docs.ingest에 씁니다. push 입구입니다."
            tipProps={tipProps}
          />
          <Arrow x1={67} y1={222} x2={67} y2={242} />

          {/* Connect 클러스터 */}
          <g {...tipProps('Kafka Connect 클러스터: group.id가 같은 worker들이 커넥터와 task를 나눠 맡습니다. 상태는 Kafka 안의 내부 topic에 있으니 worker 파드 자체에는 지킬 데이터가 없습니다.')}>
            <rect x={146} y={14} width={160} height={116} rx={9} fill={tint('var(--vc)', 6)} stroke="var(--vc)" strokeWidth={1.3} strokeDasharray="5 4" pointerEvents="all" />
            <text x={226} y={30} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12, fill: 'var(--vc)'}}>
              Kafka Connect 클러스터
            </text>
            <TipMark x={226} y={30} text="Kafka Connect 클러스터" size={12} bold dy={3} />
          </g>
          <Box
            x={154} y={40} w={70} h={56} color="var(--vc)" fillPct={20}
            title="worker-0" sub="board-cdc" sub2="task 0"
            tip="worker-0에서 커넥터 board-cdc(Debezium PostgreSQL)의 task 0이 돕니다. PostgreSQL 커넥터는 task를 늘 하나만 씁니다."
            tipProps={tipProps}
          />
          <Box
            x={230} y={40} w={70} h={56} color="var(--vc)" dash="3 3" fillPct={6}
            title="worker-1" sub="빈 자리"
            tip="worker-1: 지금은 맡은 task가 없습니다. worker-0이 죽으면 board-cdc의 task를 이어받습니다. 다른 커넥터를 추가하면 여기에 배치될 수 있습니다."
            tipProps={tipProps}
          />
          <g {...tipProps('내부 topic 세 개: connect-configs(커넥터 설정), connect-offsets(source 커넥터가 읽은 위치, Debezium은 LSN), connect-status(커넥터·task 상태). 커넥터를 지워도 connect-offsets의 기록은 남습니다.')}>
            <rect x={150} y={104} width={152} height={18} fill="none" pointerEvents="all" />
            <text x={226} y={117} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              connect-configs · offsets · status
            </text>
            <TipMark x={226} y={117} text="connect-configs · offsets · status" size={10.5} dy={3} />
          </g>
          <Arrow x1={126} y1={64} x2={152} y2={66} />

          {/* topic */}
          <Box
            x={146} y={160} w={160} h={40} color="var(--vb)"
            title="board.public.board_posts" titleSize={11} sub="key = id, CDC 이벤트"
            tip="Debezium이 쓰는 topic입니다. 이름은 topic.prefix.스키마.테이블이고 value에 before, after, source, op가 담깁니다. DELETE 뒤에는 value가 null인 tombstone이 따라옵니다."
            tipProps={tipProps}
          />
          <Arrow x1={189} y1={96} x2={189} y2={158} />
          <Box
            x={146} y={244} w={160} h={40} color="var(--vb)"
            title="docs.ingest" sub="key = doc_id, partition 6"
            tip="EAI 이벤트가 쌓이는 topic입니다. 같은 문서의 변경은 key가 같아 같은 partition에 순서대로 쌓입니다."
            tipProps={tipProps}
          />
          <Arrow x1={126} y1={264} x2={144} y2={264} />

          {/* indexer, ES */}
          <Box
            x={326} y={160} w={126} h={124} color="var(--va)"
            title="indexer" sub="consumer group" sub2="두 topic 구독"
            tip="indexer: 직접 짠 Python 컨슈머입니다. CDC 이벤트는 from_debezium()으로 {op, doc_id, version, …} 꼴로 바꾸고, 그다음 청킹(청크당 약 500 token) → 임베딩 → ES bulk 색인은 EAI 이벤트와 같은 코드로 처리합니다."
            tipProps={tipProps}
          />
          <text x={389} y={262} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            청킹 → 임베딩 → bulk
          </text>
          <Arrow x1={306} y1={180} x2={324} y2={180} />
          <Arrow x1={306} y1={264} x2={324} y2={264} />
          <Box
            x={326} y={298} w={126} h={32} color={MUTED}
            title="ES docs-v1"
            tip="Elasticsearch 인덱스 docs-v1(alias docs)입니다. 문서가 아니라 임베딩이 붙은 청크 단위로 저장됩니다."
            tipProps={tipProps}
          />
          <Arrow x1={389} y1={284} x2={389} y2={296} />

          <text x={8} y={318} className={s.ts} style={{fontSize: 10.5, fill: MUTED}}>
            CDC 입구가 늘어도
          </text>
          <text x={8} y={331} className={s.ts} style={{fontSize: 10.5, fill: MUTED}}>
            indexer 뒤쪽은 그대로
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
