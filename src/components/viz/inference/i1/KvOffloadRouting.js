import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, C, tint, Txt} from './inferenceCommon';

// 서버 4대에서 한 사용자의 대화가 5턴째에 이를 때, 라운드로빈과 세션 고정의 prefix cache hit를 비교하는 정적 그림.
// 값(본문과 같다): 시스템 prompt 5,000 token, 매 턴 2,000 token씩 늘어남 -> 턴 n의 prompt는 5,000 + 2,000(n-1) token.
//   라운드로빈: 1~4턴이 서버 1~4로 갔으므로 서버 k에는 k턴째 prompt(5,000, 7,000, 9,000, 11,000)가 남음.
//               5턴째(13,000 token)는 서버 1로 돌아와 hit 5,000, 새로 계산 8,000.
//   세션 고정: 한 서버에 11,000 token이 쌓여 hit 11,000, 새로 계산 2,000.
//
// 좌표 (viewBox 460 x 276): 눈금 0.02px/token (13,000 token = 260px), 막대 시작 x=100
//   위 패널: 제목 y=16, 서버 줄 y=28 + 24 i (높이 18), 요청 막대 y=132..156
//   구분선 y=172, 아래 패널: 제목 y=192, 서버 줄 y=204, 요청 막대 y=236..260

const W = 460;
const H = 276;
const BX = 100;
const PX = 0.02;
const TURN = [5000, 7000, 9000, 11000];
const fmt = (n) => n.toLocaleString('en-US');

function CacheBar({y, tokens, tipProps, label}) {
  // 시스템 prompt 5,000 + 턴마다 2,000 구간으로 나눠 이음새를 보여 준다.
  const cuts = [0, 5000, 7000, 9000, 11000].filter((c) => c < tokens).concat([tokens]);
  return (
    <g {...tipProps(label)}>
      {cuts.slice(0, -1).map((c, k) => (
        <rect key={k} x={BX + c * PX} y={y} width={(cuts[k + 1] - c) * PX} height={18} fill={tint(C.kv, k === 0 ? 40 : 22 + (k % 2) * 14)} stroke={C.kv} strokeWidth={1.2} pointerEvents="all" />
      ))}
    </g>
  );
}

function RequestBar({y, hit, fresh, tipProps, outsideFresh}) {
  return (
    <g>
      <g {...tipProps(`prompt 앞부분 ${fmt(hit)} token은 이 서버에 KV cache가 있어서 읽기만 합니다(hit).`)}>
        <rect x={BX} y={y} width={hit * PX} height={24} fill={tint(C.ok, 32)} stroke={C.ok} strokeWidth={1.5} pointerEvents="all" />
        <text x={BX + (hit * PX) / 2} y={y + 16.5} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)', pointerEvents: 'none'}}>
          {`hit ${fmt(hit)}`}
        </text>
      </g>
      <g {...tipProps(`나머지 ${fmt(fresh)} token은 이 서버에 KV cache가 없어서 prefill로 새로 계산해야 합니다.`)}>
        <rect x={BX + hit * PX} y={y} width={fresh * PX} height={24} fill={tint(C.bad, 26)} stroke={C.bad} strokeWidth={1.5} pointerEvents="all" />
        {outsideFresh ? (
          <text x={BX + (hit + fresh) * PX + 6} y={y + 16.5} className={s.ts} style={{fontWeight: 700, fill: C.bad, pointerEvents: 'none'}}>
            {`새로 계산 ${fmt(fresh)}`}
          </text>
        ) : (
          <text x={BX + (hit + fresh / 2) * PX} y={y + 16.5} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)', pointerEvents: 'none'}}>
            {`새로 계산 ${fmt(fresh)}`}
          </text>
        )}
      </g>
    </g>
  );
}

export default function KvOffloadRouting() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="서버 4대에서 5턴째 요청은 어디로 가나"
      caption="한 사용자의 대화입니다. 시스템 prompt가 5,000 token이고 턴마다 2,000 token씩 늘어, 5턴째 prompt는 13,000 token입니다. 보라 막대는 각 서버에 남아 있는 prefix cache(prompt 앞부분의 KV)이고, 아래 막대는 5턴째 prompt에서 캐시를 쓰는 부분(초록)과 새로 계산할 부분(빨강)입니다. 라운드로빈은 1턴째의 서버로 돌아와 5,000 token만 쓰고, 세션을 고정하면 11,000 token을 씁니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="서버 4대에서 한 사용자의 대화가 5턴째에 이르는 상황이다. 라운드로빈에서는 서버 1부터 4까지 각각 1턴째부터 4턴째까지 5,000, 7,000, 9,000, 11,000 token의 캐시가 남아 있고, 5턴째 prompt 13,000 token이 서버 1로 가서 hit 5,000, 새로 계산 8,000이 된다. 세션을 한 서버에 고정하면 그 서버에 11,000 token이 쌓여 있어 hit 11,000, 새로 계산 2,000이 된다."
        >
          {/* ---------- 라운드로빈 ---------- */}
          <Txt x={12} y={16} anchor="start" bold t="라운드로빈: 턴마다 다른 서버로" tip={tipProps('요청을 서버에 번갈아 나눕니다. 같은 대화의 1~4턴이 서버 1~4로 흩어지고, 5턴째는 다시 서버 1로 돌아옵니다.')} />
          {TURN.map((tok, i) => {
            const y = 28 + 24 * i;
            return (
              <g key={tok}>
                <Txt
                  x={12}
                  y={y + 13}
                  anchor="start"
                  small
                  bold
                  t={`서버 ${i + 1}`}
                  tip={tipProps(`서버 ${i + 1}은 이 대화의 ${i + 1}턴째 요청을 처리했습니다. 그 prompt ${fmt(tok)} token의 KV cache가 남아 있습니다. 서버마다 prefix cache가 따로 있어서 다른 서버의 것은 못 씁니다.`)}
                />
                <CacheBar y={y} tokens={tok} tipProps={tipProps} label={`서버 ${i + 1}에 남은 prefix cache ${fmt(tok)} token입니다. 앞 5,000 token은 시스템 prompt이고, 이어지는 칸은 턴마다 늘어난 2,000 token입니다.`} />
                <text x={BX + tok * PX + 6} y={y + 13} className={s.ts} style={{pointerEvents: 'none'}}>
                  {`${i + 1}턴째까지 ${fmt(tok)}`}
                </text>
                {i === 0 ? (
                  <Txt x={BX + tok * PX + 6 + 92} y={y + 13} anchor="start" small bold fill={C.bad} t="← 5턴째 요청이 여기로" tip={tipProps('라운드로빈이라 5턴째는 1턴째를 받았던 서버 1로 돌아옵니다. 서버 1에는 1턴째 prompt 5,000 token만 있습니다.')} />
                ) : null}
              </g>
            );
          })}
          <Txt x={12} y={148} anchor="start" small bold t="5턴째 prompt" tip={tipProps('5턴째 prompt는 5,000 + 4 × 2,000 = 13,000 token입니다.')} />
          <RequestBar y={132} hit={5000} fresh={8000} tipProps={tipProps} />

          <line x1={12} y1={172} x2={W - 12} y2={172} stroke={LINE} strokeDasharray="4 4" />

          {/* ---------- 세션 고정 ---------- */}
          <Txt x={12} y={192} anchor="start" bold t="세션 고정: 같은 서버로" tip={tipProps('세션 ID나 사용자 ID로 서버를 고정합니다. 같은 대화의 모든 턴이 한 서버로 가서 캐시가 쌓입니다.')} />
          <Txt x={12} y={217} anchor="start" small bold t="서버 1" tip={tipProps('이 대화가 고정된 서버입니다. 1~4턴째 요청을 모두 이 서버가 처리해 11,000 token의 KV cache가 쌓여 있습니다.')} />
          <CacheBar y={204} tokens={11000} tipProps={tipProps} label="서버 1에 남은 prefix cache 11,000 token입니다. 4턴째까지 쌓인 시스템 prompt와 대화 기록입니다." />
          <text x={BX + 11000 * PX + 6} y={217} className={s.ts} style={{pointerEvents: 'none'}}>
            4턴째까지 11,000
          </text>
          <Txt x={12} y={252} anchor="start" small bold t="5턴째 prompt" tip={tipProps('같은 13,000 token prompt입니다.')} />
          <RequestBar y={236} hit={11000} fresh={2000} tipProps={tipProps} outsideFresh />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
