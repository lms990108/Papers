import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 과정 그림(정적). docs-v1 shard 하나를 사흘 동안 스냅샷으로 뜨는 모습.
// 위: 날마다 shard 안의 segment 목록과 그날 새로 올리는 양.
// 아래: 저장소(rag-backup)에 쌓인 segment 파일과, 각 스냅샷이 어느 파일을 가리키는지.
// 색: 그날 새로 올린 파일은 주황, 이미 저장소에 있던 파일은 파랑, merge로 버려진 segment는 회색 빗금.
// 크기는 설명용 값(GB).

const W = 460;
const H = 410;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SEG = {
  A: 3,
  B: 2,
  C: 1,
  D: 0.4,
  E: 1.3,
  F: 0.3,
};

const DAYS = [
  {
    label: '1일차 S1',
    segs: ['A', 'B', 'C'],
    fresh: ['A', 'B', 'C'],
    dropped: [],
    up: '6.0GB',
    note: '저장소가 비어 있어 전부 올림',
  },
  {
    label: '2일차 S2',
    segs: ['A', 'B', 'C', 'D'],
    fresh: ['D'],
    dropped: [],
    up: '0.4GB',
    note: '수정 문서가 든 새 segment D만',
  },
  {
    label: '3일차 S3',
    segs: ['A', 'B', 'E', 'F'],
    fresh: ['E', 'F'],
    dropped: ['C', 'D'],
    up: '1.6GB',
    note: 'merge가 C+D → E, 새 F',
  },
];

const PX_PER_GB = 26;
const ROW_X = 92;
const ROW_Y0 = 40;
const ROW_STEP = 62;
const ROW_H = 26;

const REPO = ['A', 'B', 'C', 'D', 'E', 'F'];
const REPO_DAY = {A: 1, B: 1, C: 1, D: 2, E: 3, F: 3};
const REPO_X0 = 20;
const REPO_Y = 268;
const REPO_W = 66;
const REPO_GAP = 4;

export default function LifecycleSnapshotIncremental() {
  const {tipProps, tipLayer} = useSvgTip();
  const blue = 'var(--va)';
  const orange = 'var(--vb)';

  const repoX = (k) => REPO_X0 + REPO.indexOf(k) * (REPO_W + REPO_GAP);
  const refY = (i) => 330 + i * 22;

  return (
    <Viz
      title="스냅샷 세 번, 올리는 양은 6GB → 0.4GB → 1.6GB"
      caption="위: 날마다 shard에 있는 segment와 그날 저장소에 새로 올리는 양입니다. 주황은 그날 새로 올린 파일, 파랑은 이미 저장소에 있어 목록에만 적은 파일, 회색 빗금은 merge로 shard에서 버려진 segment입니다. 아래: 저장소에 쌓인 파일과 스냅샷마다 가리키는 파일입니다. 크기는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="1일차 shard에 segment A 3GB, B 2GB, C 1GB가 있고 6GB를 모두 올린다. 2일차에는 새 segment D 0.4GB만 올린다. 3일차에는 merge가 C와 D를 합쳐 E 1.3GB를 만들고 새 segment F 0.3GB가 생겨 E와 F 1.6GB를 올린다. 저장소에는 A부터 F까지 여섯 파일이 있고, S1은 A B C, S2는 A B C D, S3는 A B E F를 가리킨다."
        >
          <defs>
            <pattern id="lssi-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={tint(MUTED, 10)} />
              <line x1="0" y1="0" x2="0" y2="6" stroke={MUTED} strokeWidth="1.4" strokeOpacity="0.55" />
            </pattern>
          </defs>

          <text x={20} y={22} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            shard 안의 segment
          </text>
          <text x={W - 20} y={22} textAnchor="end" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            새로 올림
          </text>

          {DAYS.map((d, i) => {
            const y = ROW_Y0 + i * ROW_STEP;
            let x = ROW_X;
            return (
              <g key={d.label}>
                <text x={20} y={y + 17} className={s.ts} style={{fontSize: 11, fontWeight: 600}}>
                  {d.label}
                </text>
                {d.segs.map((k) => {
                  const w = Math.max(SEG[k] * PX_PER_GB, 22);
                  const isNew = d.fresh.includes(k);
                  const c = isNew ? orange : blue;
                  const tip = isNew
                    ? `segment ${k} (${SEG[k]}GB): 저장소에 아직 없어 이번 스냅샷에서 새로 올립니다.`
                    : `segment ${k} (${SEG[k]}GB): 앞선 스냅샷이 이미 올렸습니다. segment는 고쳐 쓰지 않으므로 같은 파일이고, 이번 스냅샷은 목록에 이름만 적습니다.`;
                  const el = (
                    <g key={k} {...tipProps(tip)}>
                      <rect x={x} y={y} width={w - 2} height={ROW_H} rx={4} fill={tint(c, 24)} stroke={c} strokeWidth={1.3} pointerEvents="all" />
                      <text x={x + (w - 2) / 2} y={y + 17} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
                        {k}
                      </text>
                    </g>
                  );
                  x += w;
                  return el;
                })}
                {d.dropped.map((k) => {
                  const w = Math.max(SEG[k] * PX_PER_GB, 18);
                  const el = (
                    <g key={`drop-${k}`} {...tipProps(`segment ${k}: merge가 E에 합쳐 넣고 shard에서 버렸습니다. 저장소에는 S1, S2가 쓰고 있어 남아 있습니다.`)}>
                      <rect x={x + 4} y={y} width={w - 2} height={ROW_H} rx={4} fill="url(#lssi-hatch)" stroke={MUTED} strokeDasharray="3 2" pointerEvents="all" />
                      <text x={x + 4 + (w - 2) / 2} y={y + 17} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: MUTED}}>
                        {k}
                      </text>
                    </g>
                  );
                  x += w + 4;
                  return el;
                })}
                <g {...tipProps(`${d.label}: ${d.note}. 이번에 저장소로 보낸 양은 ${d.up}입니다.`)}>
                  <rect x={W - 92} y={y} width={72} height={ROW_H} fill="none" pointerEvents="all" />
                  <text x={W - 20} y={y + 17} textAnchor="end" className={s.t} style={{fontSize: 13, fontWeight: 700, fill: orange}}>
                    {d.up}
                  </text>
                  <TipMark x={W - 20} y={y + 17} text={d.up} size={13} bold anchor="end" dy={3} />
                </g>
                <text x={ROW_X} y={y + ROW_H + 14} className={s.ts} style={{fontSize: 10}}>
                  {d.note}
                </text>
              </g>
            );
          })}

          <line x1={20} y1={236} x2={W - 20} y2={236} stroke={MUTED} strokeOpacity={0.4} strokeDasharray="4 4" />

          <text x={20} y={256} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            저장소 rag-backup에 있는 파일
          </text>
          {REPO.map((k) => {
            const day = REPO_DAY[k];
            const x = repoX(k);
            return (
              <g key={k} {...tipProps(`파일 ${k} (${SEG[k]}GB): ${day}일차 스냅샷이 올렸습니다. 이 파일을 가리키는 스냅샷이 하나라도 남아 있으면 지워지지 않습니다.`)}>
                <rect x={x} y={REPO_Y} width={REPO_W} height={34} rx={5} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.1} pointerEvents="all" />
                <text x={x + REPO_W / 2} y={REPO_Y + 15} textAnchor="middle" className={s.ts} style={{fontSize: 11, fontWeight: 700}}>
                  {k}
                </text>
                <text x={x + REPO_W / 2} y={REPO_Y + 28} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
                  {`${SEG[k]}GB · ${day}일차`}
                </text>
              </g>
            );
          })}

          {DAYS.map((d, i) => {
            const y = refY(i);
            return (
              <g key={`ref-${d.label}`}>
                <g {...tipProps(`${d.label.split(' ')[1]}이 가리키는 파일: ${d.segs.join(', ')}. 이 목록만 있으면 그날의 shard를 통째로 되살릴 수 있습니다. 다른 스냅샷이 없어도 됩니다.`)}>
                  <rect x={0} y={y - 13} width={REPO_X0 + 6 * (REPO_W + REPO_GAP)} height={18} fill="none" pointerEvents="all" />
                </g>
                {d.segs.map((k) => (
                  <circle key={k} cx={repoX(k) + REPO_W / 2} cy={y - 4} r={5} fill={tint(blue, 45)} stroke={blue} strokeWidth={1.2} pointerEvents="none" />
                ))}
                <text x={W - 20} y={y} textAnchor="end" className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
                  {d.label.split(' ')[1]}
                </text>
              </g>
            );
          })}
          <text x={20} y={H - 4} className={s.ts} style={{fontSize: 10}}>
            점 = 그 스냅샷이 쓰는 파일. S1을 지워도 S2·S3가 쓰는 A·B·C·D는 남음
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
