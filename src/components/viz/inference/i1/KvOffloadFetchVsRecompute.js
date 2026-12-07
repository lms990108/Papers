import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, textWidth} from '../../SvgTip';
import {C, tint, Txt} from './inferenceCommon';

// 30,000 token prefix를 GPU에 다시 준비하는 데 걸리는 시간을 '다시 계산(prefill)'과 '저장해 둔 KV를 가져오기' 셋으로 같은 눈금에 그린 정적 그림.
// 가정(본문과 같다): token당 KV 128KiB, 30,000 token의 KV 약 3.93GB, prefill 초당 10,000 token,
//   유효 대역폭 PCIe 25GB/s, 100Gbps 네트워크 12.5GB/s, NVMe SSD 5GB/s (고정 지연은 뺀 값)
//   다시 계산 3.0초, CPU 메모리 0.16초(약 19배), 원격 서버 0.31초(약 9.5배), 로컬 SSD 0.79초(약 3.8배)
//
// 좌표 (viewBox 460 x 282): 눈금 133.3px/초 (3.0초 -> 400px), 막대 시작 x=12
//   줄 y0 = 14 + 62 r (r=0..3): 이름 줄 baseline y0+14, 막대 y0+22..y0+46, 막대 오른쪽에 시간
//   맨 아래 설명 y=272

const W = 460;
const H = 282;
const X0 = 12;
const PX = 400 / 3;
const BAR_H = 24;

const ROWS = [
  {
    name: '다시 계산 (prefill)',
    detail: '초당 10,000 token',
    sec: 3.0,
    ratio: '기준',
    prefill: true,
    tip: '저장해 둔 KV 없이 30,000 token을 처음부터 prefill로 읽습니다. 30,000 ÷ 10,000 = 3.0초입니다.',
  },
  {
    name: 'CPU 메모리에서 가져오기',
    detail: 'PCIe 25GB/s',
    sec: 3.93 / 25,
    ratio: '약 19배 빠름',
    tip: 'CPU 메모리에 내려 둔 KV 3.93GB를 PCIe로 GPU에 올립니다. 3.93 ÷ 25 = 약 0.16초입니다(고정 지연 제외, 가정한 값).',
  },
  {
    name: '원격 서버에서',
    detail: '100Gbps = 12.5GB/s',
    sec: 3.93 / 12.5,
    ratio: '약 9.5배 빠름',
    tip: '다른 서버에 있는 KV 3.93GB를 100Gbps 네트워크로 가져옵니다. 3.93 ÷ 12.5 = 약 0.31초입니다(가정한 값).',
  },
  {
    name: '로컬 SSD에서',
    detail: '5GB/s',
    sec: 3.93 / 5,
    ratio: '약 3.8배 빠름',
    tip: 'SSD에 내려 둔 KV 3.93GB를 읽어 옵니다. 3.93 ÷ 5 = 약 0.79초입니다(가정한 값). 가정보다 느린 디스크라면 이점이 더 줄어듭니다.',
  },
];

export default function KvOffloadFetchVsRecompute() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="30,000 token prefix를 준비하는 시간: 다시 계산할까, 가져올까"
      caption="같은 눈금으로 그린 시간입니다. 파랑은 처음부터 다시 prefill하는 시간, 보라는 저장해 둔 KV 3.93GB(30,000 token × 128KiB)를 각 경로의 대역폭으로 가져오는 시간입니다. 모든 속도는 계산을 따라가려고 둔 가정이고 고정 지연은 뺀 값이라, 실제 서버에서는 직접 재야 합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="30,000 token prefix를 준비하는 시간을 비교한 막대 그림이다. 다시 계산은 3.0초, CPU 메모리에서 PCIe로 가져오면 0.16초로 약 19배 빠르고, 원격 서버에서 100Gbps 네트워크로 가져오면 0.31초로 약 9.5배 빠르며, 로컬 SSD에서 가져오면 0.79초로 약 3.8배 빠르다."
        >
          {ROWS.map((r, i) => {
            const y0 = 14 + 62 * i;
            const by = y0 + 22;
            const w = r.sec * PX;
            const color = r.prefill ? C.prefill : C.kv;
            return (
              <g key={r.name}>
                <g {...tipProps(r.tip)}>
                  <rect x={X0 - 2} y={y0 + 1} width={W - 2 * (X0 - 2)} height={18} fill="transparent" pointerEvents="all" />
                  <Txt x={X0} y={y0 + 14} anchor="start" bold t={r.name} />
                  <Txt x={X0 + textWidth(r.name, 13, true) + 8} y={y0 + 14} anchor="start" small t={`(${r.detail})`} />
                  <Txt x={W - X0} y={y0 + 14} anchor="end" small fill={r.prefill ? undefined : C.ok} t={r.ratio} />
                </g>
                <g {...tipProps(r.tip)}>
                  <rect x={X0} y={by} width={w} height={BAR_H} fill={tint(color, 40)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
                </g>
                <text x={X0 + w + 6} y={by + 17} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)', pointerEvents: 'none'}}>
                  {`${r.sec.toFixed(r.sec < 1 ? 2 : 1)}초`}
                </text>
              </g>
            );
          })}
          <Txt
            x={W / 2}
            y={272}
            small
            t="가져오는 시간 = KV 3.93GB ÷ 대역폭 (30,000 token 기준)"
            tip={tipProps('token당 KV 128KiB × 30,000 = 약 3.93GB를 경로별 대역폭으로 나눈 시간입니다. 요청 한 번에 드는 고정 지연(디스크 접근, 네트워크 왕복)은 넣지 않았습니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
