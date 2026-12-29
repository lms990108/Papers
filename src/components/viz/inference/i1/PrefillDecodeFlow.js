import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, MUTED, C, tint, Txt, Box, ArrowDef} from './inferenceCommon';

// prompt 4 token을 한 번에 읽는 prefill(위)과, 앞 출력이 다음 입력이 되어 token을 하나씩 만드는 decode(아래)를 나란히 보여 주는 정적 그림.
// 예: prompt "The cat sat on", 출력 "the soft mat ." (KV cache 그림의 token과 같다). 모델 7B(bfloat16, 가중치 14GB).
//
// 좌표 (viewBox 460 x 450)
//   prefill: 제목 y=18, token 상자 y=30..56(폭 62, 피치 72, x=12부터), 모델 막대 x=12..290 y=76..116, 첫 출력 상자 x=332..448 y=78..114,
//            KV 칸 y=138..164, 설명 y=182
//   구분선 y=196
//   decode: 제목 y=216, 열 중심 x=75, 225, 375(피치 150), 입력 y=230..256, 모델 상자(폭 128) y=272..312, 출력 y=328..354,
//           앞 출력 -> 다음 입력 꺾은선은 열 중심 +75에서 세로로 오른다(모델 상자 사이 틈 22px),
//           KV 칸 줄 y=374..388(칸 12 x 14, 피치 15), 설명 y=408, 맨 아래 한 줄 y=436

const W = 460;
const H = 450;

const PROMPT = ['The', 'cat', 'sat', 'on'];
const OUT = ['soft', 'mat', '.'];
const IN = ['the', 'soft', 'mat'];

const TOK_W = 62;
const TOK_H = 26;
const TOK_X = (i) => 12 + i * 72;
const COLS = [75, 225, 375];

const arrowLine = (id, x1, y1, x2, y2) => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={MUTED} strokeWidth={1.5} markerEnd={`url(#${id})`} />
);

export default function PrefillDecodeFlow() {
  const {tipProps, tipLayer} = useSvgTip();
  const A = 'pdfArrow';

  return (
    <Viz
      title="prompt를 읽는 prefill과 답을 쓰는 decode"
      caption="위: prompt 4 token을 모델 한 번에 함께 읽고, token마다 key와 value를 남깁니다. 아래: token을 하나 만들 때마다 모델을 한 번씩 돌리고, 나온 token이 다음 입력이 됩니다. 두 구간 모두 모델을 한 번 돌릴 때 가중치를 한 번 읽지만, 그 사이에 처리하는 token은 4개와 1개입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 prefill로, prompt의 네 token The cat sat on이 모델 한 번에 함께 처리되어 token마다 key와 value 한 칸씩 네 칸이 남고 첫 출력 the가 나오는 모습이다. 아래쪽은 decode로, the를 넣으면 soft, soft를 넣으면 mat, mat를 넣으면 마침표가 나오는 식으로 모델을 한 번 돌릴 때마다 token이 하나씩 나오고 key와 value 칸이 5, 6, 7칸으로 하나씩 늘어나는 모습이다."
        >
          <defs>
            <ArrowDef id={A} />
          </defs>

          {/* ---------- prefill ---------- */}
          <Txt
            x={12}
            y={18}
            anchor="start"
            bold
            fill={C.prefill}
            t="prefill: prompt 4 token을 한꺼번에"
            tip={tipProps('prompt를 읽는 구간입니다. token 4개가 이미 모두 주어져 있어서 순서를 기다리지 않고 한 번에 처리합니다.')}
          />
          {PROMPT.map((t, i) => (
            <Box
              key={`p-${t}`}
              x={TOK_X(i)}
              y={30}
              w={TOK_W}
              h={TOK_H}
              fill={tint(C.prefill, 18)}
              stroke={C.prefill}
              label={t}
              tip={tipProps(`사용자가 보낸 prompt의 ${i + 1}번째 token입니다. 4개가 처음부터 다 있어서 차례를 기다릴 필요가 없습니다.`)}
            />
          ))}
          {PROMPT.map((t, i) => (
            <g key={`pa-${t}`}>{arrowLine(A, TOK_X(i) + TOK_W / 2, 57, TOK_X(i) + TOK_W / 2, 75)}</g>
          ))}
          <Box
            x={12}
            y={76}
            w={278}
            h={40}
            fill={tint(C.prefill, 10)}
            stroke={C.prefill}
            sw={2}
            label="모델 1회"
            sub="가중치를 1번 읽고 token 4개에 같이 곱함"
            bold
            tip={tipProps('모델을 한 번 돌리는 일입니다. 가중치(7B 모델이면 14GB)를 메모리에서 한 번 읽는 동안 token 4개가 함께 곱해집니다. 읽는 값은 같은데 곱할 token이 많아서 계산이 빽빽합니다.')}
          />
          {arrowLine(A, 291, 96, 331, 96)}
          <Box
            x={332}
            y={78}
            w={116}
            h={36}
            fill={tint(C.decode, 18)}
            stroke={C.decode}
            label="the"
            sub="첫 token 출력"
            tip={tipProps('prompt 맨 끝 token에서 나온 첫 출력입니다. 이 token이 나오면 TTFT(요청부터 첫 token까지의 시간)가 끝납니다.')}
          />
          {PROMPT.map((t, i) => (
            <g key={`ka-${t}`}>{arrowLine(A, TOK_X(i) + TOK_W / 2, 117, TOK_X(i) + TOK_W / 2, 137)}</g>
          ))}
          {PROMPT.map((t, i) => (
            <Box
              key={`k-${t}`}
              x={TOK_X(i)}
              y={138}
              w={TOK_W}
              h={26}
              fill={tint(C.kv, 22)}
              stroke={C.kv}
              label="key·value"
              small
              tip={tipProps(`${t}의 key와 value입니다. 뒤에 어떤 token이 붙어도 바뀌지 않아서 GPU 메모리에 남겨 둡니다.`)}
            />
          ))}
          <Txt
            x={12}
            y={182}
            anchor="start"
            small
            t="token마다 한 칸씩, KV cache 4칸이 남습니다"
            tip={tipProps('KV cache는 key와 value를 모아 둔 저장 공간입니다. 지금은 prompt 4 token의 몫인 4칸입니다. decode가 이것을 읽어 씁니다.')}
          />

          <line x1={12} y1={196} x2={W - 12} y2={196} stroke={LINE} strokeDasharray="4 4" />

          {/* ---------- decode ---------- */}
          <Txt
            x={12}
            y={216}
            anchor="start"
            bold
            fill={C.decode}
            t="decode: token을 하나씩 (앞 출력이 다음 입력)"
            tip={tipProps('답을 쓰는 구간입니다. 다음 token은 앞 token을 고른 뒤에야 정해지므로 하나씩 순서대로 만듭니다.')}
          />
          {COLS.map((cx, j) => (
            <g key={`d-${j}`}>
              <Box
                x={cx - 28}
                y={230}
                w={56}
                h={26}
                fill={tint(C.decode, 18)}
                stroke={C.decode}
                label={IN[j]}
                tip={tipProps(j === 0 ? 'prefill이 끝에 내놓은 첫 token입니다. 이 token을 넣어야 다음 token이 나옵니다.' : `앞 step에서 나온 ${IN[j]}입니다. 이것을 입력으로 넣어야 다음 token이 나옵니다.`)}
              />
              {arrowLine(A, cx, 257, cx, 271)}
              <Box
                x={cx - 64}
                y={272}
                w={128}
                h={40}
                fill={tint(C.decode, 10)}
                stroke={C.decode}
                sw={2}
                label="모델 1회"
                sub="가중치 1번 → token 1개"
                bold
                tip={tipProps('모델을 한 번 돌리는 일입니다. 가중치 14GB를 처음부터 다시 읽는데 곱할 token은 1개뿐입니다. 그래서 계산보다 읽는 시간이 시간을 정합니다. 대역폭이 초당 2TB인 GPU에서 읽기만 7ms입니다.')}
              />
              {arrowLine(A, cx, 313, cx, 327)}
              <Box
                x={cx - 28}
                y={328}
                w={56}
                h={26}
                fill={tint(C.decode, 18)}
                stroke={C.decode}
                label={OUT[j]}
                tip={tipProps(`이번 step에서 나온 ${j + 1}번째 출력 token입니다.${j < 2 ? ' 곧바로 다음 step의 입력이 됩니다.' : ''}`)}
              />
              {j < 2 ? (
                <path
                  d={`M${cx + 29} 341 H${cx + 75} V243 H${cx + 121}`}
                  fill="none"
                  stroke={MUTED}
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                  markerEnd={`url(#${A})`}
                />
              ) : null}
              {/* KV 칸: 앞 칸은 보라, 이번에 새로 만든 칸은 주황 */}
              <g
                {...tipProps(
                  `KV cache가 ${5 + j}칸이 됐습니다. 앞 ${4 + j}칸은 이미 있던 것을 읽기만 하고, 새 token의 key와 value 1칸(주황)만 새로 만들어 덧붙입니다.`
                )}
              >
                {Array.from({length: 5 + j}).map((_, k) => {
                  const n = 5 + j;
                  const x = cx - (n * 15 - 3) / 2 + k * 15;
                  const fresh = k === n - 1;
                  return (
                    <rect
                      key={`kv-${j}-${k}`}
                      x={x}
                      y={374}
                      width={12}
                      height={14}
                      rx={3}
                      fill={tint(fresh ? C.decode : C.kv, 30)}
                      stroke={fresh ? C.decode : C.kv}
                      strokeWidth={1.5}
                      pointerEvents="all"
                    />
                  );
                })}
              </g>
              <Txt
                x={cx}
                y={408}
                small
                t={`KV cache ${5 + j}칸 (새 1칸)`}
                tip={tipProps(`한 step마다 칸이 하나씩 늘어납니다. ${5 + j}칸 중 새로 만든 것은 마지막 1칸뿐입니다.`)}
              />
            </g>
          ))}

          <Txt x={W / 2} y={436} small t="모델 한 번당 읽는 가중치는 같고, 처리하는 token은 4개(prefill)와 1개(decode)" />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
