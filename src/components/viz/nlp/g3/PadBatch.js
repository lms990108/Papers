import React, {useState} from 'react';
import {Viz, Controls, Slider, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';

const BATCH = [
  ['날씨', '좋다'],
  ['오늘', '날씨', '정말', '좋다'],
];

// 좁은 화면에서 표가 넘치지 않게 칸 여백을 줄입니다.
const CELL = {padding: '3px 4px'};
const DOTTED = {textDecoration: 'underline dotted', textUnderlineOffset: 3};

// hover 설명
const TIP_SENT_HEAD = '묶음 안의 문장 번호입니다. 문장 1은 "날씨 좋다"(token 2개), 문장 2는 "오늘 날씨 정말 좋다"(token 4개)입니다.';
const TIP_MASK_HEAD = '칸마다 실제 단어면 1, 빈 칸이면 0으로 적은 목록입니다. 0인 칸은 오차와 어텐션 계산에서 뺍니다.';
const tipPos = (i) => `${i + 1}번째 칸입니다. 한 줄의 칸 수는 최대 길이와 같습니다.`;
const tipSent = (k) => (k === 0 ? '문장 1 "날씨 좋다"입니다.' : '문장 2 "오늘 날씨 정말 좋다"입니다.');
const tipTok = (w) => `"${w}": 실제 token입니다. 마스크는 1입니다.`;
const TIP_PAD = '빈 칸(pad)입니다. 실제 단어가 아니라 길이를 맞추려고 채운 칸이고, 마스크는 0입니다.';
const tipMask = (mask) => `마스크 ${mask}: 칸마다 실제 token이면 1, 빈 칸이면 0입니다.`;

export default function PadBatch() {
  const [maxLen, setMaxLen] = useState(4);
  const [front, setFront] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();
  // tipProps가 돌려주는 style(cursor)과 칸 스타일을 합친다.
  const tp = (text, extra) => {
    const p = tipProps(text);
    return {...p, style: {...CELL, ...p.style, ...extra}};
  };

  const rows = BATCH.map((toks) => {
    const kept = toks.slice(0, maxLen);
    const cut = toks.slice(maxLen);
    const pads = Math.max(0, maxLen - kept.length);
    const cells = front
      ? Array(pads).fill(null).concat(kept)
      : kept.concat(Array(pads).fill(null));
    return {cells, cut, kept: kept.length, pads};
  });
  const total = maxLen * BATCH.length;
  const padN = rows.reduce((acc, r) => acc + r.pads, 0);
  const cutN = rows.reduce((acc, r) => acc + r.cut.length, 0);
  const longest = Math.max(...BATCH.map((b) => b.length));
  const cutText = rows.map((r, k) => (r.cut.length ? `문장 ${k + 1}에서 ${r.cut.join(' ')}` : null)).filter(Boolean).join(', ');

  return (
    <Viz
      title="길이가 다른 문장을 한 묶음으로"
      caption="최대 길이를 바꾸면 짧은 문장은 빈 칸(0)으로 채워지고, 긴 문장은 앞쪽 token만 남고 잘립니다. 0은 번호가 아니라 빈 칸이라는 표시입니다. 마스크는 칸마다 실제 단어면 1, 빈 칸이면 0으로 적은 목록입니다. 밑줄은 마지막 실제 단어입니다."
    >
      <Controls>
        <Slider label="최대 길이" min={1} max={6} value={maxLen} onChange={setMaxLen} />
        <Btn on={maxLen === longest} onClick={() => setMaxLen(longest)}>가장 긴 문장에 맞추기</Btn>
        <Btn on={!front} onClick={() => setFront(false)}>뒤에 붙이기</Btn>
        <Btn on={front} onClick={() => setFront(true)}>앞에 붙이기</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div style={{overflowX: 'auto'}}>
        <table className={s.grid}>
          <thead>
            <tr>
              <th {...tp(TIP_SENT_HEAD, DOTTED)}>문장</th>
              {Array.from({length: maxLen}, (_, i) => (
                <th key={i} {...tp(tipPos(i))}>{i + 1}</th>
              ))}
              <th {...tp(TIP_MASK_HEAD, DOTTED)}>마스크</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, k) => {
              const lastReal = front ? maxLen - 1 : r.kept - 1;
              return (
                <tr key={k}>
                  <td {...tp(tipSent(k))}>{k + 1}</td>
                  {r.cells.map((c, i) => (
                    <td
                      key={i}
                      className={c === null ? s.cellOn : undefined}
                      {...tp(c === null ? TIP_PAD : tipTok(c), {textDecoration: i === lastReal && c !== null ? 'underline' : undefined})}
                    >
                      {c === null ? '0' : c}
                    </td>
                  ))}
                  <td {...tp(tipMask(r.cells.map((c) => (c === null ? 0 : 1)).join(' ')), {whiteSpace: 'nowrap'})}>{r.cells.map((c) => (c === null ? 0 : 1)).join(' ')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="빈 칸 (전체 칸 중)" value={`${padN} / ${total}`} tone={padN > 0 ? 'bad' : 'good'} />
        <Stat label="잘린 token" value={cutN} tone={cutN > 0 ? 'bad' : 'good'} />
      </Stats>
      <Note>
        {maxLen < longest
          ? '최대 길이가 가장 긴 문장보다 짧으면 잘리는 token이 생깁니다. 잘린 뒤의 단어는 그 학습 단계에 없습니다.'
          : maxLen === longest
          ? '가장 긴 문장에 맞추면 아무것도 잘리지 않고 짧은 문장에만 빈 칸이 붙습니다.'
          : '최대 길이를 가장 긴 문장보다 크게 잡으면 잘리는 것 없이 빈 칸만 늘어납니다.'}
        {cutText ? ` (잘린 token: ${cutText})` : ''}
        {front ? ' 앞에 붙이면 모든 문장의 마지막 실제 단어가 같은 칸에 놓입니다.' : ''}
      </Note>
    </Viz>
  );
}
