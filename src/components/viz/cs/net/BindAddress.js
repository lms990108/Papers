import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Box, Arrow} from './common';

export default function BindAddress() {
  const panel = (y, bind, ok) => {
    const c = ok ? 'var(--vok)' : 'var(--vbad)';
    return (
      <g>
        <text x={8} y={y + 14} className={s.t} style={{fontWeight: 700}}>{`앱이 ${bind}:8000 에서 들을 때`}</text>
        <Box x={8} y={y + 40} w={130} h={44} label="호스트의 curl" sub="localhost:8000" />
        <rect x={214} y={y + 24} width={378} height={90} rx={8} fill="none" stroke="var(--vc)" strokeDasharray="5 4" />
        <text x={226} y={y + 40} className={s.ts}>컨테이너 (자기만의 네트워크 공간)</text>
        <Box x={232} y={y + 50} w={110} h={46} label="eth0" sub="172.17.0.2" color="var(--va)" />
        <Box x={456} y={y + 50} w={120} h={46} label="loopback" sub="127.0.0.1" />
        <Arrow id={`bind-in-${ok}`} x1={140} y1={y + 70} x2={229} y2={y + 70} color={c} />
        <Box x={ok ? 232 : 456} y={y + 122} w={ok ? 110 : 120} h={28} label="앱이 여기서 들음" color={c} />
        <text x={ok ? 356 : 214} y={y + 141} className={s.t} style={{fontWeight: 700, fill: c}}>
          {ok ? '요청이 앱에 도착' : 'eth0에는 듣는 앱이 없음 → 실패'}
        </text>
      </g>
    );
  };
  return (
    <Viz title="포트를 열었는데 접속이 안 되는 이유" caption="docker run -p 8000:8000 은 호스트의 8000을 컨테이너의 eth0 주소로 넘깁니다. 컨테이너의 127.0.0.1로는 넘기지 않습니다.">
      <div>
        <svg viewBox="0 0 600 322" className={s.svg} role="img" aria-label="호스트에서 온 요청은 컨테이너의 eth0 주소로 들어간다. 앱이 127.0.0.1에서만 들으면 실패하고 0.0.0.0에서 들으면 eth0로 온 요청도 받는다.">
          {panel(2, '127.0.0.1', false)}
          {panel(166, '0.0.0.0', true)}
        </svg>
      </div>
    </Viz>
  );
}
