import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 인덱스 > shard > segment > 파일의 포함 관계를 상자 안의 상자로 그린다.
// 점선은 논리적 묶음, 실선은 디스크에 실제로 있는 것.
// 좌표: viewBox 600 x 350. 인덱스 x 8~592, shard x 22~578, segment x 36~294 / 306~564.

const W = 600;
const H = 350;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const HOT = {fill: 'var(--vb)', fontWeight: 700};

const TIPS = {
  index: '인덱스: shard 여러 개를 하나의 이름으로 부르는 묶음이고, 그 이름의 폴더에 문서가 따로 쌓이는 것은 아닙니다.',
  shard: 'shard: 혼자서도 검색이 되는 완전한 Lucene 인덱스 하나입니다.',
  segment: 'segment: 한 번 쓰면 고치지 않는 파일 묶음이며, 운영체제의 메모리 세그먼트와는 이름만 같습니다.',
  translog: 'translog: 서버가 갑자기 꺼져도 되살릴 수 있게 받은 작업을 적어 두는 로그입니다.',
};

const SEGMENTS = [
  {
    x: 36,
    name: 'segment _0',
    docs: '문서 1, 2, 3',
    inverted: (
      <>
        연차 → 2, 3 · <tspan style={HOT}>신청 → 1, 3</tspan>
      </>
    ),
    values: '조회수 80, 210, 120',
    source: '문서 1~3 원문',
  },
  {
    x: 306,
    name: 'segment _1',
    docs: '문서 4',
    inverted: (
      <>
        출장 → 4 · <tspan style={HOT}>신청 → 4</tspan>
      </>
    ),
    values: '조회수 45',
    source: '문서 4 원문',
  },
];

export default function StorageLayers() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="인덱스 하나가 디스크에 놓이는 모습"
      caption="점선은 이름만 있는 묶음이고 실선은 디스크에 실제로 있는 폴더와 파일입니다. 역색인은 segment마다 따로 있어서, '신청'을 찾으면 두 segment를 모두 봅니다."
    >
      <div className={s.tipWrap}>
        <div>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className={s.svg}
            role="img"
            aria-label="인덱스 posts 안에 shard 0이 있고, shard 0은 서버 디스크의 폴더 하나다. 그 안에 segment _0(문서 1, 2, 3)과 segment _1(문서 4)이 있으며 각각 역색인, doc values, _source 파일을 따로 가진다. 신청이라는 단어는 두 역색인에 모두 있다. segment 아래에는 translog가 있다."
          >
            <g {...tipProps(TIPS.index)}>
              <rect x={8} y={8} width={584} height={334} rx={10} fill={SURF} stroke="var(--ifm-color-emphasis-600)" strokeWidth={1.3} strokeDasharray="5 4" />
              <text x={22} y={31} className={s.t} style={{fontWeight: 700}}>인덱스 posts</text>
              <TipMark x={22} y={31} text="인덱스 posts" bold anchor="start" />
              <text x={578} y={31} textAnchor="end" className={s.ts}>이름으로 부르는 묶음</text>

              <g {...tipProps(TIPS.shard)}>
                <rect x={22} y={44} width={556} height={286} rx={8} fill={tint('var(--va)', 8)} stroke="var(--va)" strokeWidth={1.5} />
                <text x={36} y={67} className={s.t} style={{fontWeight: 700}}>shard 0</text>
                <TipMark x={36} y={67} text="shard 0" bold anchor="start" />
                <text x={564} y={67} textAnchor="end" className={s.ts}>서버 디스크의 폴더 하나</text>

                {SEGMENTS.map((seg) => (
                  <g key={seg.name} {...tipProps(TIPS.segment)}>
                    <rect x={seg.x} y={80} width={258} height={188} rx={8} fill={tint('var(--vc)', 10)} stroke="var(--vc)" strokeWidth={1.4} />
                    <text x={seg.x + 12} y={101} className={s.t} style={{fontWeight: 700}}>{seg.name}</text>
                    <TipMark x={seg.x + 12} y={101} text={seg.name} bold anchor="start" />
                    <text x={seg.x + 246} y={101} textAnchor="end" className={s.ts}>{seg.docs}</text>
                    {[
                      ['역색인', seg.inverted],
                      ['doc values', seg.values],
                      ['_source', seg.source],
                    ].map(([label, body], i) => (
                      <g key={label}>
                        <rect x={seg.x + 10} y={112 + i * 50} width={238} height={44} rx={5} fill={SURF} stroke={LINE} strokeWidth={1.2} />
                        <text x={seg.x + 20} y={128 + i * 50} className={s.ts}>{label}</text>
                        <text x={seg.x + 20} y={148 + i * 50} className={s.t} style={{fontSize: 12}}>{body}</text>
                      </g>
                    ))}
                  </g>
                ))}

                <g {...tipProps(TIPS.translog)}>
                  <rect x={36} y={278} width={528} height={40} rx={6} fill="var(--ifm-color-emphasis-200)" stroke="var(--ifm-color-emphasis-500)" strokeWidth={1.2} />
                  <text x={48} y={303} className={s.t} style={{fontWeight: 700}}>translog</text>
                  <TipMark x={48} y={303} text="translog" bold anchor="start" />
                  <text x={552} y={303} textAnchor="end" className={s.ts}>받은 작업을 적어 두는 로그 파일</text>
                </g>
              </g>
            </g>
          </svg>
        </div>
        {tipLayer}
      </div>
    </Viz>
  );
}
