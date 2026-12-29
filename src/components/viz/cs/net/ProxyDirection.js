import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Box, Arrow} from './common';

export default function ProxyDirection() {
  return (
    <Viz title="누구를 대신하는가" caption="점선 상자는 같은 조직이 관리하는 범위입니다.">
      <div>
        <svg viewBox="0 0 600 286" className={s.svg} role="img" aria-label="정방향 프록시는 사내 클라이언트들을 대신해 바깥 서버로 요청하고, 역방향 프록시는 서버들 앞에서 바깥 클라이언트의 요청을 받아 나눠 준다.">
          <text x={8} y={16} className={s.t} style={{fontWeight: 700}}>정방향 프록시: 클라이언트를 대신함</text>
          <rect x={8} y={28} width={330} height={92} rx={8} fill="none" stroke="var(--vc)" strokeDasharray="5 4" />
          <Box x={20} y={40} w={110} h={30} label="사내 PC" />
          <Box x={20} y={80} w={110} h={30} label="사내 서버" />
          <Box x={214} y={56} w={110} h={38} label="프록시" color="var(--vb)" />
          <Arrow id="pd-1" x1={132} y1={55} x2={211} y2={70} />
          <Arrow id="pd-2" x1={132} y1={95} x2={211} y2={80} />
          <Arrow id="pd-3" x1={327} y1={75} x2={477} y2={75} />
          <Box x={480} y={56} w={112} h={38} label="바깥 API" />
          <text x={8} y={150} className={s.t} style={{fontWeight: 700}}>역방향 프록시: 서버를 대신함</text>
          <rect x={244} y={162} width={348} height={118} rx={8} fill="none" stroke="var(--vc)" strokeDasharray="5 4" />
          <Box x={8} y={202} w={112} h={38} label="클라이언트" />
          <Arrow id="pd-4" x1={123} y1={221} x2={255} y2={221} />
          <Box x={258} y={202} w={110} h={38} label="프록시" color="var(--vb)" />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <Arrow id={`pd-s${i}`} x1={371} y1={221} x2={467} y2={188 + i * 36} />
              <Box x={470} y={173 + i * 36} w={110} h={30} label={`앱 서버 ${i + 1}`} />
            </g>
          ))}
        </svg>
      </div>
    </Viz>
  );
}
