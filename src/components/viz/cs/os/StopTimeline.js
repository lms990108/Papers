import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 유예 30초. 위: 8초에 정리하고 끝남. 아래: 끝내지 못해 30초에 SIGKILL.
// viewBox 600 x 190. 0~30초를 x 110~500에 그린다(1초 = 13).

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const X = (t) => 110 + t * 13;

export default function StopTimeline() {
  return (
    <Viz title="종료 요청부터 강제 종료까지" caption="쿠버네티스 기본 유예 30초의 예입니다. docker stop의 기본 유예는 10초입니다.">
      <div>
        <svg viewBox="0 0 600 190" className={s.svg} role="img" aria-label="SIGTERM을 받은 앱이 8초 동안 정리하고 종료 코드 0으로 끝나는 경우와, 30초 안에 끝내지 못해 SIGKILL을 받고 종료 코드 137로 끝나는 경우.">
          <text x={X(0)} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>SIGTERM</text>
          <text x={X(30)} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>30초</text>
          <line x1={X(0)} y1={24} x2={X(0)} y2={162} stroke="var(--vb)" strokeWidth={1.5} />
          <line x1={X(30)} y1={24} x2={X(30)} y2={162} stroke="var(--vbad)" strokeDasharray="5 4" />
          <text x={8} y={58} className={s.t} style={{fontWeight: 700}}>정리함</text>
          <rect x={X(0)} y={40} width={X(8) - X(0)} height={28} rx={4} fill={tint('var(--vok)', 24)} stroke="var(--vok)" />
          <text x={(X(0) + X(8)) / 2} y={58.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>8초 정리</text>
          <text x={X(8) + 10} y={58.5} className={s.t} style={{fill: 'var(--vok)', fontWeight: 700}}>스스로 종료, 코드 0</text>
          <text x={8} y={128} className={s.t} style={{fontWeight: 700}}>못 끝냄</text>
          <rect x={X(0)} y={110} width={X(30) - X(0)} height={28} rx={4} fill={tint('var(--vb)', 20)} stroke="var(--vb)" />
          <text x={(X(0) + X(30)) / 2} y={128.5} textAnchor="middle" className={s.t} style={{fontSize: 12}}>아직 처리 중 (또는 SIGTERM 무시)</text>
          <text x={X(30)} y={182} textAnchor="middle" className={s.t} style={{fill: 'var(--vbad)', fontWeight: 700}}>SIGKILL, 코드 137</text>
        </svg>
      </div>
    </Viz>
  );
}
