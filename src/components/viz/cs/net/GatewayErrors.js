import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Box, Arrow} from './common';

export default function GatewayErrors() {
  const rows = [
    ['502', '앱이 죽었거나 이상한 응답', '연결 실패·깨진 응답', 'var(--vbad)', '앱 서버'],
    ['503', '지금은 받을 수 없음', '보낼 서버가 없음', 'var(--vb)', '정상 서버 0대'],
    ['504', '정한 시간 안에 답이 없음', '기다리다 시간 초과', 'var(--vc)', '느린 앱 서버'],
  ];
  return (
    <Viz title="앞단 프록시가 만드는 세 가지 오류" caption="세 경우 모두 클라이언트는 프록시까지는 도착했습니다. 앱 서버가 직접 503을 돌려주기도 합니다.">
      <div>
        <svg viewBox="0 0 600 190" className={s.svg} role="img" aria-label="502는 프록시가 뒤 서버에서 올바른 응답을 못 받은 것, 503은 지금 요청을 받을 서버가 없는 것, 504는 뒤 서버의 응답을 기다리다 시간이 지난 것이다.">
          {rows.map(([code, , mid, c, back], i) => {
            const y = 10 + i * 60;
            return (
              <g key={code}>
                <Box x={8} y={y} w={90} h={40} label="클라이언트" />
                <Arrow id={`gw-back-${i}`} x1={196} y1={y + 20} x2={101} y2={y + 20} color={c} />
                <text x={148} y={y + 13} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: c}}>{code}</text>
                <Box x={200} y={y} w={90} h={40} label="프록시" />
                <Arrow id={`gw-fwd-${i}`} x1={293} y1={y + 20} x2={447} y2={y + 20} color={c} dashed />
                <text x={370} y={y + 13} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{mid}</text>
                <Box x={450} y={y} w={142} h={40} label={back} color={c} />
              </g>
            );
          })}
        </svg>
      </div>
    </Viz>
  );
}
