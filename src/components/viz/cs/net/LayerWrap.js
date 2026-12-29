import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Box} from './common';

// 보내는 쪽에서 계층을 내려갈 때마다 앞에 header가 하나씩 붙는다.
export default function LayerWrap() {
  const rows = [
    ['응용 계층', []],
    ['전송 계층', [['TCP header', '포트 443', 'var(--vb)']]],
    ['인터넷 계층', [['IP header', '목적지 IP', 'var(--vc)'], ['TCP header', '포트 443', 'var(--vb)']]],
    ['링크 계층', [['링크 header', '다음 장비', 'var(--vok)'], ['IP header', '목적지 IP', 'var(--vc)'], ['TCP header', '포트 443', 'var(--vb)']]],
  ];
  return (
    <Viz title="계층을 내려가며 붙는 header" caption="받는 쪽은 아래 계층부터 header를 하나씩 떼어 읽고 위로 올려 보냅니다.">
      <div>
        <svg viewBox="0 0 600 236" className={s.svg} role="img" aria-label="HTTP 요청이 전송 계층에서 TCP header, 인터넷 계층에서 IP header, 링크 계층에서 링크 header를 차례로 앞에 붙여 나간다.">
          {rows.map(([name, heads], i) => {
            const y = 8 + i * 58;
            return (
              <g key={name}>
                <text x={8} y={y + 25} className={s.t} style={{fontWeight: 700}}>{name}</text>
                {heads.map(([h, sub, c], j) => (
                  <Box key={h} x={392 - (heads.length - j) * 96} y={y} w={92} h={40} label={h} sub={sub} color={c} />
                ))}
                <Box x={392} y={y} w={200} h={40} label="GET /docs HTTP/1.1" sub="앱이 만든 내용" color="var(--va)" />
                {i < 3 ? <text x={492} y={y + 54} textAnchor="middle" className={s.ts}>↓</text> : null}
              </g>
            );
          })}
        </svg>
      </div>
    </Viz>
  );
}
