import React from 'react';
import {Viz, styles as s} from '../../Viz';

// exec form은 앱이 PID 1이라 SIGTERM을 직접 받고, 셸이 PID 1이면 자식인 앱에 전달되지 않는다.
// 시간과 종료 코드는 nginx:alpine 기반 시험 이미지에서 docker stop -t 10으로 잰 값.
// 좌표: viewBox 600 x 300.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, label, color}) {
  return (
    <g>
      <rect x={x} y={y} width={200} height={32} rx={6} fill={color ? tint(color, 18) : SURF} stroke={color || LINE} strokeWidth={color ? 1.8 : 1} />
      <text x={x + 100} y={y + 21} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{label}</text>
    </g>
  );
}

export default function DockerExecShellSignal() {
  return (
    <Viz title="docker stop의 SIGTERM은 PID 1에 갑니다">
      <div>
        <svg viewBox="0 0 600 300" className={s.svg} role="img" aria-label="왼쪽 exec form은 app.sh가 PID 1이라 SIGTERM을 받고 0.21초에 종료 코드 0으로 끝난다. 오른쪽 shell form은 sh가 PID 1이고 app.sh는 자식이라 SIGTERM이 전달되지 않아 10.11초 뒤 SIGKILL로 종료 코드 137이 된다.">
          <defs>
            <marker id="docker-signal-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--vb)" />
            </marker>
          </defs>
          {[8, 306].map((x) => <rect key={x} x={x} y={8} width={286} height={284} rx={8} fill="none" stroke={LINE} />)}

          <text x={151} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>exec form</text>
          <text x={151} y={52} textAnchor="middle" className={s.ts}>CMD ["/app.sh"]</text>
          <text x={151} y={84} textAnchor="middle" className={s.ts}>docker stop</text>
          <line x1={151} y1={90} x2={151} y2={128} stroke="var(--vb)" strokeWidth={2} markerEnd="url(#docker-signal-arrow)" />
          <text x={159} y={113} className={s.ts}>SIGTERM</text>
          <Box x={51} y={130} label="PID 1: app.sh" color="var(--vok)" />
          <text x={151} y={184} textAnchor="middle" className={s.ts}>받아서 정리하고 끝냄</text>
          <text x={151} y={262} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: 'var(--vok)'}}>0.21초, 종료 코드 0</text>

          <text x={449} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>shell form</text>
          <text x={449} y={52} textAnchor="middle" className={s.ts}>CMD /app.sh; echo "끝"</text>
          <text x={449} y={84} textAnchor="middle" className={s.ts}>docker stop</text>
          <line x1={449} y1={90} x2={449} y2={128} stroke="var(--vb)" strokeWidth={2} markerEnd="url(#docker-signal-arrow)" />
          <text x={457} y={113} className={s.ts}>SIGTERM</text>
          <Box x={349} y={130} label="PID 1: /bin/sh -c" color="var(--vb)" />
          <line x1={449} y1={162} x2={449} y2={208} stroke={LINE} strokeWidth={2} strokeDasharray="5 4" />
          <text x={449} y={191} textAnchor="middle" className={s.t} style={{fontSize: 16, fontWeight: 700, fill: 'var(--vbad)'}}>✕</text>
          <text x={461} y={190} className={s.ts}>전달 안 됨</text>
          <Box x={349} y={208} label="자식: app.sh" />
          <text x={449} y={262} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: 'var(--vbad)'}}>10.11초, 종료 코드 137</text>
          <text x={449} y={280} textAnchor="middle" className={s.ts}>10초 뒤 SIGKILL</text>
        </svg>
      </div>
    </Viz>
  );
}
