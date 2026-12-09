import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {conv2d, chunk, trim} from './util';

// 본문 예와 같은 첫 화면: 2번째 열이 밝은 세로 획 입력 A + 가운데 열이 1인 도장, 창은 맨 왼쪽 위 자리(결과 3).
// 입력 B는 A의 획을 두 칸 옮긴 4번째 열. 같은 도장으로 훑으면 큰 값의 자리가 두 칸 옮겨 간다(동변).
// stride 1, padding 0 고정(크기 식은 본문 "더 깊이"에 있다).
const N = 5;
const K = 3;
const strokeAt = (col) => Array.from({length: N * N}, (_, i) => (i % N === col ? 1 : 0));
const IMG_A = strokeAt(1); // 세로 획이 2번째 열
const IMG_B = strokeAt(3); // 두 칸 옮겨 4번째 열
const VERT = [0, 1, 0, 0, 1, 0, 0, 1, 0]; // 가운데 열이 1
const HORIZ = [0, 0, 0, 1, 1, 1, 0, 0, 0]; // 가운데 행이 1
const CS = 44;
const SIZE = N * CS + 4;

export default function Conv2DStep() {
  const [img, setImg] = useState(IMG_A);
  const [ker, setKer] = useState(VERT);
  const [step, setStep] = useState(0);

  const {z, out, o} = conv2d(chunk(img, N), chunk(ker, K), 1, 0);
  const total = o * o;
  const st = Math.min(step, total - 1);
  const r = Math.floor(st / o);
  const c = st % o;
  const rowTerms = [0, 1, 2].map((i) => [0, 1, 2].map((j) => ({x: z[r + i][c + j], k: ker[i * K + j]})));

  const toggle = (i) => () => setImg(img.map((v, k) => (k === i ? 1 - v : v)));

  // hover 풀이: SVG 칸은 tipProps를 그대로, HTML 칸은 점선 밑줄을 더해 설명이 있음을 보인다.
  const {tipProps, tipLayer} = useSvgTip();
  const htmlTip = (text, style) => {
    const tp = tipProps(text);
    return {...tp, style: {...tp.style, textDecoration: 'underline dotted', textUnderlineOffset: 3, ...style}};
  };

  return (
    <Viz
      title="3×3 kernel이 5×5 입력 위를 훑는 모습"
      caption="세로 획 입력 A에 가운데 열이 1인 도장을 댄 모습입니다. '다음 자리'를 누르면 창이 한 칸 옮겨 가고 결과 표가 한 칸 채워집니다. 입력을 B(획을 두 칸 옮긴 것)로 바꿔 끝까지 훑으면 큰 값이 두 칸 옮겨 간 자리에 나타납니다. 입력 칸을 누르면 0과 1이 바뀌고, stride는 1, padding은 0으로 고정했습니다."
    >
      <Controls>
        <Btn onClick={() => setStep((st + 1) % total)}>다음 자리</Btn>
        <Btn on={img.join() === IMG_A.join()} onClick={() => setImg(IMG_A)}>입력 A</Btn>
        <Btn on={img.join() === IMG_B.join()} onClick={() => setImg(IMG_B)}>입력 B (두 칸 옮김)</Btn>
        <Btn on={ker.join() === VERT.join()} onClick={() => setKer(VERT)}>도장: 세로 획</Btn>
        <Btn on={ker.join() === HORIZ.join()} onClick={() => setKer(HORIZ)}>도장: 가로 획</Btn>
      </Controls>

      <div className={s.tipWrap}>
      <div className={s.two}>
        <div>
          <div className={s.title}><span {...htmlTip('숫자표로 본 이미지입니다. 0은 어두운 칸, 1은 밝은 칸입니다. 칸을 누르면 0과 1이 바뀝니다.')}>입력 ({N}×{N})</span></div>
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={s.svg} style={{maxWidth: 320}} role="img" aria-label={`입력 ${N}×${N}에 3×3 창이 ${r + 1}행 ${c + 1}열 자리에 놓인 그림`}>
            {z.map((row, i) =>
              row.map((v, j) => {
                const idx = i * N + j;
                const inWin = i >= r && i < r + K && j >= c && j < c + K;
                const tipText = inWin
                  ? `창 안의 칸입니다. 이 칸의 값 ${v}에 kernel의 같은 위치 값 ${trim(ker[(i - r) * K + (j - c)])}을 곱합니다.`
                  : '창 밖의 칸입니다. 이번 자리의 계산에는 쓰이지 않습니다.';
                return (
                  <g key={`${i}-${j}`} {...tipProps(tipText)} onClick={toggle(idx)} onKeyDown={(e) => e.key === 'Enter' && toggle(idx)()} role="button" tabIndex={0} aria-label={`입력 ${i + 1}행 ${j + 1}열 ${v}`} style={{cursor: 'pointer'}}>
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
          <div className={s.title}><span {...htmlTip('입력 위에 대 보는 작은 도장입니다. 숫자 9개를 창 안 같은 위치의 입력 값에 곱해서 더합니다. 1인 칸의 입력만 더해지고 0인 칸의 입력은 버려집니다.')}>kernel</span></div>
          <table className={s.grid} style={{maxWidth: 200}}>
            <tbody>
              {[0, 1, 2].map((i) => (
                <tr key={i}>
                  {[0, 1, 2].map((j) => (
                    <td key={j} {...htmlTip(`kernel의 ${i + 1}행 ${j + 1}열 값 ${trim(ker[i * K + j])}입니다. 창 안 ${i + 1}행 ${j + 1}열 칸의 입력에 곱합니다.`, {textDecoration: 'none'})}>{ker[i * K + j]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className={s.title}><span {...htmlTip('창을 놓은 자리마다 곱해서 더한 값을 적은 표(feature map)입니다. 5칸 위에 3칸 창이 놓일 자리는 3곳이라 가로세로 3×3입니다.')}>결과 ({o}×{o})</span> — 창이 지나간 칸만 채워집니다</div>
          <table className={s.grid} style={{maxWidth: 260}}>
            <tbody>
              {out.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => {
                    const idx = i * o + j;
                    return (
                      <td key={j} className={idx === st ? s.cellOn : undefined} {...htmlTip(idx <= st ? `창을 ${i + 1}행 ${j + 1}열 자리에 놓았을 때의 값 ${trim(v)}입니다. 곱한 9개를 모두 더한 결과입니다.` : '아직 창이 가 보지 않은 자리입니다. 다음 자리 버튼을 누르면 채워집니다.', {textDecoration: 'none', opacity: idx <= st ? 1 : 0.3})}>{idx <= st ? trim(v) : '·'}</td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {tipLayer}
      </div>

      <Stats>
        <Stat label={`현재 자리 (${r + 1}행 ${c + 1}열)의 값`} value={trim(out[r][c])} tone="good" />
      </Stats>
      <Note>
        줄별 곱의 합: {rowTerms.map((row, i) => `${i + 1}번째 줄 ${row.map((t) => `${trim(t.x)}×${trim(t.k)}`).join(' + ')} = ${trim(row.reduce((a, t) => a + t.x * t.k, 0))}`).join(' / ')}. 세 줄을 더하면 {trim(out[r][c])}입니다.
      </Note>
    </Viz>
  );
}
