import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Arrow, LINE} from './common';

export default function RealtimeCompare() {
  const rows = [
    {y: 46, name: '폴링', up: [110, 222, 334, 446], down: [140, 252, 364, 476], note: '계속 다시 물음'},
    {y: 130, name: 'SSE', up: [110], down: [170, 260, 350, 440, 530], note: '한 번 묻고 계속 받음'},
    {y: 214, name: 'WebSocket', up: [110, 250, 310, 470], down: [180, 370, 420, 540], note: '양쪽이 아무 때나 보냄'},
  ];
  return (
    <Viz title="서버의 새 소식을 받는 세 가지 모양" caption="각 줄의 위 선이 클라이언트, 아래 선이 서버이고 왼쪽에서 오른쪽으로 시간이 흐릅니다. 파랑은 클라이언트가, 주황은 서버가 보낸 것입니다.">
      <div>
        <svg viewBox="0 0 600 276" className={s.svg} role="img" aria-label="폴링은 요청과 응답을 반복한다. SSE는 요청 한 번에 서버가 여러 번 보낸다. WebSocket은 양쪽이 아무 때나 보낸다.">
          {rows.map((r) => (
            <g key={r.name}>
              <text x={8} y={r.y - 24} className={s.t} style={{fontWeight: 700}}>{r.name}</text>
              <text x={592} y={r.y - 24} textAnchor="end" className={s.ts}>{r.note}</text>
              <line x1={96} y1={r.y - 14} x2={592} y2={r.y - 14} stroke={LINE} />
              <line x1={96} y1={r.y + 34} x2={592} y2={r.y + 34} stroke={LINE} />
              {r.up.map((x) => (
                <Arrow key={`u${x}`} id={`rt-u-${r.name}-${x}`} x1={x} y1={r.y - 14} x2={x + 20} y2={r.y + 32} color="var(--va)" />
              ))}
              {r.down.map((x) => (
                <Arrow key={`d${x}`} id={`rt-d-${r.name}-${x}`} x1={x} y1={r.y + 34} x2={x + 20} y2={r.y - 12} color="var(--vb)" />
              ))}
            </g>
          ))}
        </svg>
      </div>
    </Viz>
  );
}
