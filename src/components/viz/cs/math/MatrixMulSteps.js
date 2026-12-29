import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// (2×3)(3×2) = (2×2). 칸마다 A의 행과 B의 열을 내적한다.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const A = [[1, 2, 0], [3, 1, 2]];
const B = [[2, 1], [1, 3], [4, 0]];
const CELLS = [[0, 0], [0, 1], [1, 0], [1, 1]];
const W = 44;
const H = 36;

function Grid({x, y, data, color, label}) {
  return (
    <g>
      <text x={x + (data[0].length * W) / 2} y={y - 10} textAnchor="middle" className={s.ts}>{label}</text>
      {data.map((row, i) =>
        row.map((v, j) => {
          const c = color(i, j);
          return (
            <g key={`${i}-${j}`}>
              <rect x={x + j * W} y={y + i * H} width={W} height={H} fill={c ? tint(c, 26) : SURF} stroke={c || LINE} />
              <text x={x + j * W + W / 2} y={y + i * H + 23} textAnchor="middle" className={s.t} style={{fontSize: 14}}>{v}</text>
            </g>
          );
        }),
      )}
    </g>
  );
}

export default function MatrixMulSteps() {
  const [step, setStep] = useState(0);
  const [r, c] = CELLS[step];
  const val = (i, j) => A[i].reduce((sum, a, k) => sum + a * B[k][j], 0);
  const C = [0, 1].map((i) => [0, 1].map((j) => (i * 2 + j <= step ? val(i, j) : '?')));
  const expr = `${A[r].map((a, k) => `${a}×${B[k][c]}`).join(' + ')} = ${val(r, c)}`;
  return (
    <Viz title="행 하나와 열 하나로 칸 하나" caption="파랑은 지금 쓰는 A의 행, 주황은 B의 열, 초록은 그 결과가 놓이는 칸입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(3, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step + 1} / 4</span>
      </Controls>
      <svg viewBox="0 0 600 176" className={s.svg} role="img" aria-label={`A의 ${r + 1}행과 B의 ${c + 1}열의 내적: ${expr}. 결과 ${r + 1}행 ${c + 1}열에 적는다.`}>
        <Grid x={40} y={44} data={A} label="A (2×3)" color={(i) => (i === r ? 'var(--va)' : null)} />
        <text x={196} y={86} textAnchor="middle" className={s.t} style={{fontSize: 18}}>×</text>
        <Grid x={224} y={26} data={B} label="B (3×2)" color={(i, j) => (j === c ? 'var(--vb)' : null)} />
        <text x={340} y={86} textAnchor="middle" className={s.t} style={{fontSize: 18}}>=</text>
        <Grid x={370} y={44} data={C} label="C (2×2)" color={(i, j) => (i === r && j === c ? 'var(--vok)' : null)} />
        <text x={300} y={164} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{expr}</text>
      </svg>
      <Note>{`결과의 ${r + 1}행 ${c + 1}열은 A의 ${r + 1}행과 B의 ${c + 1}열을 내적한 값입니다.`}</Note>
    </Viz>
  );
}
