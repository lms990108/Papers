import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {BASE, LINE, MUTED, C, tint, Txt, Box} from './inferenceCommon';

// 본문 '무엇이 어떻게 저장되나'의 작은 예(층 1, 헤드 1, 헤드 크기 2)를 표 한 장으로 따라가는 정적 그림.
// 캐시에 token A, B, C가 있고 새 token D가 들어온다. q_D = (1, 1), k_D = (1, 0), v_D = (3, 1).
//   1) D의 key와 value를 캐시 끝에 덧붙임  2) q_D와 key를 내적해 점수  3) softmax로 비율(약 0.175, 0.175, 0.475, 0.175)
//   4) value를 비율로 섞음 -> 출력 (1.35, 1.0)
// 색: 캐시에 있던 칸은 보라(--vc), 이번에 새로 계산한 칸은 주황(--vb).
//
// 좌표 (viewBox 460 x 290)
//   위쪽 이름표 y=16, 칩 y=24..50(q x=12, k x=162, v x=312, 폭 136), 칩 아래 설명 y=66
//   표 머리글 y=92(baseline), 줄 y=100 + 28 i (높이 24, i=0..3, 마지막 줄 끝 y=208)
//   열: token x=12..56, key x=62..118, value x=130..186, 점수 x=208..254(중심 231),
//       비율 막대 x=268부터(110px/1.0), 섞인 몫 중심 x=410(폭 76)
//   합계선 y=216, 합 y=236, 맨 아래 설명 y=258, 범례 y=276

const W = 460;
const H = 290;

const Q = [1, 1];
const ROWS = [
  {t: 'A', k: [1, 0], v: [2, 0], sc: 1, r: 0.175, fresh: false},
  {t: 'B', k: [0, 1], v: [0, 2], sc: 1, r: 0.175, fresh: false},
  {t: 'C', k: [1, 1], v: [1, 1], sc: 2, r: 0.475, fresh: false},
  {t: 'D', k: [1, 0], v: [3, 1], sc: 1, r: 0.175, fresh: true},
];
const num = (x) => String(+x.toFixed(3));
const vec = (a) => `(${a.map(num).join(', ')})`;
const mix = (row) => row.v.map((x) => x * row.r);
const SUM = [0, 1].map((j) => ROWS.reduce((acc, row) => acc + row.v[j] * row.r, 0));

const ROW_Y = (i) => 100 + 28 * i;
const COL = {tokenX: 12, tokenW: 44, keyX: 62, valX: 130, cellW: 56, scoreX: 208, scoreW: 46, barX: 268, mixCx: 410};
const BAR_PX = 110;

function StepDot({x, y, n}) {
  return (
    <g pointerEvents="none">
      <circle cx={x} cy={y - 4} r={7} fill={MUTED} />
      <text x={x} y={y - 0.5} textAnchor="middle" style={{fontSize: 10, fontWeight: 700, fill: 'var(--ifm-background-surface-color)'}}>
        {n}
      </text>
    </g>
  );
}

export default function KvCacheStoreExample() {
  const {tipProps, tipLayer} = useSvgTip();
  const kvFill = (fresh) => tint(fresh ? C.decode : C.kv, fresh ? 28 : 22);
  const kvStroke = (fresh) => (fresh ? C.decode : C.kv);

  return (
    <Viz
      title="새 token D가 들어올 때 캐시에서 일어나는 일"
      caption="보라 칸은 캐시에 있던 key와 value이고 읽기만 합니다. 주황 칸은 D에서 새로 계산한 값입니다. 왼쪽 열부터 오른쪽으로 1에서 4까지 따라가면 D의 어텐션 출력이 나옵니다. query는 D가 한 번 묻는 데 쓰고 버려서 캐시에 없습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="캐시에 token A, B, C의 key와 value가 있고 새 token D가 들어오는 장면이다. D의 query는 1, 1이고 저장하지 않는다. D의 key 1, 0과 value 3, 1을 캐시 끝에 덧붙이면 네 token이 된다. query와 각 key를 내적한 점수는 A 1, B 1, C 2, D 1이고 softmax 비율은 약 0.175, 0.175, 0.475, 0.175이다. value를 이 비율로 섞은 합 1.35, 1.0이 D의 어텐션 출력이다."
        >
          {/* ---------- 새 token D가 가져온 세 벡터 ---------- */}
          <Txt x={12} y={14} anchor="start" bold t="새 token D가 들어옴" tip={tipProps('이번에 처리할 새 token입니다. 모델은 D의 query, key, value 세 벡터를 계산합니다.')} />
          <Box
            x={12}
            y={24}
            w={136}
            h={26}
            fill="none"
            stroke={MUTED}
            dash="4 3"
            label={`query ${vec(Q)}`}
            labelFill={MUTED}
            tip={tipProps('query는 D가 "앞 token 중 무엇을 읽을까" 묻는 벡터입니다. D의 출력을 만드는 데 한 번 쓰고, 다음 token은 자기 query로 묻기 때문에 저장하지 않습니다.')}
          />
          <Box
            x={162}
            y={24}
            w={136}
            h={26}
            fill={kvFill(true)}
            stroke={kvStroke(true)}
            label={`key ${vec(ROWS[3].k)}`}
            tip={tipProps('D가 앞으로 다른 token에게 찾아질 때 쓰는 값입니다. D 이후의 token이 읽어야 하므로 캐시에 남깁니다.')}
          />
          <Box
            x={312}
            y={24}
            w={136}
            h={26}
            fill={kvFill(true)}
            stroke={kvStroke(true)}
            label={`value ${vec(ROWS[3].v)}`}
            tip={tipProps('D가 찾아졌을 때 내줄 내용입니다. key와 함께 캐시에 남깁니다.')}
          />
          <Txt x={80} y={66} small fill={MUTED} t="저장하지 않음" tip={tipProps('query는 과거 token의 것을 다시 읽을 곳이 없으므로 캐시에 두지 않습니다.')} />
          <StepDot x={253} y={66} n={1} />
          <Txt x={305} y={66} small t="캐시 끝에 덧붙임" tip={tipProps('D의 key와 value 한 벌을 캐시 맨 끝에 붙입니다. 캐시는 3 token에서 4 token이 됩니다. 위쪽 두 칸이 아래 표의 D 줄에 들어갑니다.')} />

          {/* ---------- 표 머리글 ---------- */}
          <Txt x={COL.tokenX + COL.tokenW / 2} y={92} small t="token" tip={tipProps('캐시에 쌓인 token입니다. A, B, C는 이전 step까지 처리된 것이고 D가 방금 들어온 것입니다.')} />
          <Txt x={COL.keyX + COL.cellW / 2} y={92} small t="key" tip={tipProps('token마다 저장한 key 벡터(수 2개)입니다. query와 견주어 점수를 냅니다.')} />
          <Txt x={COL.valX + COL.cellW / 2} y={92} small t="value" tip={tipProps('token마다 저장한 value 벡터(수 2개)입니다. 비율대로 섞여 출력이 됩니다.')} />
          <StepDot x={COL.scoreX - 2} y={92} n={2} />
          <Txt x={COL.scoreX + COL.scoreW / 2 + 8} y={92} small t="점수 q·k" tip={tipProps('query (1, 1)과 각 key를 내적한 값입니다. 예를 들어 C는 1×1 + 1×1 = 2입니다. 값이 클수록 D가 더 많이 읽습니다. 원래는 √2로 나누지만 생략했습니다.')} />
          <StepDot x={COL.barX + 4} y={92} n={3} />
          <Txt x={COL.barX + 14} y={92} anchor="start" small t="비율 (softmax)" tip={tipProps('점수 1, 1, 2, 1을 합이 1인 비율로 바꾼 값입니다. 막대가 길수록 D가 그 token의 value를 많이 섞습니다.')} />
          <StepDot x={COL.mixCx - 38} y={92} n={4} />
          <Txt x={COL.mixCx + 8} y={92} small t="비율 × value" tip={tipProps('token마다 value에 비율을 곱한 몫입니다. 네 줄을 더하면 D의 어텐션 출력이 됩니다.')} />

          {/* ---------- 표 줄 ---------- */}
          {ROWS.map((row, i) => {
            const y = ROW_Y(i);
            const m = mix(row);
            return (
              <g key={row.t}>
                <Box
                  x={COL.tokenX}
                  y={y}
                  w={COL.tokenW}
                  h={24}
                  r={5}
                  fill={row.fresh ? tint(C.decode, 14) : 'none'}
                  stroke={row.fresh ? C.decode : LINE}
                  sw={row.fresh ? 2 : 1.5}
                  label={row.t}
                  bold
                  tip={tipProps(row.fresh ? 'D는 방금 들어온 token이라 key와 value를 새로 계산했습니다(주황).' : `${row.t}는 이전 step에서 처리한 token입니다. key와 value가 캐시에 있어서 읽기만 합니다(보라).`)}
                />
                <Box
                  x={COL.keyX}
                  y={y}
                  w={COL.cellW}
                  h={24}
                  r={5}
                  fill={kvFill(row.fresh)}
                  stroke={kvStroke(row.fresh)}
                  label={vec(row.k)}
                  tip={tipProps(`${row.t}의 key ${vec(row.k)}입니다. ${row.fresh ? '이번에 새로 계산해 덧붙였습니다.' : '캐시에서 읽었습니다.'}`)}
                />
                <Box
                  x={COL.valX}
                  y={y}
                  w={COL.cellW}
                  h={24}
                  r={5}
                  fill={kvFill(row.fresh)}
                  stroke={kvStroke(row.fresh)}
                  label={vec(row.v)}
                  tip={tipProps(`${row.t}의 value ${vec(row.v)}입니다. ${row.fresh ? '이번에 새로 계산해 덧붙였습니다.' : '캐시에서 읽었습니다.'}`)}
                />
                <Box
                  x={COL.scoreX}
                  y={y}
                  w={COL.scoreW}
                  h={24}
                  r={5}
                  fill="none"
                  stroke={LINE}
                  label={String(row.sc)}
                  tip={tipProps(`q ${vec(Q)}와 ${row.t}의 key ${vec(row.k)}를 내적한 값입니다. ${Q[0]}×${row.k[0]} + ${Q[1]}×${row.k[1]} = ${row.sc}.`)}
                />
                <g {...tipProps(`softmax로 바꾼 ${row.t}의 비율은 약 ${row.r}입니다. 네 비율을 더하면 1입니다.`)}>
                  <rect x={COL.barX} y={y} width={BAR_PX * 0.5} height={24} fill="transparent" pointerEvents="all" />
                  <rect x={COL.barX} y={y + 4} width={row.r * BAR_PX} height={16} rx={3} fill={tint(BASE, 22)} stroke={MUTED} strokeWidth={1} />
                  <text x={COL.barX + row.r * BAR_PX + 5} y={y + 16.5} className={s.ts}>{String(row.r)}</text>
                </g>
                <Box
                  x={COL.mixCx - 38}
                  y={y}
                  w={76}
                  h={24}
                  r={5}
                  fill="none"
                  stroke={LINE}
                  label={vec(m)}
                  small
                  tip={tipProps(`${row.t}의 value ${vec(row.v)}에 비율 ${row.r}를 곱한 몫입니다.`)}
                />
              </g>
            );
          })}

          {/* ---------- 합 = 어텐션 출력 ---------- */}
          <line x1={COL.mixCx - 38} y1={216} x2={COL.mixCx + 38} y2={216} stroke={MUTED} strokeWidth={1.5} />
          <Txt x={COL.mixCx - 46} y={236} anchor="end" small t="합 = D의 어텐션 출력" tip={tipProps('네 줄을 더한 값입니다. 첫 칸은 0.35 + 0 + 0.475 + 0.525 = 1.35, 둘째 칸은 0 + 0.35 + 0.475 + 0.175 = 1.0입니다. 이 벡터가 D의 위치에서 어텐션이 내놓는 결과입니다.')} />
          <Box
            x={COL.mixCx - 38}
            y={222}
            w={76}
            h={20}
            r={5}
            fill={tint(C.decode, 18)}
            stroke={C.decode}
            sw={2}
            label={`(${SUM[0].toFixed(2)}, ${SUM[1].toFixed(1)})`}
            small
            bold
            tip={tipProps('D의 어텐션 출력 (1.35, 1.0)입니다. 새로 계산한 것은 D의 벡터 세 개뿐이고 A, B, C는 읽기만 했습니다.')}
          />

          <Txt x={W / 2} y={262} small t="새로 계산한 것은 D의 벡터 세 개뿐이고, A, B, C는 읽기만 했습니다" />

          <rect x={12} y={272} width={12} height={12} rx={3} fill={kvFill(false)} stroke={kvStroke(false)} strokeWidth={1.5} />
          <Txt x={30} y={282} anchor="start" small t="캐시에 있던 값" tip={tipProps('이전 step까지 계산해 GPU 메모리에 남겨 둔 key와 value입니다.')} />
          <rect x={140} y={272} width={12} height={12} rx={3} fill={kvFill(true)} stroke={kvStroke(true)} strokeWidth={1.5} />
          <Txt x={158} y={282} anchor="start" small t="이번에 새로 계산" tip={tipProps('이번 step에서 새 token D의 몫으로 계산한 값입니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
