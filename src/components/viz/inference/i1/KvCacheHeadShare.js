import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {BASE, MUTED, C, tint, Txt, Box} from './inferenceCommon';

// query 헤드 8개가 key·value(KV 헤드)를 어떻게 나눠 쓰는지 MHA, GQA, MQA 세 줄로 보여 주는 정적 그림.
// 모델: 층 32, query 헤드 32, 헤드 크기 128, bfloat16 (그림은 query를 8개로 줄여 그린다).
//   MHA KV 헤드 32 -> token당 512KiB, 요청 하나(8,000 token) 약 4.2GB, 동시 32개 약 134GB
//   GQA KV 헤드  8 -> 128KiB, 약 1.05GB, 약 34GB
//   MQA KV 헤드  1 ->  16KiB, 약 0.13GB, 약 4.2GB
//
// 좌표 (viewBox 460 x 354)
//   머리말 y=16, 줄 시작 y0 = 32 + 100 r (r=0..2)
//   왼쪽 이름표 x=12..104, query 상자 x = 110 + 42 i (폭 36, 높이 24) y0..y0+24,
//   KV 상자 y0+40..y0+66 (MHA는 query마다, GQA는 4개씩 폭 162, MQA는 8개 전체 폭 330), 연결선 y0+24..y0+40
//   요청 크기 줄 y0+84, 범례 y=332

const W = 460;
const H = 354;
const QX = (i) => 110 + 42 * i;
const QW = 36;

const MODES = [
  {
    key: 'MHA',
    name: 'MHA',
    heads: 32,
    token: '512KiB',
    size: '요청 하나(8,000 token) 약 4.2GB, 동시 32개 약 134GB',
    groups: 8,
    full: 'multi-head attention입니다. query 헤드마다 key와 value를 따로 둡니다. 32개 헤드가 각자 저장하므로 token당 512KiB로 가장 큽니다.',
  },
  {
    key: 'GQA',
    name: 'GQA',
    heads: 8,
    token: '128KiB',
    size: '요청 하나 약 1.05GB, 동시 32개 약 34GB',
    groups: 2,
    full: 'grouped-query attention입니다. query 헤드 여러 개가 key와 value 한 벌을 나눠 씁니다. 32개 query를 8벌이 받으니 4개씩 묶인 셈이고 MHA의 4분의 1입니다.',
  },
  {
    key: 'MQA',
    name: 'MQA',
    heads: 1,
    token: '16KiB',
    size: '요청 하나 약 0.13GB, 동시 32개 약 4.2GB',
    groups: 1,
    full: 'multi-query attention입니다. 모든 query 헤드가 key와 value 한 벌을 같이 씁니다. MHA의 32분의 1로 가장 작지만 품질이 떨어질 수 있습니다.',
  },
];

export default function KvCacheHeadShare() {
  const {tipProps, tipLayer} = useSvgTip();
  const per = (m) => 8 / m.groups; // KV 상자 하나를 쓰는 query 수

  return (
    <Viz
      title="query 헤드와 KV 헤드: MHA, GQA, MQA"
      caption="위쪽 회색 상자가 query 헤드, 아래 보라 상자가 저장하는 key와 value 한 벌(KV 헤드)입니다. query는 그대로 두고 key와 value를 나눠 쓰면 저장량이 줄어듭니다. 실제 모델의 query 헤드는 32개이고 그림은 8개로 줄여 그렸습니다. 요청 크기는 층 32, 헤드 크기 128, bfloat16 기준입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="query 헤드 8개가 key와 value를 나눠 쓰는 방식 세 가지를 보여 주는 그림이다. MHA는 query마다 key와 value를 따로 두어 KV 헤드가 32개이고 token당 512KiB, GQA는 query 4개가 key와 value 한 벌을 같이 써서 KV 헤드가 8개이고 token당 128KiB, MQA는 모든 query가 한 벌을 같이 써서 KV 헤드가 1개이고 token당 16KiB이다. 8,000 token 요청 하나는 각각 약 4.2GB, 1.05GB, 0.13GB이다."
        >
          <Txt
            x={110}
            y={16}
            anchor="start"
            small
            t="query 헤드 8개 (실제 모델은 32개)"
            tip={tipProps('query는 token이 "무엇을 찾는가"를 묻는 벡터이고 헤드마다 하나씩 있습니다. 이 모델은 query 헤드가 32개입니다. 그림은 8개로 줄였습니다.')}
          />
          {MODES.map((m, r) => {
            const y0 = 32 + 100 * r;
            const n = per(m);
            return (
              <g key={m.key}>
                <Txt x={12} y={y0 + 16} anchor="start" bold t={m.name} tip={tipProps(m.full)} />
                <Txt
                  x={12}
                  y={y0 + 36}
                  anchor="start"
                  small
                  t={`KV 헤드 ${m.heads}개`}
                  tip={tipProps(`저장하는 key와 value 한 벌의 수입니다. 이 모델의 query 헤드는 32개이고 KV 헤드는 ${m.heads}개입니다.`)}
                />
                <Txt
                  x={12}
                  y={y0 + 54}
                  anchor="start"
                  small
                  fill={m.key === 'MHA' ? C.bad : m.key === 'MQA' ? C.ok : undefined}
                  t={`token당 ${m.token}`}
                  tip={tipProps(`token 하나가 KV cache에 남기는 크기입니다. 2 × 층 32 × KV 헤드 ${m.heads} × 헤드 크기 128 × 2바이트 = ${m.token}입니다.`)}
                />

                {Array.from({length: 8}).map((_, i) => (
                  <g key={`q-${m.key}-${i}`}>
                    <Box
                      x={QX(i)}
                      y={y0}
                      w={QW}
                      h={24}
                      r={5}
                      fill={tint(BASE, 8)}
                      stroke={MUTED}
                      sw={1}
                      label={`q${i + 1}`}
                      small
                      tip={tipProps(`${i + 1}번째 query 헤드입니다. 이 헤드는 ${Math.floor(i / n) + 1}번째 KV 헤드의 key와 value를 읽습니다.`)}
                    />
                    <line x1={QX(i) + QW / 2} y1={y0 + 25} x2={QX(i) + QW / 2} y2={y0 + 39} stroke={MUTED} strokeWidth={1.2} />
                  </g>
                ))}

                {Array.from({length: m.groups}).map((_, g) => {
                  const x = QX(g * n);
                  const w = QW + (n - 1) * 42;
                  return (
                    <Box
                      key={`kv-${m.key}-${g}`}
                      x={x}
                      y={y0 + 40}
                      w={w}
                      h={26}
                      r={5}
                      fill={tint(C.kv, 22)}
                      stroke={C.kv}
                      sw={1.5}
                      small
                      label={n === 1 ? `KV${g + 1}` : `KV${g + 1}: query ${n}개가 같이 씀`}
                      tip={tipProps(
                        n === 1
                          ? `query ${g + 1}이 혼자 쓰는 key와 value 한 벌입니다. token마다 이 벌이 층마다 저장됩니다.`
                          : `key와 value 한 벌입니다. query ${n}개(${g * n + 1}번부터 ${g * n + n}번)가 이것을 같이 읽습니다. 저장은 한 벌만 합니다.`
                      )}
                    />
                  );
                })}

                <Txt
                  x={110}
                  y={y0 + 84}
                  anchor="start"
                  small
                  t={m.size}
                  tip={tipProps(`token당 ${m.token}에 token 수를 곱한 값입니다. 요청마다 따로 쌓이므로 동시 요청 수만큼 늘어납니다.`)}
                />
              </g>
            );
          })}

          <rect x={110} y={332} width={12} height={12} rx={3} fill={tint(BASE, 8)} stroke={MUTED} strokeWidth={1} />
          <Txt x={128} y={342} anchor="start" small t="query (저장하지 않음)" tip={tipProps('query는 token이 지금 한 번 묻는 데 쓰고 버립니다. KV cache에는 없습니다.')} />
          <rect x={268} y={332} width={12} height={12} rx={3} fill={tint(C.kv, 22)} stroke={C.kv} strokeWidth={1.5} />
          <Txt x={286} y={342} anchor="start" small t="KV (저장함)" tip={tipProps('GPU 메모리에 token마다, 층마다 남기는 key와 value입니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
