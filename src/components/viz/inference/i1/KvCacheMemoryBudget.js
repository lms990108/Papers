import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {BASE, LINE, MUTED, C, tint, Txt} from './inferenceCommon';

// 80GB GPU 메모리가 가중치, activation·여유분, KV cache, 쓰지 않는 몫으로 나뉘는 모습(위)과,
// KV cache 52GB에 context 길이별 요청이 몇 개 들어가는지(아래)를 같은 눈금으로 그린 정적 그림.
// 값(본문과 같다): 80GB x 0.9 = 72GB를 쓰기로 하고, 가중치 16GB, activation과 여유분 4GB를 빼면 52GB. 나머지 8GB는 쓰지 않는다.
//   token당 128KiB(131,072바이트) -> 요청 하나: 8,000 token 약 1.05GB(49개), 32,000 token 약 4.19GB(12개), 128,000 token 약 16.8GB(3개)
//
// 좌표 (viewBox 460 x 308): 눈금 5.45px/GB, 막대 x=12..448 (80GB)
//   제목 y=18, 막대 y=40..70, 아래 이름표 y=92(활성·여유분은 시작 x=100, 쓰지 않는 몫은 끝 x=448)
//   KV 구간 x=121..404.4. 아래 블록: 제목 y=128, 설명 y=144, 줄 y=156 + 40 i (높이 30), 줄 이름 x=12..116, 개수 x=410부터
//   맨 아래 설명 y=292

const W = 460;
const H = 308;
const X0 = 12;
const PX = 436 / 80;
const KB = 1024;
const gbText = (g) => (g >= 10 ? g.toFixed(1) : g.toFixed(2));
const TOKEN_BYTES = 128 * KB;

const SEGS = [
  {key: 'w', gb: 16, label: '가중치 16GB', fill: tint(BASE, 20), stroke: MUTED, dash: undefined},
  {key: 'a', gb: 4, label: '', fill: tint(BASE, 8), stroke: MUTED, dash: '3 2'},
  {key: 'kv', gb: 52, label: 'KV cache 52GB', fill: tint(C.kv, 28), stroke: C.kv, dash: undefined},
  {key: 'u', gb: 8, label: '', fill: 'none', stroke: MUTED, dash: '4 3'},
];
const segX = (i) => X0 + SEGS.slice(0, i).reduce((a, x) => a + x.gb * PX, 0);
const KV_X = segX(2);
const KV_W = 52 * PX;

const CTX = [8000, 32000, 128000].map((n) => {
  const gb = (n * TOKEN_BYTES) / 1e9;
  return {n, gb, count: Math.floor(52 / gb)};
});

const SEG_TIP = {
  w: '모델 하나에 한 벌이라 요청이 늘어도 크기가 그대로입니다. 파라미터 약 80억 개를 2바이트로 어림하면 16GB입니다.',
  a: '계산하는 동안 잠깐 쓰는 중간 결과(activation)와 엔진이 따로 잡아 두는 몫을 합친 4GB입니다(가정).',
  kv: '위 셋을 쓰고 남은 전부입니다. 80 × 0.9 − 16 − 4 = 52GB입니다. 요청마다, token마다 쌓이는 key와 value가 여기에 들어갑니다.',
  u: '엔진에 "GPU 메모리의 90%만 쓰라"고 정하면 나머지 10%인 8GB는 비워 둡니다.',
};

export default function KvCacheMemoryBudget() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="80GB GPU 메모리에서 KV cache 몫과 들어가는 요청 수"
      caption="위: GPU 메모리를 가중치, activation과 여유분, KV cache, 쓰지 않는 몫으로 나눈 모습입니다. 아래: 위 막대의 KV cache 52GB 안에 요청이 몇 개 들어가는지를 context 길이별로 그렸습니다. 한 칸이 요청 하나이고, 칸 폭은 그 요청의 KV cache 크기(token당 128KiB)에 비례합니다. 모든 요청이 최대 길이까지 찼다고 가정한 상한입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="80GB GPU 메모리는 가중치 16GB, activation과 여유분 4GB, KV cache 52GB, 쓰지 않는 몫 8GB로 나뉜다. KV cache 52GB에는 token당 128KiB 모델 기준으로 요청 하나가 8,000 token이면 약 1.05GB라 49개, 32,000 token이면 약 4.19GB라 12개, 128,000 token이면 약 16.8GB라 3개가 들어간다. context가 4배가 되면 요청 수는 4분의 1이 된다."
        >
          <Txt x={X0} y={18} anchor="start" bold t="GPU 메모리 80GB" tip={tipProps('GPU 한 장의 메모리입니다. 가중치는 모델 하나에 한 벌, KV cache는 요청마다 따로 쌓입니다.')} />

          {SEGS.map((sg, i) => (
            <g key={sg.key} {...tipProps(SEG_TIP[sg.key])}>
              <rect x={segX(i)} y={40} width={sg.gb * PX} height={30} fill={sg.fill} stroke={sg.stroke} strokeWidth={1.5} strokeDasharray={sg.dash} pointerEvents="all" />
              {sg.label ? (
                <text x={segX(i) + (sg.gb * PX) / 2} y={59} textAnchor="middle" className={s.t} style={{fontWeight: sg.key === 'kv' ? 700 : 500, pointerEvents: 'none'}}>
                  {sg.label}
                </text>
              ) : null}
            </g>
          ))}

          {/* 좁은 구간 이름표: 막대 아래에 끌어내려 쓴다 */}
          <line x1={segX(1) + 2 * PX} y1={71} x2={segX(1) + 2 * PX} y2={80} stroke={MUTED} strokeWidth={1} />
          <Txt x={segX(1) - 8} y={93} anchor="start" small t="activation·여유분 4GB" tip={tipProps(SEG_TIP.a)} />
          <line x1={segX(3) + 4 * PX} y1={71} x2={segX(3) + 4 * PX} y2={80} stroke={MUTED} strokeWidth={1} />
          <Txt x={X0 + 436} y={93} anchor="end" small t="쓰지 않고 남김 8GB" tip={tipProps(SEG_TIP.u)} />

          {/* ---------- 요청이 들어가는 모습 ---------- */}
          <Txt x={X0} y={128} anchor="start" bold t="KV cache 52GB에 들어가는 요청" tip={tipProps('위 막대의 KV cache 52GB를 요청 하나의 크기로 나눈 몫이 동시에 받을 수 있는 요청 수입니다.')} />
          <text x={X0} y={144} className={s.ts}>
            각 줄의 폭은 위 막대의 KV cache 52GB와 같습니다
          </text>

          {CTX.map((c, i) => {
            const y = 156 + 40 * i;
            const bw = c.gb * PX;
            return (
              <g key={c.n}>
                <Txt
                  x={X0}
                  y={y + 13}
                  anchor="start"
                  small
                  bold
                  t={`${c.n.toLocaleString('en-US')} token`}
                  tip={tipProps(`요청 하나의 context 길이입니다. ${c.n.toLocaleString('en-US')} × 128KiB(token당 KV cache) = 약 ${gbText(c.gb)}GB입니다.`)}
                />
                <Txt x={X0} y={y + 28} anchor="start" small t={`요청 1개 ${gbText(c.gb)}GB`} tip={tipProps(`요청 하나의 KV cache 크기입니다. 한 칸의 폭이 이 값에 비례합니다.`)} />
                <rect x={KV_X} y={y} width={KV_W} height={30} fill="none" stroke={C.kv} strokeWidth={1} strokeDasharray="3 3" />
                <g {...tipProps(`요청 하나가 약 ${gbText(c.gb)}GB이므로 52GB에 ${c.count}개가 들어갑니다. 칸 하나가 요청 하나입니다.`)}>
                  {Array.from({length: c.count}).map((_, k) => (
                    <rect
                      key={k}
                      x={KV_X + k * bw}
                      y={y}
                      width={bw}
                      height={30}
                      fill={tint(C.kv, k % 2 === 0 ? 24 : 46)}
                      stroke={bw > 12 ? C.kv : 'none'}
                      strokeWidth={1}
                      pointerEvents="all"
                    />
                  ))}
                </g>
                <Txt x={KV_X + KV_W + 8} y={y + 20} anchor="start" bold t={`${c.count}개`} tip={tipProps(`52 ÷ ${gbText(c.gb)} = ${(52 / c.gb).toFixed(1)}이므로 정수로 내려 ${c.count}개입니다.`)} />
              </g>
            );
          })}

          <line x1={X0} y1={282 - 6} x2={W - X0} y2={282 - 6} stroke={LINE} strokeDasharray="4 4" />
          <Txt x={W / 2} y={296} small t="context가 4배가 되면 받을 수 있는 요청은 4분의 1이 됩니다 (49개 → 12개 → 3개)" />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
