import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// (x * w + b).sigmoid()를 계산할 때 kernel이 메모리를 오가는 횟수.
// mode="before": 연산마다 kernel이 따로 돌아 8번 오간다(상황 그림). mode="after": torch.compile이 kernel 하나로 묶어 4번 오간다.
// 텐서는 원소 100만 개의 float32라 하나가 4MB. 파랑 화살표는 원래 입력과 최종 결과, 주황은 중간 결과(t1, t2)가 메모리를 오가는 것.
// 좌표: viewBox 460 x 226. 제목 y 18, 요약 y 38, kernel 상자 y 58~, 화살표 y 106~150, 메모리 막대 y 150~178, 범례 y 204.

const W = 460;
const H = 226;
const SURF = 'var(--ifm-background-surface-color)';
const BLUE = 'var(--va)';
const ORANGE = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const K_Y = 58;
const K_H = 40;
const ARROW_TOP = K_Y + K_H; // 98
const MEM_Y = 152;
const MEM_H = 28;
const PILL_W = 28;
const PILL_H = 16;

// 화살표 하나: dir 'up'은 메모리에서 kernel로 읽기, 'down'은 kernel에서 메모리로 쓰기.
const KERNELS_BEFORE = [
  {name: 'kernel 1: mul', op: 'x * w', cx: 80, arrows: [
    {dx: -40, dir: 'up', t: 'x', mid: false},
    {dx: 0, dir: 'up', t: 'w', mid: false},
    {dx: 40, dir: 'down', t: 't1', mid: true},
  ]},
  {name: 'kernel 2: add', op: 't1 + b', cx: 230, arrows: [
    {dx: -40, dir: 'up', t: 't1', mid: true},
    {dx: 0, dir: 'up', t: 'b', mid: false},
    {dx: 40, dir: 'down', t: 't2', mid: true},
  ]},
  {name: 'kernel 3: sigmoid', op: 'sigmoid(t2)', cx: 380, arrows: [
    {dx: -20, dir: 'up', t: 't2', mid: true},
    {dx: 20, dir: 'down', t: 'out', mid: false},
  ]},
];
const KERNELS_AFTER = [
  {name: 'kernel 1개: mul + add + sigmoid', op: '', cx: 230, wide: true, arrows: [
    {x: 90, dir: 'up', t: 'x', mid: false},
    {x: 160, dir: 'up', t: 'w', mid: false},
    {x: 230, dir: 'up', t: 'b', mid: false},
    {x: 370, dir: 'down', t: 'out', mid: false},
  ]},
];

const TENSOR_TIP = {
  x: '입력 텐서 x입니다. 원소 100만 개의 float32(4바이트)라 4MB입니다.',
  w: '입력 텐서 w입니다. x와 같은 크기(4MB)입니다.',
  b: '입력 텐서 b입니다. x와 같은 크기(4MB)입니다.',
  out: '최종 결과입니다. 이것만은 반드시 메모리에 써야 합니다.',
};

export default function PytorchKernelTrips({mode = 'before'}) {
  const {tipProps, tipLayer} = useSvgTip();
  const after = mode === 'after';
  const kernels = after ? KERNELS_AFTER : KERNELS_BEFORE;
  const trips = kernels.reduce((a, k) => a + k.arrows.length, 0);
  const title = after ? '묶은 뒤: kernel 하나로 이어서 계산' : '묶기 전: 연산마다 kernel이 따로 돎';
  const summary = after
    ? `kernel 1개 · 메모리를 오간 횟수 ${trips}번 = ${trips * 4}MB`
    : `kernel 3개 · 메모리를 오간 횟수 ${trips}번 = ${trips * 4}MB`;
  const summaryTip = after
    ? '입력 x, w, b를 읽는 3번과 최종 결과를 쓰는 1번이라 4번이고, 텐서 하나가 4MB라서 16MB입니다. 묶기 전(8번, 32MB)의 절반입니다.'
    : '메모리를 오간 횟수는 화살표 수입니다. 읽기와 쓰기를 합쳐 8번이고, 텐서 하나가 4MB라서 32MB입니다.';

  return (
    <Viz
      title={title}
      caption={after
        ? '같은 x * w + b 뒤에 sigmoid를 붙인 계산입니다. 중간 결과 t1과 t2는 GPU 안의 빠른 저장소에 머물러서 메모리까지 가지 않습니다. 곱셈과 덧셈 횟수는 그대로입니다.'
        : 'x * w + b 뒤에 sigmoid를 붙인 계산을 PyTorch 기본 방식으로 돌릴 때입니다. 위쪽 상자가 kernel이고, 아래쪽 막대가 GPU 메모리이며, 화살표 하나가 텐서 하나를 읽거나 쓰는 한 번입니다. 주황은 입력도 최종 결과도 아닌 중간 결과가 메모리를 오가는 화살표입니다.'}
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 520}} role="img" aria-label={after ? 'kernel 하나가 입력 3개를 읽고 결과 1개만 메모리에 쓰는 그림' : '세 kernel이 각각 메모리에서 읽고 쓰며 모두 8번 오가는 그림'}>
          <defs>
            <marker id="pkt-blue" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 0 L8 4 L0 8 z" fill={BLUE} />
            </marker>
            <marker id="pkt-orange" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 0 L8 4 L0 8 z" fill={ORANGE} />
            </marker>
          </defs>

          <g {...tipProps(summaryTip)}>
            <text x={24} y={26} className={s.t} style={{fontWeight: 700}}>{summary}</text>
            <TipMark x={24} y={26} text={summary} bold anchor="start" />
          </g>

          {/* kernel 상자와 화살표 */}
          {kernels.map((k) => {
            const bw = k.wide ? 400 : 130;
            const bx = k.cx - bw / 2;
            const bh = k.wide ? K_H + 14 : K_H;
            const by = k.wide ? K_Y - 6 : K_Y;
            const ktip = k.wide
              ? `kernel 하나가 x, w, b를 읽어 곱하고 더하고 sigmoid를 적용합니다. 중간 결과 t1과 t2는 kernel 안에서 GPU의 빠른 저장소(register)에 머물고 메모리에는 쓰지 않습니다.`
              : `${k.op}를 계산하는 kernel입니다. kernel은 GPU에서 도는 함수 하나이고, 입력을 메모리에서 읽고 결과를 메모리에 씁니다.`;
            return (
              <g key={k.name}>
                <g {...tipProps(ktip)}>
                  <rect x={bx} y={by} width={bw} height={bh} rx={8} fill={tint('var(--vc)', 16)} stroke="var(--vc)" strokeWidth={2} pointerEvents="all" />
                  <text x={k.cx} y={by + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{k.name}</text>
                  <TipMark x={k.cx} y={by + 18} text={k.name} bold />
                  {k.wide ? (
                    <text x={k.cx} y={by + 38} textAnchor="middle" className={s.ts}>중간 결과 t1, t2는 GPU 안에 머뭄</text>
                  ) : (
                    <text x={k.cx} y={by + 34} textAnchor="middle" className={s.ts}>{k.op}</text>
                  )}
                </g>
                {k.arrows.map((a, i) => {
                  const x = a.x != null ? a.x : k.cx + a.dx;
                  const up = a.dir === 'up';
                  const y1 = up ? MEM_Y : ARROW_TOP + (k.wide ? 8 : 0);
                  const y2 = up ? ARROW_TOP + (k.wide ? 8 : 0) + 2 : MEM_Y - 2;
                  const color = a.mid ? ORANGE : BLUE;
                  const my = (ARROW_TOP + MEM_Y) / 2 + (k.wide ? 4 : 0);
                  const tip = a.mid
                    ? up
                      ? `${a.t}를 메모리에서 다시 읽습니다. 앞 kernel이 방금 쓴 중간 결과인데, kernel이 따로 도니 메모리를 거쳐야 합니다. 4MB입니다.`
                      : `${a.t}를 메모리에 씁니다. 최종 결과가 아니라 다음 kernel이 곧바로 읽을 중간 결과입니다. 4MB입니다.`
                    : up
                      ? `${TENSOR_TIP[a.t]} 메모리에서 읽습니다.`
                      : `${TENSOR_TIP[a.t]}`;
                  return (
                    <g key={`${k.name}-${i}`} {...tipProps(tip)}>
                      <line x1={x} y1={y1} x2={x} y2={y2} stroke={color} strokeWidth={2.4} markerEnd={`url(#${a.mid ? 'pkt-orange' : 'pkt-blue'})`} />
                      <line x1={x} y1={ARROW_TOP} x2={x} y2={MEM_Y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                      <rect x={x - PILL_W / 2} y={my - PILL_H / 2} width={PILL_W} height={PILL_H} rx={5} fill={SURF} stroke={color} strokeWidth={1.5} pointerEvents="all" />
                      <text x={x} y={my + 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>{a.t}</text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* 메모리 */}
          <g {...tipProps('GPU 메모리입니다. 텐서가 저장되는 곳이고, 계산 장치 바깥에 있어서 읽고 쓰는 데 시간이 듭니다. 이런 계산에서는 이 왕복이 계산보다 시간을 더 쓸 때가 많습니다.')}>
            <rect x={24} y={MEM_Y} width={412} height={MEM_H} rx={6} fill={tint('var(--ifm-color-emphasis-400)', 28)} stroke="var(--ifm-color-emphasis-500)" strokeWidth={1.5} pointerEvents="all" />
            <text x={230} y={MEM_Y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>GPU 메모리</text>
            <TipMark x={230} y={MEM_Y + 18} text="GPU 메모리" bold />
          </g>

          {/* 범례 */}
          <g {...tipProps('원래 입력(x, w, b)과 최종 결과(out)를 메모리에서 읽거나 쓰는 화살표입니다. 어떤 방식으로 계산해도 꼭 필요한 이동입니다.')}>
            <line x1={24} y1={204} x2={46} y2={204} stroke={BLUE} strokeWidth={2.4} />
            <text x={52} y={208} className={s.ts}>입력과 최종 결과</text>
            <TipMark x={52} y={208} text="입력과 최종 결과" size={11.5} anchor="start" />
          </g>
          <g {...tipProps(after ? '묶은 뒤에는 이 화살표가 없습니다. 중간 결과 t1과 t2가 메모리에 가지 않기 때문입니다.' : '중간 결과(t1, t2)를 메모리에 썼다가 다음 kernel이 다시 읽는 화살표입니다. 묶으면 없앨 수 있는 이동입니다.')}>
            <line x1={170} y1={204} x2={192} y2={204} stroke={ORANGE} strokeWidth={2.4} />
            <text x={198} y={208} className={s.ts}>{after ? '중간 결과 (묶은 뒤 없음)' : '중간 결과'}</text>
            <TipMark x={198} y={208} text={after ? '중간 결과 (묶은 뒤 없음)' : '중간 결과'} size={11.5} anchor="start" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
