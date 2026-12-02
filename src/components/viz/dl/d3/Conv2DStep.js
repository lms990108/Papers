import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {conv2d, chunk, trim} from './util';

// 본문 예와 같은 첫 화면: 왼쪽 어둡고 오른쪽 밝은 입력 + 세로 모서리 kernel, 창은 두 번째 자리(결과 0, 3).
// stride 1, padding 0 고정(크기 식은 본문 "더 깊이"에 있다).
const N = 5;
const K = 3;
const EDGE = [0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1]; // 한 줄이 0 0 0 1 1인 5줄
const VERT = [-1, 0, 1, -1, 0, 1, -1, 0, 1];
const HORIZ = [-1, -1, -1, 0, 0, 0, 1, 1, 1];
const CS = 44;
const SIZE = N * CS + 4;

export default function Conv2DStep() {
  const [img, setImg] = useState(EDGE);
  const [ker, setKer] = useState(VERT);
  const [step, setStep] = useState(1);

  const {z, out, o} = conv2d(chunk(img, N), chunk(ker, K), 1, 0);
  const total = o * o;
  const st = Math.min(step, total - 1);
  const r = Math.floor(st / o);
  const c = st % o;
  const rowSums = [0, 1, 2].map((i) => [0, 1, 2].map((j) => z[r + i][c + j] * ker[i * K + j]));

  const toggle = (i) => () => setImg(img.map((v, k) => (k === i ? 1 - v : v)));

  return (
    <Viz
      title="3×3 kernel이 5×5 입력 위를 훑는 모습"
      caption="왼쪽 어둡고 오른쪽 밝은 입력에 세로 모서리 kernel을 댄 모습입니다. '다음 자리'를 누르면 창이 한 칸 옮겨 가고 결과 표가 한 칸 채워집니다. 입력 칸을 누르면 0과 1이 바뀝니다. stride는 1, padding은 0으로 고정했습니다."
    >
      <Controls>
        <Btn onClick={() => setStep((st + 1) % total)}>다음 자리</Btn>
        <Btn on={ker.join() === VERT.join()} onClick={() => setKer(VERT)}>세로 모서리</Btn>
        <Btn on={ker.join() === HORIZ.join()} onClick={() => setKer(HORIZ)}>가로 모서리</Btn>
        <Btn onClick={() => setImg(EDGE)}>입력 되돌리기</Btn>
      </Controls>

      <div className={s.two}>
        <div>
          <div className={s.title}>입력 ({N}×{N})</div>
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={s.svg} style={{maxWidth: 320}} role="img" aria-label={`입력 ${N}×${N}에 3×3 창이 ${r + 1}행 ${c + 1}열 자리에 놓인 그림`}>
            {z.map((row, i) =>
              row.map((v, j) => {
                const idx = i * N + j;
                return (
                  <g key={`${i}-${j}`} onClick={toggle(idx)} onKeyDown={(e) => e.key === 'Enter' && toggle(idx)()} role="button" tabIndex={0} aria-label={`입력 ${i + 1}행 ${j + 1}열 ${v}`} style={{cursor: 'pointer'}}>
                    <rect x={2 + j * CS} y={2 + i * CS} width={CS} height={CS} fill={v ? 'color-mix(in srgb, var(--va) 30%, transparent)' : 'none'} stroke="var(--ifm-color-emphasis-400)" />
                    <text x={2 + j * CS + CS / 2} y={2 + i * CS + CS / 2 + 5} textAnchor="middle" className={s.t}>{v}</text>
                  </g>
                );
              }),
            )}
            <rect x={2 + c * CS} y={2 + r * CS} width={K * CS} height={K * CS} fill="color-mix(in srgb, var(--vb) 14%, transparent)" stroke="var(--vb)" strokeWidth={3} pointerEvents="none" />
          </svg>
        </div>
        <div>
          <div className={s.title}>kernel</div>
          <table className={s.grid} style={{maxWidth: 200}}>
            <tbody>
              {[0, 1, 2].map((i) => (
                <tr key={i}>
                  {[0, 1, 2].map((j) => (
                    <td key={j}>{ker[i * K + j]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className={s.title}>결과 ({o}×{o}) — 창이 지나간 칸만 채워집니다</div>
          <table className={s.grid} style={{maxWidth: 260}}>
            <tbody>
              {out.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => {
                    const idx = i * o + j;
                    return (
                      <td key={j} className={idx === st ? s.cellOn : undefined} style={{opacity: idx <= st ? 1 : 0.3}}>{idx <= st ? trim(v) : '·'}</td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Stats>
        <Stat label={`현재 자리 (${r + 1}행 ${c + 1}열)의 값`} value={trim(out[r][c])} tone="good" />
      </Stats>
      <Note>
        줄별 곱의 합: {rowSums.map((row, i) => `${i + 1}번째 줄 ${row.map((t) => trim(t)).join(' + ')} = ${trim(row.reduce((a, b) => a + b, 0))}`).join(' / ')}. 세 줄을 더하면 {trim(out[r][c])}입니다.
      </Note>
    </Viz>
  );
}
