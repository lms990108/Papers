import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 문서를 하나씩 읽어 넣는 for 루프 스크립트가 도중에 죽었을 때 생기는 일을, 문서 5건(문서당 청크 2개)으로 줄여 보여 주는 정적 그림.
// ① 3번째 문서에서 죽음 -> ② 처음부터 다시 돌리면 순번 ID가 이어져 같은 청크가 두 벌이 됨 -> ③ 문서가 수정돼도 어느 청크가 그 문서 것인지 기록이 없음.
// 칸 안의 숫자는 청크 ID(넣은 순서대로 붙인 순번). 파랑은 인덱스에 들어간 청크, 주황은 다시 돌려 새로 들어간 중복 청크, 빨강은 죽은 자리.
// 좌표: viewBox 460 x 372. 패널 ① y 18~104, ② y 126~236, ③ y 262~336.

const W = 460;
const H = 372;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BLUE = 'var(--va)';
const ORANGE = 'var(--vb)';
const RED = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const DOC_W = 78;
const DOC_GAP = 6;
const DOC_X0 = (W - (5 * DOC_W + 4 * DOC_GAP)) / 2; // 23
const DOC_H = 48;
const CW = 17;
const CH = 18;
const CG = 2;
const docX = (i) => DOC_X0 + i * (DOC_W + DOC_GAP);

const P1 = {headY: 18, docY: 28, statusY: 96};
const P2 = {headY: 126, subY: 142, docY: 152, barY: 208, textY: 224, noteY: 244};
const P3 = {headY: 276, docY: 286};
const DIV1 = 112;
const DIV2 = 258;

const KIND = {
  ok: {fill: tint(BLUE, 30), stroke: BLUE, tip: (id) => `청크 ${id}번입니다. 인덱스에 들어간 청크이고, ID는 넣은 순서대로 붙인 순번입니다.`},
  dup: {fill: tint(ORANGE, 38), stroke: ORANGE, tip: (id) => `청크 ${id}번입니다. 다시 돌리면서 새로 들어간 청크인데, 앞서 들어간 청크와 내용이 같아 중복입니다. 순번 ID는 달라서 덮어쓰이지 않습니다.`},
  pending: {fill: 'none', stroke: MUTED, dash: '3 2', tip: () => '아직 처리하지 못한 청크 자리입니다. 스크립트가 죽어서 여기까지 오지 못했습니다.'},
  crash: {fill: 'none', stroke: RED, dash: '3 2', tip: () => '이 문서를 처리하다가 스크립트가 죽었습니다. 청크가 인덱스에 들어갔는지 확신할 수 없는 자리입니다.'},
  unknown: {fill: tint(BLUE, 14), stroke: BLUE, tip: (id) => `청크 ${id}번입니다. ID가 순번이라 어느 문서에서 나온 청크인지 알 수 없습니다.`},
};

const TIP_HEAD1 = '문서 1건씩 읽고, 청크로 쪼개고, 임베딩을 만들어 넣는 for 루프입니다. 그림은 문서 5건, 문서당 청크 2개로 줄였습니다. 청크 1억 개 중 70% 지점에서 죽는 경우도 같은 모양입니다.';
const TIP_HEAD2 = '체크포인트(어디까지 했는지 기록)가 없어서 어디까지 들어갔는지 모르고 처음부터 다시 돌린 경우입니다. 청크 ID가 넣은 순서대로 1, 2, 3으로 붙는 순번이라 같은 청크도 새 ID를 받습니다.';
const TIP_HEAD3 = '문서가 수정되면 그 문서의 옛 청크를 지우고 새 청크를 넣어야 합니다. 그러려면 어느 청크가 그 문서에서 나왔는지 알아야 합니다.';
const TIP_DUP = '같은 문서의 같은 내용이 두 번 들어간 상태입니다. 검색하면 같은 근거가 top-k 자리를 두 개 차지해서 다른 근거가 밀려납니다.';
const TIP_NOTE2 = 'top-k는 질문과 가까운 순서로 돌려주는 상위 k개입니다. 중복 청크가 이 자리를 두 개 쓰면 그만큼 다른 근거가 빠집니다.';
const TIP_STATUS = {
  done: '이 문서의 청크 2개가 인덱스에 들어갔습니다.',
  crash: '스크립트가 이 문서에서 죽었습니다. 앞 문서는 들어갔고 이 문서부터는 어디까지 갔는지 기록이 없습니다.',
  pending: '아직 처리하지 못한 문서입니다.',
};
const tipDoc = (n, extra) => `문서 d${n}입니다. ${extra}`;

function Cells({x, y, cells, tipProps}) {
  const w = cells.length * CW + (cells.length - 1) * CG;
  const cx0 = x + (DOC_W - w) / 2;
  return cells.map((c, i) => {
    const k = KIND[c.kind];
    return (
      <g key={`${c.id}-${i}`} {...tipProps(k.tip(c.id))}>
        <rect x={cx0 + i * (CW + CG)} y={y} width={CW} height={CH} rx={3} fill={k.fill} stroke={k.stroke} strokeDasharray={k.dash} strokeWidth={1.3} pointerEvents="all" />
        <text x={cx0 + i * (CW + CG) + CW / 2} y={y + 13} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 600, fill: c.kind === 'crash' ? RED : undefined}}>
          {c.kind === 'pending' || c.kind === 'crash' ? '?' : c.id}
        </text>
      </g>
    );
  });
}

function Doc({i, y, n, state, cells, tipProps, extra}) {
  const x = docX(i);
  const stroke = state === 'crash' ? RED : state === 'pending' ? MUTED : LINE;
  return (
    <g>
      <g {...tipProps(tipDoc(n, extra))}>
        <rect x={x} y={y} width={DOC_W} height={DOC_H} rx={7} fill={SURF} stroke={stroke} strokeWidth={state === 'crash' ? 2 : 1.3} strokeDasharray={state === 'pending' ? '4 3' : undefined} />
        <text x={x + DOC_W / 2} y={y + 15} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
          {`문서 d${n}`}
        </text>
        <TipMark x={x + DOC_W / 2} y={y + 15} text={`문서 d${n}`} size={12.5} bold dy={2.5} />
      </g>
      <Cells x={x} y={y + 24} cells={cells} tipProps={tipProps} />
    </g>
  );
}

const ok = (id) => ({id, kind: 'ok'});
const dup = (id) => ({id, kind: 'dup'});
const unk = (id) => ({id, kind: 'unknown'});

export default function IngestionNaiveLoop() {
  const {tipProps, tipLayer} = useSvgTip();
  const p1 = [
    {state: 'done', cells: [ok(1), ok(2)], extra: '넣기를 마쳤습니다.'},
    {state: 'done', cells: [ok(3), ok(4)], extra: '넣기를 마쳤습니다.'},
    {state: 'crash', cells: [{id: 0, kind: 'crash'}, {id: 0, kind: 'crash'}], extra: '처리하던 중에 스크립트가 죽었습니다.'},
    {state: 'pending', cells: [{id: 0, kind: 'pending'}, {id: 0, kind: 'pending'}], extra: '아직 읽지 않았습니다.'},
    {state: 'pending', cells: [{id: 0, kind: 'pending'}, {id: 0, kind: 'pending'}], extra: '아직 읽지 않았습니다.'},
  ];
  const status = [
    ['done', '넣음'],
    ['done', '넣음'],
    ['crash', '여기서 죽음'],
    ['pending', '아직'],
    ['pending', '아직'],
  ];
  const p2 = [
    {cells: [ok(1), ok(2), dup(5), dup(6)], extra: '처음 돌릴 때 청크 1, 2가 들어갔고, 다시 돌리면서 같은 내용이 5, 6으로 한 번 더 들어갔습니다.'},
    {cells: [ok(3), ok(4), dup(7), dup(8)], extra: '처음 돌릴 때 청크 3, 4가 들어갔고, 다시 돌리면서 같은 내용이 7, 8로 한 번 더 들어갔습니다.'},
    {cells: [ok(9), ok(10)], extra: '이번 재실행에서 처음 들어갔으므로 한 벌입니다.'},
    {cells: [ok(11), ok(12)], extra: '이번 재실행에서 처음 들어갔으므로 한 벌입니다.'},
    {cells: [ok(13), ok(14)], extra: '이번 재실행에서 처음 들어갔으므로 한 벌입니다.'},
  ];
  const dx = docX(0);
  const dupMid = (dx + docX(1) + DOC_W) / 2;
  const dupEnd = docX(1) + DOC_W;
  const restMid = (docX(2) + docX(4) + DOC_W) / 2;

  // 패널 ③: 문서 d2 수정 -> 순번 ID만 있는 청크 4개
  const modW = DOC_W;
  const ARR_X1 = DOC_X0 + modW + 3;
  const ARR_X2 = ARR_X1 + 30;
  const IDX_X = ARR_X2 + 6;
  const IDX_W = 64;
  const IDX_GAP = 6;

  return (
    <Viz
      title="스크립트 하나로 돌리는 for 루프가 죽으면 생기는 일"
      caption="문서 5건, 문서당 청크 2개로 줄여 그렸습니다. 칸 안의 숫자는 청크 ID이고, 넣은 순서대로 1, 2, 3 순번을 붙였다고 가정했습니다. 파랑은 인덱스에 들어간 청크, 주황은 다시 돌리면서 중복으로 들어간 청크, 빨강은 죽은 자리입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="for 루프로 문서 5건을 넣다가 3번째 문서에서 죽은 상황을 세 단계로 보여 주는 그림이다. 첫째, 문서 d1과 d2의 청크 1부터 4가 들어간 뒤 d3에서 죽는다. 둘째, 처음부터 다시 돌리면 순번 ID가 5부터 이어져 d1과 d2의 청크가 두 벌이 된다. 셋째, 문서 d2가 수정돼도 순번 ID만 있어서 어느 청크가 d2의 것인지 알 수 없다."
        >
          {/* ① 도중에 죽음 */}
          <g {...tipProps(TIP_HEAD1)}>
            <text x={DOC_X0} y={P1.headY} className={s.t} style={{fontWeight: 700}}>
              ① 도중에 죽음 (문서 5건 중 3번째에서)
            </text>
            <TipMark x={DOC_X0} y={P1.headY} text="① 도중에 죽음" bold anchor="start" />
          </g>
          {p1.map((d, i) => (
            <Doc key={`a-${i}`} i={i} y={P1.docY} n={i + 1} state={d.state} cells={d.cells} extra={d.extra} tipProps={tipProps} />
          ))}
          {status.map(([k, label], i) => (
            <g key={`st-${i}`} {...tipProps(TIP_STATUS[k])}>
              <text x={docX(i) + DOC_W / 2} y={P1.statusY} textAnchor="middle" className={s.ts} style={k === 'crash' ? {fill: RED, fontWeight: 700} : undefined}>
                {label}
              </text>
              <TipMark x={docX(i) + DOC_W / 2} y={P1.statusY} text={label} size={11.5} bold={k === 'crash'} dy={3} />
            </g>
          ))}

          <line x1={16} y1={DIV1} x2={W - 16} y2={DIV1} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ② 처음부터 다시 */}
          <g {...tipProps(TIP_HEAD2)}>
            <text x={DOC_X0} y={P2.headY} className={s.t} style={{fontWeight: 700}}>
              ② 같은 스크립트를 처음부터 다시 돌리면
            </text>
            <TipMark x={DOC_X0} y={P2.headY} text="② 같은 스크립트를 처음부터 다시 돌리면" bold anchor="start" />
          </g>
          <text x={DOC_X0} y={P2.subY} className={s.ts}>
            순번 ID는 이어서 붙으므로 d1은 5, 6번부터 새로 들어갑니다
          </text>
          {p2.map((d, i) => (
            <Doc key={`b-${i}`} i={i} y={P2.docY} n={i + 1} state="done" cells={d.cells} extra={d.extra} tipProps={tipProps} />
          ))}
          <g {...tipProps(TIP_DUP)}>
            <line x1={dx} y1={P2.barY} x2={dupEnd} y2={P2.barY} stroke={RED} strokeWidth={2} />
            <text x={dupMid} y={P2.textY} textAnchor="middle" className={s.ts} style={{fill: RED, fontWeight: 700}}>
              같은 청크가 두 벌
            </text>
            <TipMark x={dupMid} y={P2.textY} text="같은 청크가 두 벌" size={11.5} bold dy={3} />
          </g>
          <text x={restMid} y={P2.textY} textAnchor="middle" className={s.ts}>
            나머지는 한 벌
          </text>
          <g {...tipProps(TIP_NOTE2)}>
            <text x={W / 2} y={P2.noteY} textAnchor="middle" className={s.ts}>
              같은 근거가 top-k 자리를 두 개 차지합니다
            </text>
            <TipMark x={W / 2} y={P2.noteY} text="top-k" size={11.5} w={30} anchor="middle" dy={3} />
          </g>

          <line x1={16} y1={DIV2} x2={W - 16} y2={DIV2} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ③ 수정 */}
          <g {...tipProps(TIP_HEAD3)}>
            <text x={DOC_X0} y={P3.headY - 10} className={s.t} style={{fontWeight: 700}}>
              ③ 문서 d2가 수정되면 (①에서 들어간 청크 기준)
            </text>
            <TipMark x={DOC_X0} y={P3.headY - 10} text="③ 문서 d2가 수정되면" bold anchor="start" />
          </g>
          <g {...tipProps('원본에서 문서 d2의 내용이 바뀌었습니다. 인덱스의 d2 청크를 지우고 새 청크를 넣어야 합니다.')}>
            <rect x={DOC_X0} y={P3.docY} width={modW} height={DOC_H} rx={7} fill={tint(ORANGE, 22)} stroke={ORANGE} strokeWidth={2} />
            <text x={DOC_X0 + modW / 2} y={P3.docY + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              문서 d2
            </text>
            <text x={DOC_X0 + modW / 2} y={P3.docY + 36} textAnchor="middle" className={s.ts} style={{fill: ORANGE, fontWeight: 700}}>
              수정됨
            </text>
          </g>
          <line x1={ARR_X1} y1={P3.docY + DOC_H / 2} x2={ARR_X2} y2={P3.docY + DOC_H / 2} stroke={MUTED} strokeWidth={1.5} />
          <path d={`M${ARR_X2 - 6} ${P3.docY + DOC_H / 2 - 4} L${ARR_X2} ${P3.docY + DOC_H / 2} L${ARR_X2 - 6} ${P3.docY + DOC_H / 2 + 4}`} fill="none" stroke={MUTED} strokeWidth={1.5} />
          {[1, 2, 3, 4].map((id, i) => (
            <g key={`c-${id}`} {...tipProps(KIND.unknown.tip(id))}>
              <rect x={IDX_X + i * (IDX_W + IDX_GAP)} y={P3.docY} width={IDX_W} height={DOC_H} rx={7} fill={KIND.unknown.fill} stroke={BLUE} strokeWidth={1.3} />
              <text x={IDX_X + i * (IDX_W + IDX_GAP) + IDX_W / 2} y={P3.docY + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                {`청크 ${id}`}
              </text>
              <text x={IDX_X + i * (IDX_W + IDX_GAP) + IDX_W / 2} y={P3.docY + 36} textAnchor="middle" className={s.ts}>
                출처 ?
              </text>
              <TipMark x={IDX_X + i * (IDX_W + IDX_GAP) + IDX_W / 2} y={P3.docY + 36} text="출처 ?" size={11.5} dy={3} />
            </g>
          ))}
          <g {...tipProps('청크에 문서 ID(doc_id)를 따로 적어 두지 않았다면, 인덱스만 봐서는 어느 청크가 d2에서 나왔는지 알 수 없습니다. 그래서 d2의 옛 청크를 골라 지울 수 없습니다.')}>
            <text x={W / 2} y={P3.docY + DOC_H + 24} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: RED}}>
              어느 청크가 d2에서 나왔는지 기록이 없어 지울 수 없음
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
