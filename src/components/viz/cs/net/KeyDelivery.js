import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Box, Arrow} from './common';

export default function KeyDelivery() {
  return (
    <Viz title="대칭 키는 열쇠부터 보내야 한다" caption="위에서는 열쇠 자체가 길을 지나가고, 아래에서는 길에 지나가는 것이 공개돼도 되는 값뿐입니다.">
      <div>
        <svg viewBox="0 0 600 222" className={s.svg} role="img" aria-label="대칭 키 방식은 비밀 키를 네트워크로 보내야 해서 엿듣는 사람이 복사할 수 있다. 공개 키 방식은 서버가 공개 키만 보내고 비밀 키는 서버 밖으로 나가지 않는다.">
          <text x={8} y={16} className={s.t} style={{fontWeight: 700}}>대칭 키: 같은 열쇠를 나눠 가져야 함</text>
          <Box x={8} y={30} w={110} h={40} label="클라이언트" sub="비밀 키 K" />
          <Box x={482} y={30} w={110} h={40} label="서버" sub="비밀 키 K 필요" />
          <Arrow id="kd-a" x1={122} y1={50} x2={478} y2={50} color="var(--vbad)" />
          <text x={300} y={42} textAnchor="middle" className={s.t}>K를 보냄</text>
          <Box x={220} y={68} w={160} h={28} label="엿듣는 사람도 K를 가짐" color="var(--vbad)" />
          <text x={8} y={126} className={s.t} style={{fontWeight: 700}}>공개 키: 잠그는 열쇠와 여는 열쇠가 다름</text>
          <Box x={8} y={140} w={110} h={40} label="클라이언트" />
          <Box x={482} y={140} w={110} h={40} label="서버" sub="비밀 키 보관" color="var(--vok)" />
          <Arrow id="kd-b" x1={478} y1={160} x2={122} y2={160} color="var(--vok)" />
          <text x={300} y={152} textAnchor="middle" className={s.t}>공개 키를 보냄</text>
          <Box x={180} y={180} w={240} h={28} label="엿들어도 비밀 키는 못 얻음" color="var(--vok)" />
        </svg>
      </div>
    </Viz>
  );
}
