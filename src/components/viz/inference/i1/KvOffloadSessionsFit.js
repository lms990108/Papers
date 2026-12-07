import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, MUTED, C, tint, Txt, Box, ArrowDef} from './inferenceCommon';

// 세션 100개의 KV cache가 GPU 한 장의 KV 몫에 몇 개나 들어가는지(위)와, 밀려난 세션이 돌아왔을 때 겪는 일(아래)을 보여 주는 정적 그림.
// 값(본문과 같다): token당 128KiB, 세션 하나 30,000 token -> 약 3.93GB, 100세션 약 393GB.
//   GPU 80GB에서 가중치와 여유를 빼고 KV 몫 56GB -> 약 14세션(56 / 3.93 = 14.2). 나머지 86세션은 밀려남.
//   다시 prefill: 초당 10,000 token 가정이면 30,000 token에 약 3.0초.
//
// 좌표 (viewBox 460 x 284)
//   제목 y=18, 칸 20열 x 5행: x = 12 + 21.8 col(폭 18), y = 28 + 21 row(높이 17), 5행 끝 y=129
//   범례 y=152(칸 12 x 12, 글자 baseline y=162), 계산 줄 y=184
//   아래 흐름: 제목 y=212, 상자 4개 폭 100 간격 12 (x=12, 124, 236, 348) y=226..276, 화살표는 간격 12 안

const W = 460;
const H = 284;
const COLS = 20;
const ROWS = 5;
const FIT = 14;
const GX = (c) => 12 + 21.8 * c;
const GY = (r) => 28 + 21 * r;

export default function KvOffloadSessionsFit() {
  const {tipProps, tipLayer} = useSvgTip();
  const A = 'kofArrow';
  const steps = [
    {label: '쉬는 중', sub: '도구 대기 중', fill: 'none', stroke: MUTED, tip: '에이전트는 도구를 부르는 동안, 사용자가 답을 읽는 동안 몇 초에서 몇 분을 쉬었다가 같은 prefix로 돌아옵니다. 쉬는 동안 이 세션의 KV는 아무도 쓰지 않습니다.'},
    {label: '밀려남', sub: 'KV가 지워짐', fill: tint(C.bad, 14), stroke: C.bad, tip: '다른 세션의 요청이 GPU 메모리를 차지하면 엔진은 아무도 쓰지 않는 오래된 캐시부터 지웁니다. 이 세션의 KV 3.93GB가 사라집니다.'},
    {label: '돌아옴', sub: '같은 prefix로', fill: 'none', stroke: MUTED, tip: '같은 시스템 prompt와 대화 기록으로 이어서 요청이 옵니다. KV가 남아 있었다면 prefill을 건너뛸 수 있었던 요청입니다.'},
    {label: '다시 prefill', sub: '약 3.0초', fill: tint(C.prefill, 16), stroke: C.prefill, tip: '지운 캐시는 처음부터 다시 만들어야 합니다. 30,000 token을 초당 10,000 token으로 읽으면 약 3.0초입니다(가정). 이 시간이 그대로 TTFT에 더해집니다.'},
  ];

  return (
    <Viz
      title="세션 100개의 KV cache는 GPU 한 장에 다 안 담깁니다"
      caption="위: 한 칸이 세션 하나입니다. 세션 하나의 KV cache는 30,000 token × 128KiB로 약 3.93GB이고, GPU의 KV 몫 56GB에는 14세션이 들어갑니다. 나머지 86세션은 밀려난 칸입니다. 아래: 밀려난 세션이 돌아오면 지운 캐시를 처음부터 다시 prefill해야 하고 그 시간이 첫 token을 늦춥니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세션 100개를 칸 100개로 그린 그림이다. GPU의 KV 몫 56GB에는 세션 약 14개가 들어가 보라색으로 칠해지고 나머지 86개는 빨간 점선으로 밀려난 세션을 나타낸다. 아래는 밀려난 세션이 쉬는 중, 밀려남, 돌아옴, 다시 prefill 약 3.0초 순서로 이어지는 흐름이다."
        >
          <defs>
            <ArrowDef id={A} />
          </defs>
          <Txt x={12} y={18} anchor="start" bold t="세션 100개 (한 칸 = 세션 하나)" tip={tipProps('사용자 100명이 각자 30,000 token까지 쌓인 세션을 하나씩 갖고 있다고 가정합니다.')} />

          {Array.from({length: COLS * ROWS}).map((_, i) => {
            const c = i % COLS;
            const r = Math.floor(i / COLS);
            const inGpu = i < FIT;
            return (
              <g
                key={i}
                {...tipProps(
                  inGpu
                    ? `${i + 1}번째 세션입니다. KV 3.93GB가 GPU의 KV 몫 56GB 안에 있어서 돌아와도 prefill을 건너뜁니다.`
                    : `${i + 1}번째 세션입니다. GPU의 KV 몫에 자리가 없어 KV가 지워졌거나 지워질 세션입니다. 돌아오면 30,000 token을 처음부터 다시 읽습니다.`
                )}
              >
                <rect
                  x={GX(c)}
                  y={GY(r)}
                  width={18}
                  height={17}
                  rx={3}
                  fill={inGpu ? tint(C.kv, 40) : 'none'}
                  stroke={inGpu ? C.kv : C.bad}
                  strokeWidth={inGpu ? 1.5 : 1}
                  strokeDasharray={inGpu ? undefined : '3 2'}
                  pointerEvents="all"
                />
              </g>
            );
          })}

          <rect x={12} y={152} width={12} height={12} rx={3} fill={tint(C.kv, 40)} stroke={C.kv} strokeWidth={1.5} />
          <Txt x={30} y={162} anchor="start" small t="GPU에 남는 세션 (약 14개)" tip={tipProps('GPU의 KV 몫 56GB를 세션 하나 3.93GB로 나누면 14.2이므로 14세션입니다.')} />
          <rect x={218} y={152} width={12} height={12} rx={3} fill="none" stroke={C.bad} strokeWidth={1} strokeDasharray="3 2" />
          <Txt x={236} y={162} anchor="start" small t="밀려나는 세션 (86개)" tip={tipProps('100 − 14 = 86세션입니다. 세션 하나의 KV가 3.93GB라 이만큼은 GPU에 둘 수 없습니다.')} />
          <Txt
            x={12}
            y={186}
            anchor="start"
            small
            t="세션 하나 3.93GB × 100 = 약 393GB, GPU의 KV 몫은 56GB"
            tip={tipProps('30,000 token × 128KiB ≈ 3.93GB입니다. 100세션이면 약 393GB이고, GPU 한 장(80GB)에서 가중치와 여유를 뺀 KV 몫 56GB의 7배입니다.')}
          />

          <line x1={12} y1={198} x2={W - 12} y2={198} stroke={LINE} strokeDasharray="4 4" />
          <Txt x={12} y={216} anchor="start" bold t="밀려난 세션이 돌아오면" tip={tipProps('86세션은 돌아올 때마다 이 순서를 지납니다.')} />

          {steps.map((st, i) => (
            <g key={st.label}>
              <Box x={12 + 112 * i} y={226} w={100} h={50} fill={st.fill} stroke={st.stroke} sw={2} label={st.label} sub={st.sub} bold tip={tipProps(st.tip)} />
              {i < steps.length - 1 ? <line x1={113 + 112 * i} y1={251} x2={123 + 112 * i} y2={251} stroke={MUTED} strokeWidth={1.5} markerEnd={`url(#${A})`} /> : null}
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
