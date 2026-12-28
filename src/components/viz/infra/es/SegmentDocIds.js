import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// segment 안의 세 저장소(역색인, _source 원문, doc values)를 내부 번호가 어떻게 잇는지 보여 준다.
// 문서를 고르면 그 문서가 든 segment에서만 같은 내부 번호가 있는 칸을 주황(--vb)과 굵은 테두리로 표시한다.
// 좌표: viewBox 600 x 398. segment _0 상자 y 8~216, segment _1 상자 y 226~390.
// 상자 안의 세 표는 x 18~168(역색인), 175~435(원문), 442~582(doc values).

const W = 600;
const H = 398;
const ROW = 22;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SEGMENTS = [
  {
    name: 'segment _0',
    count: 3,
    y: 8,
    h: 208,
    index: [
      ['방법', [0]],
      ['신청', [0, 2]],
      ['연차', [1, 2]],
      ['일수', [1]],
      ['절차', [2]],
      ['휴가', [0, 1]],
    ],
    docs: [
      {id: 1, title: '휴가 신청 방법', views: 80},
      {id: 2, title: '연차 휴가 일수', views: 210},
      {id: 3, title: '연차 신청 절차', views: 120},
    ],
  },
  {
    name: 'segment _1',
    count: 1,
    y: 226,
    h: 164,
    index: [
      ['방법', [0]],
      ['서식', [0]],
      ['신청', [0]],
      ['출장', [0]],
    ],
    docs: [{id: 4, title: '출장 신청 방법 출장 신청 서식', views: 45}],
  },
];

const NOTES = {
  1: 'segment _0의 내부 번호 0입니다. 역색인의 방법·신청·휴가 줄, 원문의 0번 줄, doc values의 0번 줄이 모두 같은 문서를 가리킵니다.',
  2: 'segment _0의 내부 번호 1입니다. 역색인의 연차·일수·휴가 줄, 원문의 1번 줄, doc values의 1번 줄이 모두 같은 문서를 가리킵니다.',
  3: 'segment _0의 내부 번호 2입니다. 역색인의 신청·연차·절차 줄, 원문의 2번 줄, doc values의 2번 줄이 모두 같은 문서를 가리킵니다.',
  4: 'segment _1의 내부 번호 0입니다. 역색인의 방법·서식·신청·출장 줄, 원문의 0번 줄, doc values의 0번 줄이 모두 같은 문서를 가리킵니다. segment _0에도 0번이 있지만 그것은 다른 문서(_id 1)입니다.',
};

function Cell({x, y, label, on, anchor = 'middle'}) {
  return (
    <text x={x} y={y + 15} textAnchor={anchor} className={s.t} style={{fontSize: 11.5, fontWeight: on ? 700 : 400}}>{label}</text>
  );
}

function Head({x, y, w, title, cols}) {
  return (
    <g>
      <text x={x} y={y + 40} className={s.t} style={{fontSize: 12, fontWeight: 700}}>{title}</text>
      {cols.map(([label, cx, anchor]) => (
        <text key={label} x={cx} y={y + 58} textAnchor={anchor || 'middle'} className={s.ts}>{label}</text>
      ))}
      <line x1={x} y1={y + 64} x2={x + w} y2={y + 64} stroke={LINE} />
    </g>
  );
}

function RowMark({x, y, w}) {
  return <rect x={x} y={y + 1} width={w} height={ROW - 2} rx={5} fill={tint('var(--vb)', 20)} stroke="var(--vb)" strokeWidth={1.8} />;
}

export default function SegmentDocIds() {
  const [sel, setSel] = useState(3);
  const selSeg = sel === 4 ? 1 : 0;
  const selNum = sel === 4 ? 0 : sel - 1;

  return (
    <Viz
      title="내부 번호가 세 저장소를 잇는다"
      caption="내부 번호는 segment마다 0부터 다시 매깁니다. 단추로 문서를 고르면 그 문서의 번호가 있는 칸이 주황으로 표시됩니다."
    >
      <Controls>
        {[1, 2, 3, 4].map((id) => (
          <Btn key={id} on={sel === id} onClick={() => setSel(id)}>{`_id ${id}`}</Btn>
        ))}
      </Controls>
      <div>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={`_id ${sel} 문서를 고른 상태. ${NOTES[sel]}`}>
          {SEGMENTS.map((seg, si) => {
            const active = si === selSeg;
            const y = seg.y;
            return (
              <g key={seg.name} opacity={active ? 1 : 0.62}>
                <rect x={8} y={y} width={584} height={seg.h} rx={10} fill="none" stroke={active ? 'var(--ifm-color-emphasis-600)' : LINE} strokeWidth={active ? 1.6 : 1} />
                <text x={18} y={y + 19} className={s.t} style={{fontWeight: 700}}>{seg.name}</text>
                <text x={106} y={y + 19} className={s.ts}>{`문서 ${seg.count}건`}</text>

                <Head x={18} y={y} w={150} title="역색인" cols={[['단어', 40], ['내부 번호', 82, 'start']]} />
                <Head x={175} y={y} w={260} title="원문 (_source)" cols={[['내부 번호', 203], ['_id', 248], ['title', 270, 'start']]} />
                <Head x={442} y={y} w={140} title="doc values" cols={[['내부 번호', 472], ['view_count', 540]]} />

                {seg.index.map(([word, nums], i) => {
                  const ry = y + 68 + i * ROW;
                  return (
                    <g key={word}>
                      <Cell x={40} y={ry} label={word} on={active && nums.indexOf(selNum) >= 0} />
                      {nums.map((n, j) => {
                        const on = active && n === selNum;
                        const x = 82 + j * 30;
                        return (
                          <g key={n}>
                            <rect x={x} y={ry + 1} width={24} height={ROW - 2} rx={5} fill={on ? tint('var(--vb)', 20) : SURF} stroke={on ? 'var(--vb)' : LINE} strokeWidth={on ? 1.8 : 1} />
                            <Cell x={x + 12} y={ry} label={n} on={on} />
                          </g>
                        );
                      })}
                    </g>
                  );
                })}

                {seg.docs.map((d, n) => {
                  const ry = y + 68 + n * ROW;
                  const on = active && n === selNum;
                  return (
                    <g key={d.id}>
                      {on ? <RowMark x={175} y={ry} w={260} /> : null}
                      <Cell x={203} y={ry} label={n} on={on} />
                      <Cell x={248} y={ry} label={d.id} on={on} />
                      <Cell x={270} y={ry} label={d.title} on={on} anchor="start" />
                      {on ? <RowMark x={442} y={ry} w={140} /> : null}
                      <Cell x={472} y={ry} label={n} on={on} />
                      <Cell x={540} y={ry} label={d.views} on={on} />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      <Note>{NOTES[sel]}</Note>
    </Viz>
  );
}
