import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {BASE, LINE, MUTED, tint, Label} from './figkit';

// part="problem": 5x5 이미지의 세로 획을 한 줄(25칸)로 펴서 완전 연결로 읽으면, 획이 두 칸 옮겨졌을 때 쓰이는 가중치 칸이 아예 달라진다는 점을 보이는 정적 그림.
// part="stamp": 같은 3x3 도장(kernel) 하나를 두 이미지의 서로 다른 자리에 대 보면 둘 다 찾아낸다는 점을 보이는 정적 그림.
// 색: 밝은 칸 파랑(--va), 가중치와 도장 창 주황(--vb), 도장 모양 보라(--vc).
// 좌표: viewBox 460 x 306(problem), 460 x 262(stamp).

const W = 460;
const CVA = 'var(--va)';
const CVB = 'var(--vb)';
const CVC = 'var(--vc)';
const N = 5;
const CASES = [
  {id: 'A', col: 1, name: 'A: 세로 획이 2번째 열'},
  {id: 'B', col: 3, name: 'B: 획이 두 칸 옮겨 4번째 열'},
];
const lit = (col) => Array.from({length: N}, (_, r) => r * N + col); // 0부터 센 한 줄 번호

function Grid({x, y, cell, col, tip}) {
  return (
    <g {...tip}>
      {Array.from({length: N * N}, (_, i) => {
        const r = Math.floor(i / N);
        const c = i % N;
        const on = c === col;
        return <rect key={i} x={x + c * cell} y={y + r * cell} width={cell} height={cell} fill={on ? tint(CVA, 55) : 'none'} stroke={LINE} strokeWidth={1} pointerEvents="all" />;
      })}
    </g>
  );
}

function Problem() {
  const {tipProps, tipLayer} = useSvgTip();
  const GX = 16;
  const GC = 16;
  const SX = 124;
  const SC = 13;
  const SH = 20;
  const caseTop = (k) => 30 + k * 118;

  return (
    <Viz
      title="이미지를 한 줄로 펴서 이으면, 획이 옮겨졌을 때"
      caption="같은 세로 획이 두 칸 옮겨졌을 뿐인데, 한 줄로 펴면 밝은 칸의 번호가 모두 달라집니다. 출력 칸이 '세로 획이 있다'고 답하려면 밝은 칸에 곱하는 가중치가 커야 하므로, A에서 키운 가중치는 B에서 쓰이지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} 306`} className={s.svg} role="img" aria-label="5×5 이미지의 세로 획을 25칸 한 줄로 펴면, 획이 2번째 열일 때는 2, 7, 12, 17, 22번 칸이 밝고 두 칸 옮겨 4번째 열일 때는 4, 9, 14, 19, 24번 칸이 밝다. 그래서 획이 있다고 답하는 데 필요한 가중치 칸이 두 경우에 서로 겹치지 않는다.">
          <defs>
            <marker id="cppArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>
          <Label x={W / 2} y={16} text="5×5 이미지를 25칸 한 줄로 펴서 출력 칸 하나에 이었을 때" bold />

          {CASES.map((cs, k) => {
            const top = caseTop(k);
            const gy = top + 22;
            const sy = top + 34;
            const wy = sy + SH + 6;
            const idx = lit(cs.col);
            return (
              <g key={cs.id}>
                <Label x={GX} y={top + 12} text={cs.name} anchor="start" bold fill={CVA} tip={tipProps(`5×5 이미지입니다. 밝은 칸이 세로 획입니다. ${cs.id === 'A' ? '획이 2번째 열에 있습니다.' : 'A의 획을 오른쪽으로 두 칸 옮겨 4번째 열에 놓았습니다.'}`)} />
                <Grid x={GX} y={gy} cell={GC} col={cs.col} tip={tipProps(`5×5 이미지입니다. 밝은 칸 5개가 세로 획이고, 획은 ${cs.col + 1}번째 열에 있습니다.`)} />

                <g {...tipProps('5줄을 위에서부터 이어 붙여 25칸 한 줄로 만드는 단계입니다. 위아래로 이웃한 칸이 한 줄에서는 5칸씩 떨어집니다.')}>
                  <line x1={GX + N * GC + 6} y1={sy + SH / 2} x2={SX - 6} y2={sy + SH / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#cppArrow)" />
                  <line x1={GX + N * GC + 6} y1={sy + SH / 2} x2={SX - 6} y2={sy + SH / 2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                </g>
                <text x={(GX + N * GC + SX) / 2} y={sy - 2} textAnchor="middle" className={s.ts}>펴기</text>

                <g {...tipProps(`펴 놓은 25칸입니다. 밝은 칸 5개(${idx.map((i) => i + 1).join(', ')}번)가 세로 획입니다.`)}>
                  {Array.from({length: N * N}, (_, i) => (
                    <rect key={i} x={SX + i * SC} y={sy} width={SC} height={SH} fill={idx.includes(i) ? tint(CVA, 55) : 'none'} stroke={LINE} strokeWidth={1} pointerEvents="all" />
                  ))}
                </g>

                {idx.map((i) => (
                  <g key={i} {...tipProps(`출력 칸이 ${i + 1}번째 입력에 곱하는 가중치입니다. ${cs.id}에서 '획이 있다'고 답하려면 이 값이 커야 합니다.`)}>
                    <line x1={SX + i * SC + SC / 2} y1={sy + SH} x2={SX + i * SC + SC / 2} y2={wy} stroke={CVB} strokeWidth={1.5} />
                    <rect x={SX + i * SC - 1} y={wy} width={SC + 2} height={18} rx={3} fill={tint(CVB, 25)} stroke={CVB} strokeWidth={1.5} />
                    <text x={SX + i * SC + SC / 2} y={wy + 13} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fontWeight: 700}}>
                      {i + 1}
                    </text>
                  </g>
                ))}
                <text x={SX} y={wy + 36} className={s.ts}>
                  주황 칸: 큰 값이 필요한 가중치(번호는 입력 순서)
                </text>
              </g>
            );
          })}

          <rect x={16} y={268} width={W - 32} height={30} rx={8} fill={tint(CVB, 10)} stroke={CVB} strokeWidth={1.2} />
          <Label x={W / 2} y={288} text="A에서 키운 가중치는 B에서 쓰이지 않아 위치마다 따로 배워야 합니다" size={12.5} bold tip={tipProps('A는 2, 7, 12, 17, 22번 가중치, B는 4, 9, 14, 19, 24번 가중치가 필요해서 겹치는 칸이 하나도 없습니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}

function Stamp() {
  const {tipProps, tipLayer} = useSvgTip();
  const C = 20;
  const KX = 200; // 도장 왼쪽
  const KY = 74;
  const AX = 16;
  const BX = 344;
  const IY = 60;
  const win = [0, 2]; // 창이 놓인 왼쪽 열 (A는 0, B는 2)
  const gx = [AX, BX];

  return (
    <Viz
      title="같은 도장 하나를 두 자리에 대 보기"
      caption="가운데 열이 밝은 모양의 도장(kernel) 하나를 두 이미지에 대 본 모습입니다. 도장 값은 한 세트(9개)뿐인데, 획이 A에 있든 두 칸 옮긴 B에 있든 창 안 가운데 열이 밝은 자리를 같은 값으로 찾아냅니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} 250`} className={s.svg} role="img" aria-label="가운데 열이 밝은 3×3 도장 하나를 왼쪽 이미지 A의 왼쪽 위와 오른쪽 이미지 B의 오른쪽 위에 대 본 그림. 두 자리 모두 창 안 가운데 열이 밝아 같은 도장으로 찾아낸다.">
          <defs>
            <marker id="cppArrow2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>
          <Label x={W / 2} y={16} text="도장 하나를 이미지의 두 자리에 대 보기" bold />

          {CASES.map((cs, k) => {
            const x0 = gx[k];
            return (
              <g key={cs.id}>
                <Label x={x0} y={IY - 10} anchor="start" text={cs.id === 'A' ? 'A: 2번째 열' : 'B: 4번째 열'} bold fill={CVA} tip={tipProps(cs.id === 'A' ? '5×5 이미지입니다. 밝은 칸이 세로 획이고 2번째 열에 있습니다.' : '같은 획을 오른쪽으로 두 칸 옮긴 이미지입니다. 밝은 칸이 4번째 열에 있습니다.')} />
                <Grid x={x0} y={IY} cell={C} col={cs.col} tip={tipProps(`5×5 이미지입니다. 밝은 칸 5개가 세로 획이고, 획은 ${cs.col + 1}번째 열에 있습니다.`)} />
                <g {...tipProps(`도장을 대 보는 3×3 창입니다. 창 안 가운데 열(${cs.col + 1}번째 열)이 밝아서 도장 모양과 닮았습니다.`)}>
                  <rect x={x0 + win[k] * C} y={IY} width={3 * C} height={3 * C} fill="none" stroke={CVB} strokeWidth={3.5} pointerEvents="all" />
                </g>
                <text x={x0 + (N * C) / 2} y={IY + N * C + 18} textAnchor="middle" className={s.ts}>
                  가운데 열이 밝음
                </text>
                <text x={x0 + (N * C) / 2} y={IY + N * C + 34} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: 'var(--vok)'}}>
                  큰 값
                </text>
              </g>
            );
          })}

          {/* 도장 */}
          <Label x={KX + (3 * C) / 2} y={IY - 10} text="도장 (kernel)" bold fill={CVB} tip={tipProps('찾고 싶은 모양을 3×3 숫자 9개로 적어 둔 도장입니다. 여기서는 가운데 열이 켜진 세로 획 모양입니다.')} />
          <g {...tipProps('도장의 9개 값입니다. 가운데 열 3칸이 켜진 세로 획 모양이고, 이 한 세트를 두 자리에 똑같이 씁니다.')}>
            {Array.from({length: 9}, (_, i) => {
              const r = Math.floor(i / 3);
              const c = i % 3;
              return <rect key={i} x={KX + c * C} y={KY + r * C} width={C} height={C} fill={c === 1 ? tint(CVC, 55) : 'none'} stroke={CVB} strokeWidth={1.5} pointerEvents="all" />;
            })}
          </g>
          <text x={KX + (3 * C) / 2} y={KY + 3 * C + 18} textAnchor="middle" className={s.ts}>
            값 9개 한 세트
          </text>
          <line x1={KX - 6} y1={KY + 1.5 * C} x2={AX + N * C + 8} y2={KY + 1.5 * C} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#cppArrow2)" />
          <line x1={KX + 3 * C + 6} y1={KY + 1.5 * C} x2={BX - 8} y2={KY + 1.5 * C} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#cppArrow2)" />

          <rect x={16} y={206} width={W - 32} height={30} rx={8} fill={tint(CVB, 10)} stroke={CVB} strokeWidth={1.2} />
          <Label x={W / 2} y={226} text="왼쪽에서 배운 도장 값을 오른쪽에서도 그대로 씁니다" size={12.5} bold tip={tipProps('같은 9개 값으로 두 자리를 모두 계산하므로, 어느 자리에서 배우든 도장이 함께 좋아집니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}

export default function CnnPositionProblem({part = 'problem'}) {
  return part === 'stamp' ? <Stamp /> : <Problem />;
}
