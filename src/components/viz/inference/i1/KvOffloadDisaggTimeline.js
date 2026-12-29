import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, C, tint, Txt, ArrowDef} from './inferenceCommon';

// 한 GPU에서 긴 prompt의 prefill이 decode 요청의 token 간격을 벌리는 모습(위)과,
// prefill 서버와 decode 서버를 나누면 decode가 일정한 간격으로 이어지는 모습(아래)을 시간 순서로 그린 정적 그림.
// 숫자는 없고 모양만 보여 주는 개념도다(블록 폭은 상대적인 길이).
//
// 좌표 (viewBox 460 x 280): 시간은 오른쪽으로. 줄 x=80..448
//   위 패널: 제목 y=18, 줄 y=32..58 (decode 칸 폭 22, 피치 28 / prefill 칸 x=166..316), 간격 표시 y=70, 설명 y=88
//   구분선 y=102, 아래 패널: 제목 y=120, prefill 서버 줄 y=134..160(prefill 칸 x=80..230), decode 서버 줄 y=190..216,
//   KV 전송 화살표 x=230에서 252로 꺾여 y=190까지, 범례 y=252

const W = 460;
const H = 272;
const LX = 80;
const PF_W = 150;
const D_W = 22;
const D_PITCH = 28;

export default function KvOffloadDisaggTimeline() {
  const {tipProps, tipLayer} = useSvgTip();
  const B = 'kodArrowKv';
  const dTip = '모델을 한 번 돌려 token 하나를 만드는 decode 한 step입니다. 사용자가 보기에는 token이 나오는 간격입니다.';

  return (
    <Viz
      title="prefill과 decode를 한 GPU에 섞을 때와 서버로 나눌 때"
      caption="시간은 오른쪽으로 흐릅니다. 위: 한 GPU에서 긴 prompt를 prefill하는 동안 같은 GPU의 decode 요청은 token을 내지 못해 token 사이 간격이 벌어집니다. 아래: prefill 서버와 decode 서버를 나누면 decode는 prefill과 무관하게 같은 간격으로 이어지고, 대신 prefill이 끝난 KV를 decode 서버로 보내는 전송이 요청마다 생깁니다. 블록의 길이는 상대적인 모양만 나타냅니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 한 GPU에서 decode 칸 세 개 뒤에 긴 prompt의 prefill 칸이 길게 들어가고 그 뒤에 decode 칸이 이어져서, prefill 동안 decode 요청의 token 간격이 길어지는 모습이다. 아래쪽은 prefill 서버가 긴 prompt를 읽고 KV를 전송 화살표로 decode 서버에 보내며, decode 서버의 decode 칸은 같은 간격으로 계속 이어지는 모습이다."
        >
          <defs>
            <ArrowDef id={B} color={C.kv} />
          </defs>

          {/* ---------- 섞을 때 ---------- */}
          <Txt x={12} y={18} anchor="start" bold t="한 GPU에 섞으면" tip={tipProps('prefill과 decode 요청이 같은 GPU를 번갈아 씁니다. prefill은 계산이 빽빽하고 decode는 메모리 읽기가 시간을 정해서 서로 방해합니다.')} />
          <Txt x={12} y={50} anchor="start" small t="GPU 1대" tip={tipProps('prefill과 decode를 모두 이 GPU 한 대가 처리합니다.')} />
          {[0, 1, 2].map((k) => (
            <rect key={`a-${k}`} x={LX + k * D_PITCH} y={32} width={D_W} height={26} rx={4} fill={tint(C.decode, 30)} stroke={C.decode} strokeWidth={1.5} {...tipProps(dTip)} />
          ))}
          <g {...tipProps('다른 사용자가 보낸 긴 prompt를 읽는 prefill입니다. 이 구간이 끝날 때까지 같은 GPU의 decode 요청은 다음 token을 내지 못합니다.')}>
            <rect x={166} y={32} width={PF_W} height={26} rx={4} fill={tint(C.prefill, 30)} stroke={C.prefill} strokeWidth={1.5} pointerEvents="all" />
            <text x={166 + PF_W / 2} y={49} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)', pointerEvents: 'none'}}>
              긴 prompt의 prefill
            </text>
          </g>
          {[0, 1, 2].map((k) => (
            <rect key={`b-${k}`} x={324 + k * D_PITCH} y={32} width={D_W} height={26} rx={4} fill={tint(C.decode, 30)} stroke={C.decode} strokeWidth={1.5} {...tipProps(dTip)} />
          ))}
          <g {...tipProps('token 사이 간격입니다. 평소에는 칸 하나 만큼인데 prefill이 끼면 그만큼 길어집니다. 평균 TPOT에는 잘 안 보이고 p99 같은 꼬리 값에서 보입니다.')}>
            <line x1={LX + 2 * D_PITCH + D_W + 2} y1={70} x2={322} y2={70} stroke={C.bad} strokeWidth={1.5} />
            <line x1={LX + 2 * D_PITCH + D_W + 2} y1={65} x2={LX + 2 * D_PITCH + D_W + 2} y2={75} stroke={C.bad} strokeWidth={1.5} />
            <line x1={322} y1={65} x2={322} y2={75} stroke={C.bad} strokeWidth={1.5} />
            <rect x={LX + 2 * D_PITCH + D_W} y={62} width={322 - (LX + 2 * D_PITCH + D_W)} height={16} fill="transparent" pointerEvents="all" />
          </g>
          <Txt x={240} y={92} small fill={C.bad} t="이 동안 decode 요청의 token이 멈춤" tip={tipProps('prefill이 길수록 token 간격이 크게 벌어집니다. 응답 도중 token이 한동안 멈췄다 나오는 증상이 이것입니다.')} />

          <line x1={12} y1={104} x2={W - 12} y2={104} stroke={LINE} strokeDasharray="4 4" />

          {/* ---------- 나눌 때 ---------- */}
          <Txt x={12} y={122} anchor="start" bold t="서버를 나누면" tip={tipProps('prefill 전용 서버가 prompt를 읽어 KV를 만들고, 그 KV를 decode 전용 서버로 보냅니다. 두 서버는 GPU 수와 병렬화 방식을 따로 정할 수 있습니다.')} />
          <Txt x={12} y={152} anchor="start" small t="prefill 서버" tip={tipProps('계산 속도가 시간을 정하는 prefill만 하는 서버입니다.')} />
          <g {...tipProps('긴 prompt를 읽는 prefill입니다. decode 요청이 없는 서버라 다른 요청을 막지 않습니다.')}>
            <rect x={LX} y={136} width={PF_W} height={26} rx={4} fill={tint(C.prefill, 30)} stroke={C.prefill} strokeWidth={1.5} pointerEvents="all" />
            <text x={LX + PF_W / 2} y={153} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)', pointerEvents: 'none'}}>
              긴 prompt의 prefill
            </text>
          </g>

          <path d={`M${LX + PF_W + 1} 149 H${LX + PF_W + 24} V191`} fill="none" stroke={C.kv} strokeWidth={2} strokeLinejoin="round" markerEnd={`url(#${B})`} />
          <rect x={LX + PF_W + 18} y={149} width={12} height={42} fill="transparent" pointerEvents="all" {...tipProps('prefill이 끝난 KV를 decode 서버로 보냅니다. 요청마다 붙는 비용이라 요청이 많으면 네트워크가 병목이 될 수 있습니다.')} />
          <Txt x={LX + PF_W + 34} y={176} anchor="start" small fill={C.kv} bold t="KV 전송" tip={tipProps('8,000 token 요청이면 KV가 약 1.05GB입니다. 초당 12.5GB 네트워크라면 약 84ms가 듭니다(가정).')} />

          <Txt x={12} y={208} anchor="start" small t="decode 서버" tip={tipProps('메모리 읽기가 시간을 정하는 decode만 하는 서버입니다.')} />
          {Array.from({length: 13}).map((_, k) => (
            <rect key={`c-${k}`} x={LX + k * D_PITCH} y={192} width={D_W} height={26} rx={4} fill={tint(C.decode, 30)} stroke={C.decode} strokeWidth={1.5} {...tipProps('decode 한 step입니다. 이 서버에는 prefill이 끼지 않아서 token 간격이 일정하게 이어집니다.')} />
          ))}
          <Txt x={W - 12} y={240} anchor="end" small fill={C.ok} t="token 간격이 일정하게 이어짐" tip={tipProps('prefill이 다른 서버에서 돌기 때문에 decode 요청의 token 간격이 흔들리지 않습니다. 대신 전송 비용이 붙고, 동시 요청이 적으면 합친 구성이 나을 수 있습니다.')} />

          {/* 범례 */}
          <rect x={12} y={250} width={12} height={12} rx={3} fill={tint(C.prefill, 30)} stroke={C.prefill} strokeWidth={1.5} />
          <Txt x={30} y={260} anchor="start" small t="prefill" tip={tipProps('prompt를 한꺼번에 읽는 구간입니다.')} />
          <rect x={100} y={250} width={12} height={12} rx={3} fill={tint(C.decode, 30)} stroke={C.decode} strokeWidth={1.5} />
          <Txt x={118} y={260} anchor="start" small t="decode 한 step (token 하나)" tip={tipProps(dTip)} />
          <line x1={282} y1={256} x2={304} y2={256} stroke={C.kv} strokeWidth={2} />
          <Txt x={310} y={260} anchor="start" small t="KV 전송" tip={tipProps('prefill 서버가 만든 KV를 decode 서버로 옮기는 일입니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
