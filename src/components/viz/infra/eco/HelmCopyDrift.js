import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 개발·스테이징·운영에 ingest-api 매니페스트를 복사해 두고 고치다가 어긋난 모습을 보여 주는 정적 그림.
// 행: 원래 환경마다 달라야 하는 값(회색), 고치다 빠뜨려 실수로 달라진 값(빨강), 세 벌이 같은 공통 부분(옅은 색).
// 좌표: viewBox 460 x 322. 왼쪽 90px은 행 이름, 오른쪽 3열이 환경.

const W = 460;
const H = 322;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const DEV = 'var(--va)';
const STG = 'var(--vc)';
const PROD = 'var(--vb)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLS = [
  {key: 'dev', label: '개발', path: 'deploy/dev/', color: DEV},
  {key: 'stg', label: '스테이징', path: 'deploy/staging/', color: STG},
  {key: 'prod', label: '운영', path: 'deploy/prod/', color: PROD},
];

const ROWS = [
  {
    name: 'image tag',
    kind: 'diff',
    vals: ['…:20261216.092613', '…:20261215.180002', '…:20261210.090001'],
    tip: 'image tag: 환경마다 올라간 이미지가 다른 것은 정상입니다. 개발에 먼저 올리고 시험을 거쳐 운영으로 옮기기 때문입니다.',
  },
  {
    name: 'replicas',
    kind: 'diff',
    vals: ['1', '2', '3'],
    tip: 'replicas: 운영은 요청이 많아 파드를 3개 둡니다. 이것도 원래 달라야 하는 값입니다.',
  },
  {
    name: 'AGENT_API',
    kind: 'diff',
    vals: ['개발 agent-api', '스테이징 agent-api', '운영 agent-api'],
    tip: 'AGENT_API: ConfigMap에 적힌 색인 API 주소입니다. 환경마다 부르는 agent-api가 달라 원래 다른 값입니다.',
  },
  {
    name: 'API_TIMEOUT',
    kind: 'drift',
    vals: ['"1800"', '"1800"', '"1200"'],
    bad: 2,
    tip: 'API_TIMEOUT: 큰 첨부 때문에 1200초에서 1800초로 늘리기로 했는데, 개발과 스테이징 파일만 고치고 운영 파일은 빠뜨렸습니다. 운영에서만 같은 장애가 다시 납니다.',
  },
  {
    name: '나머지 약 60줄',
    kind: 'same',
    vals: ['같음', '같음', '같음'],
    tip: '공통 부분: probe, 볼륨, securityContext, Service 같은 약 60줄은 세 파일이 똑같습니다. 이 부분을 고칠 때마다 세 번 고쳐야 하고, 한 번이라도 빠뜨리면 위 API_TIMEOUT처럼 어긋납니다.',
  },
];

const LX = 6;
const C0 = 96;
const CW = 116;
const GAP = 6;
const TOP = 74;
const RH = 38;

export default function HelmCopyDrift() {
  const {tipProps, tipLayer} = useSvgTip();
  const colX = (i) => C0 + i * (CW + GAP);
  const legendY = TOP + ROWS.length * RH + 22;

  return (
    <Viz
      title="매니페스트를 환경마다 복사해 둘 때"
      caption="개발·스테이징·운영에 ingest-api 매니페스트를 복사해 두고 다른 곳만 고친 모습입니다. 회색 칸은 원래 달라야 하는 값이고, 빨간 칸은 공통으로 고쳐야 했는데 운영에서 빠뜨려 실수로 달라진 값입니다. 세 파일을 비교하면 두 종류의 차이가 섞여 나와 어느 것이 실수인지 바로 보이지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 열은 개발, 스테이징, 운영 디렉터리의 매니페스트다. image tag, replicas, AGENT_API 행은 환경마다 다른 값이 정상이다. API_TIMEOUT 행은 개발과 스테이징이 1800인데 운영만 1200으로 남아 빨갛게 표시된다. 맨 아래 나머지 약 60줄은 세 파일이 같다."
        >
          {COLS.map((c, i) => {
            const x = colX(i);
            return (
              <g key={c.key} {...tipProps(`${c.label} 환경: ${c.path} 디렉터리에 Deployment, Service, ConfigMap 매니페스트가 한 벌씩 복사되어 있습니다. 파일 하나가 약 70줄입니다.`)}>
                <rect x={x} y={20} width={CW} height={44} rx={7} fill={tint(c.color, 16)} stroke={c.color} strokeWidth={1.5} pointerEvents="all" />
                <text x={x + CW / 2} y={39} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                  {c.label}
                </text>
                <TipMark x={x + CW / 2} y={39} text={c.label} bold />
                <text x={x + CW / 2} y={55} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                  {c.path}
                </text>
              </g>
            );
          })}

          {ROWS.map((r, ri) => {
            const y = TOP + ri * RH;
            return (
              <g key={r.name}>
                <g {...tipProps(r.tip)}>
                  <rect x={LX} y={y} width={C0 - LX - 4} height={RH - 6} fill="none" pointerEvents="all" />
                  <text x={LX} y={y + RH / 2} className={s.t} style={{fontSize: 12, fontWeight: 600}}>
                    {r.name}
                  </text>
                  <TipMark x={LX} y={y + RH / 2} text={r.name} size={12} anchor="start" />
                </g>
                {r.vals.map((v, ci) => {
                  const x = colX(ci);
                  const isBad = r.kind === 'drift' && r.bad === ci;
                  const isDriftOk = r.kind === 'drift' && r.bad !== ci;
                  const fill = isBad ? tint(BAD, 18) : r.kind === 'same' ? tint(MUTED, 5) : tint(MUTED, 12);
                  const stroke = isBad ? BAD : LINE;
                  return (
                    <g key={ci} {...tipProps(r.tip)}>
                      <rect
                        x={x}
                        y={y}
                        width={CW}
                        height={RH - 6}
                        rx={5}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isBad ? 1.8 : 1}
                        strokeDasharray={r.kind === 'same' ? '3 3' : undefined}
                        pointerEvents="all"
                      />
                      <text
                        x={x + CW / 2}
                        y={y + RH / 2 + 1}
                        textAnchor="middle"
                        className={s.ts}
                        style={{fontSize: 10.5, fill: isBad ? BAD : undefined, fontWeight: isBad || isDriftOk ? 700 : 400}}
                      >
                        {v}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          <g {...tipProps('범례: 회색 칸은 환경마다 달라야 하는 값, 빨간 칸은 고치다 빠뜨려 생긴 차이, 점선 칸은 세 벌이 같은 공통 부분입니다.')}>
            <rect x={LX} y={legendY - 12} width={W - 2 * LX} height={20} fill="none" pointerEvents="all" />
            <rect x={LX + 4} y={legendY - 9} width={14} height={12} rx={3} fill={tint(MUTED, 12)} stroke={LINE} />
            <text x={LX + 24} y={legendY + 1} className={s.ts} style={{fontSize: 11}}>원래 달라야 하는 값</text>
            <rect x={LX + 150} y={legendY - 9} width={14} height={12} rx={3} fill={tint(BAD, 18)} stroke={BAD} />
            <text x={LX + 170} y={legendY + 1} className={s.ts} style={{fontSize: 11}}>빠뜨려서 달라진 값</text>
            <rect x={LX + 296} y={legendY - 9} width={14} height={12} rx={3} fill={tint(MUTED, 5)} stroke={LINE} strokeDasharray="3 3" />
            <text x={LX + 316} y={legendY + 1} className={s.ts} style={{fontSize: 11}}>세 벌이 같은 부분</text>
          </g>
          <text x={W / 2} y={H - 8} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: BAD}}>
            공통 부분을 고칠 때마다 세 번, 한 번 빠뜨리면 조용히 어긋남
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
