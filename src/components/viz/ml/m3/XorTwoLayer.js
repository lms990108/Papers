import React, {useEffect, useRef, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {makeFrame, clipLine} from './geom';

// 입력 네 점과 정답(XOR). 첫 단계 h1 = [x1+x2-0.5>0], h2 = [x1+x2-1.5>0]가 점을 옮깁니다.
const PTS = [[0, 0], [1, 0], [0, 1], [1, 1]];
const XOR = [0, 1, 1, 0];
const MOVED = PTS.map((p) => [p[0] + p[1] - 0.5 > 0 ? 1 : 0, p[0] + p[1] - 1.5 > 0 ? 1 : 0]);
const DURATION = 1800;
const W = 280;
const H = 250;
const F = makeFrame(W, H, [-0.5, 1.5], [-0.5, 1.5], {l: 34, r: 12, t: 12, b: 34});
const ease = (t) => t * t * (3 - 2 * t);

function Plane({pts, label, lines, xName, yName, merged}) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 360}} role="img" aria-label={label}>
      <line x1={F.X(-0.5)} y1={F.Y(0)} x2={F.X(1.5)} y2={F.Y(0)} stroke="var(--vgrid)" />
      <line x1={F.X(0)} y1={F.Y(-0.5)} x2={F.X(0)} y2={F.Y(1.5)} stroke="var(--vgrid)" />
      {[0, 1].map((v) => (
        <g key={v}>
          <text x={F.X(v)} y={H - 16} textAnchor="middle" className={s.ts}>{v}</text>
          <text x={F.X(-0.5) - 6} y={F.Y(v) + 4} textAnchor="end" className={s.ts}>{v}</text>
        </g>
      ))}
      <text x={F.X(1.5)} y={H - 2} textAnchor="end" className={s.ts}>{xName} →</text>
      <text x={F.X(-0.5) + 4} y={F.Y(1.5) + 8} className={s.ts}>↑ {yName}</text>
      {lines.map((ln) => {
        const seg = clipLine(ln.a, ln.b, ln.c, -0.5, 1.5, -0.5, 1.5);
        return seg ? (
          <g key={ln.name} opacity={ln.op === undefined ? 1 : ln.op}>
            <line x1={F.X(seg[0][0])} y1={F.Y(seg[0][1])} x2={F.X(seg[1][0])} y2={F.Y(seg[1][1])} stroke="var(--ifm-font-color-base)" strokeWidth="2" strokeDasharray={ln.dash ? '5 4' : undefined} />
            <text x={F.X(ln.tx)} y={F.Y(ln.ty)} className={s.ts} textAnchor={ln.anchor || 'start'}>{ln.name}</text>
          </g>
        ) : null;
      })}
      {merged ? <circle cx={F.X(1)} cy={F.Y(0)} r={21} fill="none" stroke="var(--vok)" strokeWidth="2.5" /> : null}
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={F.X(p[0])} cy={F.Y(p[1])} r={13} fill={XOR[i] === 1 ? 'var(--vb)' : 'var(--va)'} stroke="#fff" strokeWidth="1.5" />
          <text x={F.X(p[0])} y={F.Y(p[1]) + 5} textAnchor="middle" className={s.t} style={{fill: '#fff', fontWeight: 700}}>{XOR[i]}</text>
        </g>
      ))}
      {merged ? <text x={F.X(1) + 20} y={F.Y(0) + 38} textAnchor="end" className={s.ts} style={{fill: 'var(--vok)'}}>두 점이 한 점으로</text> : null}
    </svg>
  );
}

export default function XorTwoLayer() {
  const [t, setT] = useState(1);
  const raf = useRef(0);

  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
  }, []);

  const play = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    if (reduce) {
      setT(t < 1 ? 1 : 0);
      return;
    }
    const t0 = performance.now();
    setT(0);
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / DURATION);
      setT(k);
      raf.current = k < 1 ? requestAnimationFrame(tick) : 0;
    };
    raf.current = requestAnimationFrame(tick);
  };

  const k = ease(t);
  const moving = PTS.map((p, i) => [p[0] + (MOVED[i][0] - p[0]) * k, p[1] + (MOVED[i][1] - p[1]) * k]);
  const done = t >= 1;
  const distinct = moving.filter((p, i) => moving.findIndex((q) => Math.abs(q[0] - p[0]) < 0.02 && Math.abs(q[1] - p[1]) < 0.02) === i).length;

  const leftLines = [
    {name: 'h₁ 경계', a: 1, b: 1, c: -0.5, tx: -0.45, ty: 1.12, dash: true},
    {name: 'h₂ 경계', a: 1, b: 1, c: -1.5, tx: 1.15, ty: 0.4, dash: true},
  ];
  const rightLines = [{name: 'h₁−h₂−0.5=0', a: 1, b: -1, c: -0.5, tx: 1.48, ty: 1.22, anchor: 'end', op: Math.max(0, (t - 0.8) / 0.2)}];

  return (
    <Viz
      title="첫 단계가 점을 옮기면 직선 하나로 갈립니다"
      caption="점 안의 숫자와 색이 XOR의 정답입니다(주황 1, 파랑 0). 왼쪽의 점선 두 개가 첫 단계의 단위 h₁(x₁+x₂=0.5), h₂(x₁+x₂=1.5)의 경계이고, 옮기기를 누르면 점이 (x₁, x₂) 자리에서 (h₁, h₂) 자리로 미끄러집니다. 값은 본문과 같습니다."
    >
      <Controls>
        <Btn on={!done} onClick={play}>옮기기 (다시 보기)</Btn>
      </Controls>
      <div className={s.two}>
        <div>
          <div className={s.ts}>입력 평면 (x₁, x₂)</div>
          <Plane pts={PTS} lines={leftLines} xName="x₁" yName="x₂" label="입력 평면의 네 점과 첫 단계 경계 두 개: 대각선의 두 점이 같은 답이라 직선 하나로 못 가름" />
        </div>
        <div>
          <div className={s.ts}>옮긴 평면 (h₁, h₂)와 둘째 단계의 직선</div>
          <Plane pts={moving} lines={rightLines} xName="h₁" yName="h₂" merged={done} label="옮긴 평면의 점과 둘째 단계 직선 h1 - h2 - 0.5 = 0" />
        </div>
      </div>
      <Stats>
        <Stat label="서로 다른 자리의 점" value={`${distinct}개`} tone={done ? 'good' : undefined} />
      </Stats>
      <Note>
        {done
          ? '(1,0)과 (0,1)은 둘 다 답이 1이고 같은 점 (1, 0)으로 모입니다. 옮긴 평면에서 답이 1인 점은 이 한 곳뿐이라 직선 하나로 갈립니다.'
          : '(0,1)이 (1,0) 쪽으로 미끄러지는 것을 보세요. 나머지 점은 제자리입니다.'}
      </Note>
    </Viz>
  );
}
