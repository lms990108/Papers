import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';

// 1억 × 1024차원, M = 16. 본문 계산표(원본 보관 + 양자화본 구성)와 같은 값이다.
// 디스크에는 항상 모든 조각이 저장되고, RAM에는 검색 때마다 닿는 조각만 올라온다.
// 막대 높이는 GB에 비례한다(두 패널의 눈금이 같다).

const ORIG = 409.6; // 원본 FP32
const GRAPH = 12.8; // HNSW 그래프(M = 16): 양자화해도 변하지 않음
const BASE = ORIG + GRAPH; // 422.4: FP32 전부 RAM일 때의 RAM 합
const PX = 0.5; // GB당 픽셀
const AREA_H = 290;
const LABEL_H = 30;

const CONFIGS = [
  {id: 'fp32', t: 'FP32 · 전부 RAM', q: null, qName: '', qGb: 0, ramOrig: true},
  {id: 'int8', t: 'int8 + 원본 디스크', q: true, qName: 'int8', qGb: 102.4, ramOrig: false},
  {id: 'int4', t: 'int4 + 원본 디스크', q: true, qName: 'int4', qGb: 51.2, ramOrig: false},
  {id: 'bin', t: 'binary + 원본 디스크', q: true, qName: 'binary', qGb: 12.8, ramOrig: false},
];

const COLOR = {
  orig: 'var(--vb)',
  q: 'var(--va)',
  graph: 'var(--vc)',
};

const r1 = (x) => Math.round(x * 10) / 10;
const gb = (x) => `${r1(x).toFixed(1)}GB`;

// 한 패널에 놓이는 조각(아래에서 위 순서: 그래프, 양자화본, 원본)과 그 크기
function pieces(cfg, place) {
  const hasQ = cfg.q;
  const orig = place === 'disk' ? true : cfg.ramOrig;
  return [
    {id: 'graph', gb: GRAPH, on: true, name: '그래프'},
    {id: 'q', gb: hasQ ? cfg.qGb : 0, on: !!hasQ, name: cfg.qName || '양자화본'},
    {id: 'orig', gb: ORIG, on: orig, name: '원본 FP32'},
  ];
}

function layout(list) {
  let bottom = 0;
  let prevLabel = -Infinity;
  return list.map((p) => {
    const h = p.on ? p.gb * PX : 0;
    const row = {...p, h, bottom};
    // 라벨은 조각 가운데에 두되, 얇은 조각끼리 겹치지 않게 위로 밀어 올린다.
    const want = bottom + h / 2 - LABEL_H / 2;
    const lb = p.on ? Math.max(want, 0, prevLabel + LABEL_H + 2) : Math.max(want, 0);
    row.label = Math.min(lb, AREA_H - LABEL_H);
    if (p.on) prevLabel = row.label;
    bottom += h;
    return row;
  });
}

// hover 풀이. 조각 풀이는 조각 종류와 구성에 따라, 제목과 기준선 풀이는 패널에 따라 정해진다.
const TIP_TITLE = {
  RAM: '검색 때마다 닿는 조각만 올라오는 메모리입니다. 모자라면 프로세스가 죽거나 느려집니다.',
  'SSD 디스크': '모든 조각이 저장되는 디스크입니다. 원본은 여기 두고 후보 몇 개만 읽어 옵니다.',
};
const TIP_REF = 'FP32를 전부 RAM에 올렸을 때의 합 422.4GB입니다. 다른 구성이 이 선에서 얼마나 내려오는지 보면 됩니다.';
const tipPiece = (r) => {
  if (r.id === 'graph') return `HNSW 그래프입니다. 벡터 사이 이웃 링크 목록이라 양자화해도 줄지 않고 어느 구성에서나 ${gb(GRAPH)}입니다.`;
  if (r.id === 'q') return `${r.name} 양자화본입니다. 거친 벡터로 후보를 뽑는 데 쓰고 RAM에 올라옵니다. 크기는 ${gb(r.gb)}입니다.`;
  return `원본 FP32 벡터입니다. 1024차원 × 4B × 1억 개 = ${gb(ORIG)}입니다. rescoring 때 후보만 읽어 순위를 바로잡습니다.`;
};

function Panel({title, sum, rows, reduce, shrink, refLabel, tipProps}) {
  const tr = reduce ? 'none' : 'bottom 0.45s ease, height 0.45s ease, opacity 0.35s ease';
  return (
    <div style={{flex: '1 1 0', minWidth: 0}}>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4, fontSize: '0.85rem'}}>
        <b {...tipProps(TIP_TITLE[title])} style={{cursor: 'help', borderBottom: '1px dotted var(--ifm-color-emphasis-500)'}}>{title}</b>
        <span style={{fontVariantNumeric: 'tabular-nums', color: 'var(--ifm-color-emphasis-700)'}}>합 {gb(sum)}</span>
      </div>
      <div
        style={{
          position: 'relative',
          height: AREA_H,
          overflow: 'hidden',
          borderRadius: 8,
          border: '1px solid var(--ifm-color-emphasis-300)',
          background: 'var(--ifm-color-emphasis-100)',
        }}
      >
        {rows.map((r) => (
          <div
            key={r.id}
            {...(r.on ? tipProps(tipPiece(r)) : {})}
            style={{
              cursor: r.on ? 'help' : undefined,
              pointerEvents: r.on ? 'auto' : 'none',
              position: 'absolute',
              left: 8,
              width: '42%',
              bottom: r.bottom,
              height: r.h,
              opacity: r.on ? 1 : 0,
              background: `color-mix(in srgb, ${COLOR[r.id]} 60%, transparent)`,
              borderTop: r.h >= 2 ? `1.5px solid ${COLOR[r.id]}` : 'none',
              boxSizing: 'border-box',
              transition: tr,
            }}
          />
        ))}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: BASE * PX,
            borderTop: '1px dashed var(--ifm-color-emphasis-600)',
            pointerEvents: 'none',
          }}
        />
        {/* 얇은 기준선에서도 잘 잡히도록 투명한 굵은 띠를 겹친다 */}
        <div
          {...tipProps(TIP_REF)}
          style={{
            cursor: 'help',
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: BASE * PX - 4,
            height: 9,
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: 6,
            bottom: BASE * PX + 2,
            fontSize: 11,
            lineHeight: 1.2,
            color: 'var(--ifm-color-emphasis-700)',
            pointerEvents: 'none',
          }}
        >
          {refLabel}
        </div>
        {rows.map((r) => (
          <div
            key={`l-${r.id}`}
            style={{
              position: 'absolute',
              left: 'calc(42% + 16px)',
              right: 4,
              bottom: r.label,
              height: LABEL_H,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              fontSize: 11.5,
              lineHeight: 1.25,
              opacity: r.on ? 1 : 0,
              transition: reduce ? 'none' : 'bottom 0.45s ease, opacity 0.35s ease',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{display: 'flex', alignItems: 'center', gap: 5, color: 'var(--ifm-font-color-base)'}}>
              <i style={{width: 9, height: 9, flex: 'none', borderRadius: 2, background: COLOR[r.id]}} />
              {r.name}
            </span>
            <span style={{paddingLeft: r.id === 'graph' && shrink ? 0 : 14, color: 'var(--ifm-color-emphasis-700)', fontVariantNumeric: 'tabular-nums'}}>
              {gb(r.gb)}
              {r.id === 'graph' && shrink ? <b style={{marginLeft: 4, color: 'var(--vbad)'}}>불변</b> : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TierStack() {
  const {tipProps, tipLayer} = useSvgTip();
  const [id, setId] = useState('int8');
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    try {
      setReduce(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      setReduce(false);
    }
  }, []);

  const cfg = CONFIGS.find((c) => c.id === id);
  const ramRows = layout(pieces(cfg, 'ram'));
  const diskRows = layout(pieces(cfg, 'disk'));
  const ramSum = ramRows.reduce((a, r) => a + (r.on ? r.gb : 0), 0);
  const diskSum = diskRows.reduce((a, r) => a + (r.on ? r.gb : 0), 0);
  const dRam = ramSum - BASE;
  const dDisk = diskSum - BASE;
  const share = Math.round((GRAPH / ramSum) * 1000) / 10;
  const isBase = cfg.id === 'fp32';
  const sign = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${gb(Math.abs(x))}`;

  const note = isBase
    ? `원본 ${gb(ORIG)}와 그래프 ${gb(GRAPH)}가 모두 RAM에 올라 있습니다. 디스크에는 같은 내용이 저장되어 있어 합이 ${gb(BASE)}로 같습니다. 점선이 이 기준선이고, 다른 구성에서도 같은 높이에 그어 두었습니다.`
    : `RAM에서 원본 ${gb(ORIG)}가 내려가고 그 자리에 ${cfg.qName} 양자화본 ${gb(cfg.qGb)}가 올라옵니다. 원본은 디스크에만 남고, 디스크에는 원본·양자화본·그래프가 모두 있어 ${gb(diskSum)}로 ${gb(cfg.qGb)} 늘었습니다. 그래프 ${gb(GRAPH)}는 어느 구성에서도 같고, 지금 RAM 합의 ${share}%를 차지합니다.`;

  return (
    <Viz
      title="양자화하면 조각은 어디에 놓이나"
      caption="청크 1억 개, 1024차원, M = 16 기준의 계산값이고 용량 산정 문서의 계산표와 같은 숫자입니다. 막대 높이는 GB에 비례하고 두 패널의 눈금이 같습니다. 파랑이 양자화본, 주황이 원본 FP32, 보라가 HNSW 그래프입니다. 구성을 FP32에서 binary까지 바꿔 보며 RAM 합이 줄 때 디스크 합이 얼마나 늘어나는지, 보라 막대가 줄어드는지 확인해 보세요."
    >
      <Controls>
        <span className={s.ts}>구성</span>
        {CONFIGS.map((c) => (
          <Btn key={c.id} on={id === c.id} onClick={() => setId(c.id)}>{c.t}</Btn>
        ))}
      </Controls>
      <div className={s.tipWrap} style={{display: 'flex', gap: 12}} role="img" aria-label={`구성 ${cfg.t}. RAM 합 ${gb(ramSum)}, 디스크 합 ${gb(diskSum)}. 그래프 ${gb(GRAPH)}는 RAM에서도 줄지 않습니다.`}>
        <Panel title="RAM" sum={ramSum} rows={ramRows} reduce={reduce} shrink refLabel={`FP32 전부 RAM ${gb(BASE)}`} tipProps={tipProps} />
        <Panel title="SSD 디스크" sum={diskSum} rows={diskRows} reduce={reduce} refLabel={`${gb(BASE)}`} tipProps={tipProps} />
        {tipLayer}
      </div>
      <Stats>
        <Stat label="RAM 합" value={gb(ramSum)} tone={isBase ? undefined : 'good'} />
        <Stat label="디스크 합" value={gb(diskSum)} />
        <Stat label="RAM 변화 (FP32 대비)" value={isBase ? '기준' : sign(dRam)} />
        <Stat label="디스크 변화 (FP32 대비)" value={isBase ? '기준' : sign(dDisk)} />
        <Stat label="RAM 합 중 그래프 비중" value={`${share}%`} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}
