import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, textWidth} from '../../SvgTip';
import {C, tint, Txt} from './inferenceCommon';

// 요청 하나의 응답 시간을 prefill(파랑)과 decode(주황)로 나눠 같은 눈금으로 그린 정적 그림.
// 값(문서 본문과 같다): prefill 초당 10,000 token, TPOT 25ms.
//   챗 답변 입력 2,000 출력 500 -> prefill 0.2초 + decode 12.5초 = 12.7초
//   에이전트 한 단계 입력 30,000 출력 80 -> 3.0초 + 2.0초 = 5.0초
//   출력을 40 token으로 줄이면 3.0 + 1.0 = 4.0초 (1초 줄어듦)
//   입력 26,000 token이 캐시에 적중하면 prefill이 2.6초 줄어 0.4 + 2.0 = 2.4초
//
// 좌표 (viewBox 460 x 314): 눈금 34px/초, 막대 시작 x=14 (12.7초 -> 432px, 끝 x=446)
//   줄마다 높이 68: 이름 줄 baseline y0+14, 막대 y0+22..y0+48, 막대 위 작은 숫자(좁은 구간) y0+18
//   y0 = 14 + 68 r (r=0..3), 범례 y=296..308

const W = 460;
const H = 314;
const X0 = 14;
const PX = 34; // 1초당 px
const BAR_H = 26;

const ROWS = [
  {name: '챗 답변', detail: '입력 2,000 · 출력 500', show: true, pre: 0.2, dec: 12.5, note: 'decode 98%', total: '12.7초'},
  {name: '에이전트 한 단계', detail: '입력 30,000 · 출력 80', show: true, pre: 3.0, dec: 2.0, note: 'prefill 60%', total: '5.0초'},
  {name: '에이전트: 출력을 40 token으로', detail: '입력 30,000 · 출력 40', show: false, pre: 3.0, dec: 1.0, note: '1.0초 줄어듦', total: '4.0초'},
  {name: '에이전트: 입력 26,000 token 캐시 적중', detail: '입력 30,000 · 출력 80', show: false, pre: 0.4, dec: 2.0, note: '2.6초 줄어듦', total: '2.4초'},
];

const rowTip = (r) => {
  const base = `${r.name}(${r.detail} token)의 응답 시간은 prefill ${r.pre.toFixed(1)}초에 decode ${r.dec.toFixed(1)}초를 더한 ${r.total}입니다.`;
  return base;
};

export default function PrefillDecodeTimeBars() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="응답 시간 어디에 쓰이나: prefill과 decode"
      caption="같은 눈금으로 그린 응답 시간입니다. 파랑은 prompt를 읽는 prefill, 주황은 답을 쓰는 decode입니다. 첫 줄은 시간이 대부분 decode에 쓰이고, 둘째 줄은 반대로 prefill이 큽니다. 아래 두 줄은 둘째 줄에서 출력을 줄일 때와 입력을 캐시로 건너뛸 때 줄어드는 시간입니다. 값은 prefill 초당 10,000 token, token 간격 25ms로 가정한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="요청 네 개의 응답 시간을 prefill과 decode로 나눈 막대 그림이다. 챗 답변은 prefill 0.2초와 decode 12.5초로 합 12.7초, 에이전트 한 단계는 prefill 3.0초와 decode 2.0초로 합 5.0초, 출력을 40 token으로 줄이면 3.0초와 1.0초로 4.0초, 입력 26000 token이 캐시에 적중하면 0.4초와 2.0초로 2.4초이다."
        >
          {ROWS.map((r, i) => {
            const y0 = 14 + 68 * i;
            const wp = r.pre * PX;
            const wd = r.dec * PX;
            const by = y0 + 22;
            const tip = tipProps(rowTip(r));
            return (
              <g key={r.name}>
                <g {...tip}>
                  <rect x={X0 - 2} y={y0 + 1} width={W - 2 * (X0 - 2)} height={18} fill="transparent" pointerEvents="all" />
                  <Txt x={X0} y={y0 + 14} anchor="start" bold t={r.name} />
                  {r.show ? <Txt x={X0 + textWidth(r.name, 13, true) + 8} y={y0 + 14} anchor="start" small t={`(${r.detail})`} /> : null}
                  <Txt x={W - X0} y={y0 + 14} anchor="end" small fill={i >= 2 ? C.ok : undefined} t={`${r.note} · 합 ${r.total}`} />
                </g>
                <g {...tipProps(`prefill ${r.pre.toFixed(1)}초입니다. 입력 ${r.detail.split(' · ')[0].replace('입력 ', '')} token을 초당 10,000 token으로 읽는 시간입니다.${i === 3 ? ' 캐시에 적중한 26,000 token은 읽지 않고 나머지 4,000 token만 읽습니다.' : ''}`)}>
                  <rect x={X0} y={by} width={wp} height={BAR_H} fill={tint(C.prefill, 45)} stroke={C.prefill} strokeWidth={1.5} pointerEvents="all" />
                </g>
                <g {...tipProps(`decode ${r.dec.toFixed(1)}초입니다. 출력 ${r.detail.split(' · ')[1].replace('출력 ', '')} token을 token마다 25ms씩 걸려 하나씩 만드는 시간입니다.`)}>
                  <rect x={X0 + wp} y={by} width={wd} height={BAR_H} fill={tint(C.decode, 45)} stroke={C.decode} strokeWidth={1.5} pointerEvents="all" />
                </g>
                {/* 구간 안 숫자: 폭이 모자라면 막대 위에 */}
                {wp >= 40 ? (
                  <text x={X0 + wp / 2} y={by + 17} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600, pointerEvents: 'none'}}>{`${r.pre.toFixed(1)}초`}</text>
                ) : (
                  <text x={X0 + wp / 2} y={by + BAR_H + 12} textAnchor="middle" className={s.ts} style={{fill: C.prefill, fontWeight: 600, pointerEvents: 'none'}}>{`${r.pre.toFixed(1)}초`}</text>
                )}
                <text x={X0 + wp + wd / 2} y={by + 17} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600, pointerEvents: 'none'}}>{`${r.dec.toFixed(1)}초`}</text>
              </g>
            );
          })}

          <rect x={X0} y={296} width={12} height={12} rx={3} fill={tint(C.prefill, 45)} stroke={C.prefill} strokeWidth={1.5} />
          <Txt
            x={X0 + 18}
            y={306}
            anchor="start"
            small
            t="prefill (prompt 읽기)"
            tip={tipProps('prompt의 token을 한꺼번에 읽는 구간입니다. 입력이 길수록 길어집니다.')}
          />
          <rect x={X0 + 150} y={296} width={12} height={12} rx={3} fill={tint(C.decode, 45)} stroke={C.decode} strokeWidth={1.5} />
          <Txt
            x={X0 + 168}
            y={306}
            anchor="start"
            small
            t="decode (답 쓰기)"
            tip={tipProps('token을 하나씩 이어 쓰는 구간입니다. 출력이 길수록 길어집니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
