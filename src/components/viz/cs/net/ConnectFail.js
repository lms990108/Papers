import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Arrow, LINE} from './common';

export default function ConnectFail() {
  const cols = [
    {x: 8, title: '연결 성공', color: 'var(--vok)', msgs: [[1, 'SYN'], [-1, 'SYN-ACK'], [1, 'ACK']], end: '바로 데이터를 보냄'},
    {x: 208, title: '연결 거부', color: 'var(--vb)', msgs: [[1, 'SYN'], [-1, 'RST']], end: '바로 실패함'},
    {x: 408, title: '타임아웃', color: 'var(--vbad)', msgs: [[1, 'SYN'], [1, 'SYN 재전송'], [1, 'SYN 재전송']], end: '답이 없어 계속 기다림'},
  ];
  return (
    <Viz title="연결을 열 때 돌아오는 세 가지 결과" caption="왼쪽 세로선이 클라이언트, 오른쪽이 서버입니다. RST는 '그 연결은 받지 않는다'는 거절 표시입니다.">
      <div>
        <svg viewBox="0 0 600 220" className={s.svg} role="img" aria-label="성공하면 SYN, SYN-ACK, ACK가 오간다. 거부는 서버가 RST를 바로 돌려준다. 타임아웃은 클라이언트가 SYN을 다시 보내도 답이 없다.">
          {cols.map((c, i) => (
            <g key={c.title}>
              <text x={c.x + 92} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: c.color}}>{c.title}</text>
              <line x1={c.x + 24} y1={32} x2={c.x + 24} y2={180} stroke={LINE} />
              <line x1={c.x + 160} y1={32} x2={c.x + 160} y2={180} stroke={LINE} />
              {c.msgs.map(([dir, label], j) => {
                const y = 62 + j * 42;
                const lost = i === 2;
                return (
                  <g key={j}>
                    <text x={c.x + 92} y={y - 7} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{label}</text>
                    <Arrow id={`cf-${i}-${j}`} x1={dir > 0 ? c.x + 27 : c.x + 157} y1={y} x2={dir > 0 ? (lost ? c.x + 128 : c.x + 157) : c.x + 27} y2={y} color={c.color} dashed={lost} />
                    {lost ? <text x={c.x + 140} y={y + 5} textAnchor="middle" className={s.t} style={{fill: c.color}}>×</text> : null}
                  </g>
                );
              })}
              <text x={c.x + 92} y={204} textAnchor="middle" className={s.ts}>{c.end}</text>
            </g>
          ))}
        </svg>
      </div>
    </Viz>
  );
}
