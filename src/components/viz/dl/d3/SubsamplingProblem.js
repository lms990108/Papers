import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, MUTED, tint, Label} from './figkit';

// part="count": 4x4를 겹치지 않는 2x2 덩어리 넷으로 요약하면 칸 수가 16에서 4로 줄고, 뒤 층과 이을 선도 4분의 1이 된다는 점을 보이는 정적 그림.
// part="shift": 한 줄 4칸에서 반응(1)이 같은 덩어리 안에서 한 칸 움직이면 요약 결과가 같고, 다음 덩어리로 넘어가면 바뀐다는 점을 보이는 정적 그림.
// 색: 덩어리마다 파랑(--va), 보라(--vc), 주황(--vb), 초록(--vok)의 옅은 바탕. 같음은 초록, 바뀜은 빨강(--vbad).
// 좌표: viewBox 460 x 226(count), 460 x 252(shift).

const W = 460;
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const BLOCK = [CA, CB, CC, OK]; // 덩어리 번호: 왼쪽 위, 오른쪽 위, 왼쪽 아래, 오른쪽 아래

function Count() {
  const {tipProps, tipLayer} = useSvgTip();
  const C = 32;
  const LX = 40;
  const LY = 48;
  const RX = 300;
  const RY = LY + C; // 오른쪽 2x2를 왼쪽 4x4와 세로 가운데 맞춤
  const blockOf = (r, c) => (r >> 1) * 2 + (c >> 1);

  return (
    <Viz
      title="2×2 덩어리를 한 칸으로 요약하면 칸 수가 4분의 1"
      caption="왼쪽 4×4(16칸)를 겹치지 않는 2×2 덩어리 넷으로 나누고, 덩어리마다 한 칸으로 요약하면 오른쪽 2×2(4칸)가 됩니다. 칸이 4분의 1로 줄어서, 이 칸을 받아 계산하는 뒤 층의 연결도 4분의 1이 됩니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} 226`} className={s.svg} role="img" aria-label="4×4 칸 16개를 2×2 덩어리 네 개로 나누어 덩어리마다 한 칸으로 요약하면 2×2 칸 4개가 된다. 뒤 층 칸이 3개라면 이어야 할 선이 48개에서 12개로 줄어든다.">
          <defs>
            <marker id="spcArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>
          <Label x={W / 2} y={18} text="요약하기 전과 후" bold />

          <Label x={LX + 2 * C} y={LY - 12} text="요약 전: 4×4" bold size={12.5} tip={tipProps('합성곱 층이 내놓은 4×4 결과(feature map)입니다. 굵은 선으로 2×2 덩어리 네 개를 나눴고, 덩어리마다 다른 색을 칠했습니다.')} />
          <g {...tipProps('4×4 칸 16개입니다. 색이 같은 칸 네 개가 한 덩어리이고, 덩어리마다 하나의 값으로 요약됩니다.')}>
            {Array.from({length: 16}, (_, i) => {
              const r = i >> 2;
              const c = i & 3;
              return <rect key={i} x={LX + c * C} y={LY + r * C} width={C} height={C} fill={tint(BLOCK[blockOf(r, c)], 22)} stroke={LINE} strokeWidth={1} pointerEvents="all" />;
            })}
            {[0, 1].map((br) =>
              [0, 1].map((bc) => (
                <rect key={`${br}${bc}`} x={LX + bc * 2 * C} y={LY + br * 2 * C} width={2 * C} height={2 * C} fill="none" stroke={BLOCK[br * 2 + bc]} strokeWidth={2.5} pointerEvents="none" />
              )),
            )}
          </g>

          <g {...tipProps('2×2 덩어리 네 칸을 값 하나로 줄이는 단계입니다. 평균이나 최댓값을 씁니다.')}>
            <line x1={LX + 4 * C + 14} y1={LY + 2 * C} x2={RX - 14} y2={LY + 2 * C} stroke={MUTED} strokeWidth={1.8} markerEnd="url(#spcArrow)" />
            <line x1={LX + 4 * C + 14} y1={LY + 2 * C} x2={RX - 14} y2={LY + 2 * C} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>
          <text x={(LX + 4 * C + RX) / 2} y={LY + 2 * C - 10} textAnchor="middle" className={s.ts}>덩어리마다</text>
          <text x={(LX + 4 * C + RX) / 2} y={LY + 2 * C + 20} textAnchor="middle" className={s.ts}>한 칸으로</text>

          <Label x={RX + C} y={RY - 12} text="요약 후: 2×2" bold size={12.5} tip={tipProps('요약한 결과입니다. 덩어리 하나가 칸 하나가 되어 가로세로가 절반, 칸 수는 4분의 1입니다.')} />
          <g {...tipProps('2×2 칸 4개입니다. 각 칸이 왼쪽에서 같은 색이던 덩어리 하나를 대표합니다.')}>
            {Array.from({length: 4}, (_, i) => (
              <rect key={i} x={RX + (i & 1) * C} y={RY + (i >> 1) * C} width={C} height={C} fill={tint(BLOCK[i], 22)} stroke={BLOCK[i]} strokeWidth={2.5} pointerEvents="all" />
            ))}
          </g>

          <Label x={LX + 2 * C} y={LY + 4 * C + 22} text="16칸" bold tip={tipProps('4 × 4 = 16칸입니다.')} />
          <Label x={LX + 2 * C} y={LY + 4 * C + 40} text="뒤 층 칸 3개와 이으면 선 48개" size={12} fill={MUTED} tip={tipProps('뒤 층의 칸이 3개라고 하면 칸마다 16개 입력과 이어져 16 × 3 = 48개의 선이 필요합니다.')} />
          <Label x={RX + C} y={LY + 4 * C + 22} text="4칸" bold tip={tipProps('2 × 2 = 4칸입니다.')} />
          <Label x={RX + C} y={LY + 4 * C + 40} text="선 12개" size={12} fill={MUTED} tip={tipProps('같은 3개 칸과 이으면 4 × 3 = 12개로, 선도 4분의 1입니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}

const CASES = [
  {name: 'A', pos: 0, input: [1, 0, 0, 0], out: [1, 0], tag: null},
  {name: 'B', pos: 1, input: [0, 1, 0, 0], out: [1, 0], tag: {text: 'A와 같음 ✓', color: OK, tip: '반응이 1번 칸으로 한 칸 움직였지만 같은 덩어리 안이라, 덩어리별 최댓값은 A와 똑같이 (1, 0)입니다.'}},
  {name: 'C', pos: 2, input: [0, 0, 1, 0], out: [0, 1], tag: {text: '결과가 바뀜', color: BAD, tip: '반응이 2번 칸으로 가서 둘째 덩어리로 넘어갔습니다. 첫 덩어리는 0, 둘째 덩어리는 1이 되어 결과가 (0, 1)로 바뀝니다.'}},
];

function Shift() {
  const {tipProps, tipLayer} = useSvgTip();
  const C = 36;
  const SX = 56;
  const OX = 252;
  const TOP = 58;
  const ROW = 52;
  const pairFill = [tint(CA, 14), tint(CC, 14)];

  return (
    <Viz
      title="반응이 한 칸 움직였을 때 요약 결과"
      caption="한 줄 네 칸을 두 칸씩 묶어 큰 값만 남깁니다. 반응(1)이 같은 덩어리 안에서 움직인 B는 요약 결과가 A와 같고, 다음 덩어리로 넘어간 C는 결과가 바뀝니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} 252`} className={s.svg} role="img" aria-label="한 줄 네 칸을 두 칸씩 묶어 최댓값을 남기는 그림. 반응이 0번 칸인 A와 1번 칸인 B는 결과가 (1, 0)으로 같고, 반응이 2번 칸인 C는 결과가 (0, 1)로 바뀐다.">
          <defs>
            <marker id="spsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>
          <Label x={SX + 2 * C} y={18} text="입력 (4칸)" bold size={12.5} tip={tipProps('한 줄 네 칸입니다. 1은 반응이 있는 칸이고 0은 없는 칸입니다. 칸 번호는 0부터 셉니다.')} />
          <Label x={OX + C} y={18} text="요약 (2칸)" bold size={12.5} tip={tipProps('두 칸씩 묶어 큰 값만 남긴 결과입니다. 덩어리 하나가 칸 하나가 됩니다.')} />
          {[0, 1, 2, 3].map((i) => (
            <text key={i} x={SX + i * C + C / 2} y={44} textAnchor="middle" className={s.ts}>{`${i}번`}</text>
          ))}

          {CASES.map((cs, k) => {
            const y = TOP + k * ROW;
            const my = y + C / 2;
            return (
              <g key={cs.name}>
                <Label x={SX - 12} y={my + 5} text={cs.name} anchor="end" bold tip={tipProps(`입력 ${cs.name}입니다. 반응(1)이 ${cs.pos}번 칸에 있습니다.`)} />
                <g {...tipProps(`입력 ${cs.name}의 네 칸입니다. 반응(1)은 ${cs.pos}번 칸에 있고, 0·1번 칸이 첫 덩어리, 2·3번 칸이 둘째 덩어리입니다.`)}>
                  {cs.input.map((v, i) => (
                    <g key={i}>
                      <rect x={SX + i * C} y={y} width={C} height={C} fill={pairFill[i >> 1]} stroke={LINE} strokeWidth={1} pointerEvents="all" />
                      {v ? <circle cx={SX + i * C + C / 2} cy={my} r={13} fill={tint(CB, 40)} stroke={CB} strokeWidth={2} /> : null}
                      <text x={SX + i * C + C / 2} y={my + 5} textAnchor="middle" className={s.t} style={{fontWeight: v ? 800 : 400}}>{v}</text>
                    </g>
                  ))}
                </g>
                <line x1={SX + 2 * C} y1={y - 3} x2={SX + 2 * C} y2={y + C + 3} stroke={BASE_LINE} strokeWidth={2.5} pointerEvents="none" />

                <g {...tipProps('두 칸씩 묶어 큰 값 하나만 남기는 단계(max)입니다.')}>
                  <line x1={SX + 4 * C + 10} y1={my} x2={OX - 10} y2={my} stroke={MUTED} strokeWidth={1.8} markerEnd="url(#spsArrow)" />
                  <line x1={SX + 4 * C + 10} y1={my} x2={OX - 10} y2={my} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                </g>
                <text x={(SX + 4 * C + OX) / 2} y={my - 7} textAnchor="middle" className={s.ts}>최댓값</text>

                <g {...tipProps(`입력 ${cs.name}를 요약한 결과 (${cs.out.join(', ')})입니다. 첫 덩어리의 최댓값 ${cs.out[0]}, 둘째 덩어리의 최댓값 ${cs.out[1]}입니다.`)}>
                  {cs.out.map((v, i) => (
                    <g key={i}>
                      <rect x={OX + i * C} y={y} width={C} height={C} fill={pairFill[i]} stroke={i === 0 ? CA : CC} strokeWidth={2} pointerEvents="all" />
                      <text x={OX + i * C + C / 2} y={my + 5} textAnchor="middle" className={s.t} style={{fontWeight: v ? 800 : 400}}>{v}</text>
                    </g>
                  ))}
                </g>

                {cs.tag ? (
                  <Label x={OX + 2 * C + 12} y={my + 5} anchor="start" text={cs.tag.text} bold size={12.5} fill={cs.tag.color} tip={tipProps(cs.tag.tip)} />
                ) : (
                  <Label x={OX + 2 * C + 12} y={my + 5} anchor="start" text="기준" size={12.5} fill={MUTED} tip={tipProps('B와 C를 견주는 기준입니다. 결과는 (1, 0)입니다.')} />
                )}
              </g>
            );
          })}

          <Label x={W / 2} y={TOP + 3 * ROW + 12} text="같은 덩어리 안에서 움직이면 결과가 그대로입니다" size={12} fill={MUTED} tip={tipProps('이것이 이동 불변입니다. 한두 칸 어긋난 입력도 같은 덩어리 안이면 요약 결과가 같습니다.')} />
          <Label x={W / 2} y={TOP + 3 * ROW + 30} text="덩어리 경계를 넘으면 결과가 바뀝니다" size={12} fill={MUTED} tip={tipProps('완전한 이동 불변은 아닙니다. 반응이 덩어리 경계를 넘으면 다른 칸의 값이 바뀝니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}

const BASE_LINE = 'var(--ifm-font-color-base)';

export default function SubsamplingProblem({part = 'count'}) {
  return part === 'shift' ? <Shift /> : <Count />;
}
