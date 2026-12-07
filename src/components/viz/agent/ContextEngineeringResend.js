import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 에이전트는 모델을 부를 때마다 도구 정의와 지금까지의 메시지 전체를 다시 보낸다는 점을 보여 주는 정적 그림.
// 코딩 에이전트가 10번 모델을 부르는 동안 호출마다 보내는 입력(막대 하나가 호출 한 번)을 호출 1, 2, 3, 4, 10으로 보인다.
// 숫자는 문서 "계산" 절과 같은 설명용 가정: 시스템·도구 정의 6,000, 단계마다 모델 출력 500 + 도구 결과 3,000.
// 진한 칸 = 이번 호출에서 새로 붙은 것, 옅은 칸 = 앞 호출에서 이미 보냈는데 다시 보내는 것.
// 좌표: viewBox 460 x 340. 범례 y 0~44, 막대 줄 y 60부터 34 간격, 요약 y 276부터.

const W = 460;
const H = 340;

const BASE = 'var(--ifm-font-color-base)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const FILL = {
  sys: 'color-mix(in srgb, var(--ifm-color-emphasis-500) 55%, transparent)',
  chat: 'color-mix(in srgb, var(--va) 70%, transparent)',
  res: 'color-mix(in srgb, var(--vb) 75%, transparent)',
};

const SYS = 6000;
const OUT = 500;
const RES = 3000;
const STEP = OUT + RES;
const CALLS = [1, 2, 3, 4, 10];
const LAST_TOTAL = SYS + STEP * 9;

const X0 = 58; // 막대 시작
const PX = 336 / LAST_TOTAL; // token 하나의 폭
const ROW_Y0 = 62;
const ROW_STEP = 36;
const BAR_H = 26;
const GAP_Y = ROW_Y0 + 4 * ROW_STEP; // 말줄임표 줄(호출 4와 호출 10 사이)
const ROW_LAST_Y = GAP_Y + 28;

const STEP_TEXT = [
  '테스트를 실행해 실패 로그를 읽음',
  '실패한 소스 파일을 엶',
  '설정 파일을 읽음',
  '관련 함수를 검색함',
  '다른 파일을 엶',
  '첫 수정을 적용함',
  '테스트를 다시 실행함',
  '새 실패 로그를 읽음',
  '파일을 다시 엶',
];

const num = (n) => n.toLocaleString('en-US');
const rowY = (i) => (i < 4 ? ROW_Y0 + i * ROW_STEP : ROW_LAST_Y);

export default function ContextEngineeringResend() {
  const {tipProps, tipLayer} = useSvgTip();

  const bars = CALLS.map((c, i) => {
    const y = rowY(i);
    const segs = [];
    let x = X0;
    segs.push({key: 'sys', kind: 'sys', x, w: SYS * PX, fresh: c === 1, tokens: SYS});
    x += SYS * PX;
    for (let j = 1; j < c; j += 1) {
      segs.push({key: `c${j}`, kind: 'chat', x, w: OUT * PX, fresh: j === c - 1, tokens: OUT, step: j});
      x += OUT * PX;
      segs.push({key: `r${j}`, kind: 'res', x, w: RES * PX, fresh: j === c - 1, tokens: RES, step: j});
      x += RES * PX;
    }
    return {c, y, segs, end: x, total: SYS + STEP * (c - 1)};
  });

  const segTip = (seg, c) => {
    if (seg.kind === 'sys') {
      return seg.fresh
        ? `시스템 prompt와 도구 정의 ${num(SYS)} token입니다. 첫 호출이라 이것만 보냅니다.`
        : `시스템 prompt와 도구 정의 ${num(SYS)} token입니다. 호출 1에서 보낸 것과 똑같은 내용을 호출 ${c}에도 다시 보냅니다.`;
    }
    const what = STEP_TEXT[seg.step - 1];
    if (seg.kind === 'chat') {
      return `${seg.step}단계에서 모델이 낸 출력 ${num(OUT)} token입니다. ${seg.fresh ? `${c - 1}번째 응답이라 이번 호출에 처음 붙었습니다.` : '앞 호출에서 이미 보낸 것을 다시 보냅니다.'}`;
    }
    return `${seg.step}단계 도구 결과 ${num(RES)} token입니다(${what}). ${seg.fresh ? '이번 호출에 처음 붙었습니다.' : `호출 ${seg.step + 1}에 처음 붙었고 그 뒤 호출마다 다시 실립니다.`}`;
  };

  const totalTip = (c) =>
    c === 1
      ? `호출 1의 입력 크기입니다. 시스템 prompt와 도구 정의 ${num(SYS)} token뿐입니다.`
      : `호출 ${c}의 입력 크기입니다. 시스템·도구 정의 ${num(SYS)}에 단계 1~${c - 1}의 기록 ${num(STEP)} × ${c - 1}을 더해 ${num(SYS + STEP * (c - 1))} token입니다.`;

  // 범례 한 칸
  const Legend = ({x, y, kind, label, tip, dim}) => (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={12} height={12} fill={FILL[kind]} opacity={dim ? 0.45 : 1} stroke={dim ? 'none' : BASE} strokeWidth={dim ? 0 : 1.5} pointerEvents="all" />
      <text x={x + 18} y={y + 10.5} className={s.ts}>{label}</text>
      <TipMark x={x + 18} y={y + 10.5} text={label} size={11.5} anchor="start" />
    </g>
  );

  const sumY = ROW_LAST_Y + BAR_H + 22;

  return (
    <Viz
      title="에이전트는 모델을 부를 때마다 입력 전체를 다시 보낸다"
      caption="코딩 에이전트가 10번 모델을 부르는 동안 매번 보내는 입력입니다. 막대 하나가 호출 한 번의 입력 전체이고 길이가 token 수입니다. 진한 테두리 칸은 그 호출에서 새로 붙은 것이고 옅은 칸은 앞 호출에서 이미 보낸 것을 다시 보내는 것입니다. 칸 안의 숫자는 몇 단계의 도구 결과인지 가리킵니다. token 값은 설명을 위한 가정이며 아래 '계산' 절과 같습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="코딩 에이전트가 모델을 부르는 호출 1, 2, 3, 4, 10의 입력을 막대로 보여 준다. 호출 1은 시스템 prompt와 도구 정의 6,000 token뿐이고, 호출마다 이 6,000 token과 앞 단계의 모델 출력, 도구 결과를 모두 다시 보내며 단계마다 3,500 token씩 늘어 호출 10에서는 37,500 token이 된다. 10번 호출의 입력을 모두 더하면 217,500 token이다."
        >
          {/* 범례 */}
          <Legend x={10} y={8} kind="sys" label="시스템·도구 정의" tip="시스템 prompt와 도구 정의입니다. 이 예에서는 6,000 token이고 모든 호출의 맨 앞에 같은 내용으로 실립니다." />
          <Legend x={140} y={8} kind="chat" label="모델 출력" tip="모델이 단계마다 낸 출력입니다. 이 예에서는 단계마다 500 token입니다." />
          <Legend x={228} y={8} kind="res" label="도구 결과" tip="도구가 돌려준 결과입니다. 파일 내용이나 로그처럼 이 예에서는 단계마다 3,000 token입니다." />
          <Legend x={10} y={28} kind="res" label="진한 테두리: 이번 호출에서 새로 붙음" tip="이 호출에서 처음 입력에 들어간 부분입니다. 바로 앞 단계에서 생긴 모델 출력과 도구 결과입니다." />
          <Legend x={268} y={28} kind="res" dim label="옅음: 다시 보냄" tip="앞 호출에서 이미 보낸 내용입니다. 모델은 이전 호출을 기억하지 못하므로 같은 내용을 매번 다시 받습니다." />

          {/* 막대 줄 */}
          {bars.map((b, i) => (
            <g key={`row-${b.c}`}>
              <g {...tipProps(`모델을 ${b.c}번째로 부르는 요청입니다. 이때 보내는 입력은 오른쪽 막대 전체입니다. ${b.c === 1 ? '아직 도구를 쓰기 전이라 시스템 prompt와 도구 정의뿐입니다.' : `1단계부터 ${b.c - 1}단계까지의 기록이 모두 들어 있습니다.`}`)}>
                <text x={X0 - 8} y={b.y + 17.5} textAnchor="end" className={s.t} style={{fontWeight: 700}}>{`호출 ${b.c}`}</text>
                <TipMark x={X0 - 8} y={b.y + 17.5} text={`호출 ${b.c}`} bold anchor="end" />
              </g>
              {b.segs.map((seg) => (
                <g key={seg.key} {...tipProps(segTip(seg, b.c))}>
                  <rect
                    x={seg.x}
                    y={b.y}
                    width={seg.w}
                    height={BAR_H}
                    fill={FILL[seg.kind]}
                    opacity={seg.fresh ? 1 : 0.45}
                    stroke={seg.fresh ? BASE : 'var(--ifm-background-color)'}
                    strokeWidth={seg.fresh ? 1.5 : 0.5}
                    pointerEvents="all"
                  />
                  {seg.kind === 'sys' ? (
                    <text x={seg.x + seg.w / 2} y={b.y + 17} textAnchor="middle" className={s.ts} style={{opacity: seg.fresh ? 1 : 0.7}}>시스템</text>
                  ) : null}
                  {seg.kind === 'res' ? (
                    <text x={seg.x + seg.w / 2} y={b.y + 17} textAnchor="middle" className={s.ts} style={{fontWeight: seg.fresh ? 700 : 400, opacity: seg.fresh ? 1 : 0.7}}>{seg.step}</text>
                  ) : null}
                </g>
              ))}
              <g {...tipProps(totalTip(b.c))}>
                <text x={b.end + 6} y={b.y + 17.5} className={s.ts} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>{num(b.total)}</text>
              </g>
              {i === 3 ? (
                <text x={X0 + 6} y={GAP_Y + 10} className={s.t} style={{fill: MUTED}}>⋮</text>
              ) : null}
            </g>
          ))}
          <text x={X0 + 22} y={GAP_Y + 12} className={s.ts}>호출 5~9도 같은 모양으로 계속 커집니다</text>

          {/* 합계 */}
          <line x1={16} y1={sumY - 12} x2={W - 16} y2={sumY - 12} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />
          <g {...tipProps('10번 호출의 입력 token을 모두 더한 값입니다. 시스템·도구 정의 6,000 × 10 = 60,000에 단계 1~9의 기록 3,500이 각각 (9, 8, …, 1)번씩 들어가 3,500 × 45 = 157,500이 붙어 217,500입니다.')}>
            <text x={W / 2} y={sumY + 4} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>10번 호출에 보낸 입력의 합: 217,500 token</text>
            <TipMark x={W / 2} y={sumY + 4} text="10번 호출에 보낸 입력의 합: 217,500 token" bold />
          </g>
          <g {...tipProps('시스템 prompt와 도구 정의는 한 번도 바뀌지 않지만 10번 호출 모두에 들어갑니다. 6,000 × 10 = 60,000 token입니다.')}>
            <text x={W / 2} y={sumY + 26} textAnchor="middle" className={s.ts}>시스템·도구 정의 6,000 token은 10번 모두 보냄 (합 60,000)</text>
            <TipMark x={W / 2} y={sumY + 26} text="시스템·도구 정의 6,000 token은 10번 모두 보냄 (합 60,000)" size={11.5} />
          </g>
          <g {...tipProps('1단계의 모델 출력과 도구 결과는 호출 2에서 처음 붙고 호출 10까지 9번 들어갑니다. 3,500 × 9 = 31,500 token입니다.')}>
            <text x={W / 2} y={sumY + 44} textAnchor="middle" className={s.ts}>1단계 결과 3,500 token은 9번 보냄 (합 31,500)</text>
            <TipMark x={W / 2} y={sumY + 44} text="1단계 결과 3,500 token은 9번 보냄 (합 31,500)" size={11.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
