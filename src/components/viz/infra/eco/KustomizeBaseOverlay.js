import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 위: 환경마다 매니페스트를 통째로 복사한 세 벌(줄 막대로 표현, 다른 줄만 색칠, 운영의 빠뜨린 줄은 빨강).
// 아래: base 한 벌 + 차이만 적은 overlay 세 개 → kubectl apply -k.
// 색: 개발 파랑(--va), 스테이징 보라(--vc), 운영 주황(--vb). 좌표: viewBox 460 x 470.

const W = 460;
const H = 470;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const DEV = 'var(--va)';
const STG = 'var(--vc)';
const PROD = 'var(--vb)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ENVS = [
  {key: 'dev', label: '개발', color: DEV, over: ['images: tag …101500'], diffRows: [1, 5, 6], badRow: -1},
  {key: 'stg', label: '스테이징', color: STG, over: ['images: tag …092613', 'replicas: 2'], diffRows: [1, 3, 5, 6], badRow: -1},
  {key: 'prod', label: '운영', color: PROD, over: ['images: tag …092613', 'replicas: 3', 'API_TIMEOUT=1800', 'resources 패치'], diffRows: [1, 3, 5], badRow: 6},
];

const NROWS = 12;

function Arrow({x1, y1, x2, y2, color = MUTED}) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.5} markerEnd="url(#kboArrow)" />;
}

export default function KustomizeBaseOverlay() {
  const {tipProps, tipLayer} = useSvgTip();
  const colW = 136;
  const colX = (i) => 12 + i * (colW + 16);

  const BASE = {x: CX - 120, y: 232, w: 240, h: 54};
  const OV_Y = 322;
  const OV_H = 84;
  const OUT_Y = 430;

  return (
    <Viz
      title="복사본 세 벌과 base·overlay"
      caption="위: 매니페스트를 환경마다 통째로 복사하면 약 70줄짜리 파일이 세 벌 생기고, 원래 달라야 하는 줄(색칠)과 실수로 달라진 줄(빨강)이 같은 모양으로 섞입니다. 아래: Kustomize는 공통 부분을 base 한 벌에 두고 overlay에는 환경별 차이만 적습니다. 운영 overlay를 열면 운영이 base와 다른 점이 전부 보입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽에는 개발, 스테이징, 운영 매니페스트 세 벌이 줄 막대로 그려져 있고 몇 줄만 색이 다르며 운영 파일 한 줄은 빨간색이다. 아래쪽에는 base 상자 하나에서 개발, 스테이징, 운영 overlay 세 상자로 화살표가 나가고, overlay에는 이미지 tag, replicas, API_TIMEOUT 같은 차이만 적혀 있다. 각 overlay 아래에 kubectl apply -k 가 있다."
        >
          <defs>
            <marker id="kboArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위: 복사본 ---------- */}
          <text x={CX} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            매니페스트를 세 벌 복사할 때
          </text>
          {ENVS.map((e, i) => {
            const x = colX(i);
            const y = 28;
            return (
              <g
                key={e.key}
                {...tipProps(
                  e.badRow >= 0
                    ? `${e.label} 복사본: 약 70줄이 다른 두 벌과 거의 같습니다. 색칠한 줄은 tag·replicas·주소처럼 원래 다른 값이고, 빨간 줄은 API_TIMEOUT을 1800으로 바꾸면서 이 파일만 빠뜨린 줄입니다.`
                    : `${e.label} 복사본: 약 70줄짜리 파일입니다. 색칠한 줄만 다른 환경과 다르고 나머지는 똑같습니다.`,
                )}
              >
                <rect x={x} y={y} width={colW} height={150} rx={7} fill={tint(e.color, 6)} stroke={e.color} strokeWidth={1.4} pointerEvents="all" />
                <text x={x + colW / 2} y={y + 17} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                  deploy/{e.key === 'stg' ? 'staging' : e.key}
                </text>
                <TipMark x={x + colW / 2} y={y + 17} text={`deploy/${e.key === 'stg' ? 'staging' : e.key}`} size={12.5} bold dy={3} />
                {Array.from({length: NROWS}).map((_, r) => {
                  const isDiff = e.diffRows.indexOf(r) >= 0;
                  const isBad = r === e.badRow;
                  const len = [0.8, 0.6, 0.9, 0.5, 0.7, 0.85, 0.65, 0.9, 0.55, 0.75, 0.6, 0.8][r];
                  return (
                    <rect
                      key={r}
                      x={x + 12}
                      y={y + 28 + r * 9.6}
                      width={(colW - 24) * len}
                      height={5}
                      rx={2}
                      fill={isBad ? BAD : isDiff ? e.color : LINE}
                      opacity={isBad || isDiff ? 0.95 : 0.9}
                    />
                  );
                })}
              </g>
            );
          })}
          <g {...tipProps('세 파일에 공통인 부분은 고칠 때마다 세 번 고쳐야 합니다. 파일끼리 diff를 내면 원래 다른 줄과 실수로 다른 줄이 똑같이 차이로 나와 구분되지 않습니다.')}>
            <rect x={CX - 170} y={186} width={340} height={20} fill="none" pointerEvents="all" />
            <text x={CX} y={200} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: BAD, fontSize: 12.5}}>
              약 70줄 × 3, 원래 차이와 실수가 섞임
            </text>
          </g>

          <line x1={12} y1={214} x2={W - 12} y2={214} stroke={LINE} strokeDasharray="4 4" />

          {/* ---------- 아래: base + overlay ---------- */}
          <g {...tipProps('base: 지금까지 쓰던 Deployment·Service 매니페스트와 configMapGenerator를 한 벌만 둡니다. namespace와 환경별 값은 적지 않습니다. 여기를 고치면 세 환경에 함께 반영됩니다.')}>
            <rect {...BASE} rx={8} fill={tint(OK, 12)} stroke={OK} strokeWidth={1.6} pointerEvents="all" />
            <text x={CX} y={BASE.y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              base/ (공통 약 70줄, 한 벌)
            </text>
            <TipMark x={CX} y={BASE.y + 22} text="base/ (공통 약 70줄, 한 벌)" bold dy={3} />
            <text x={CX} y={BASE.y + 40} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              deployment · service · configMapGenerator
            </text>
          </g>

          {ENVS.map((e, i) => {
            const x = colX(i);
            const cx = x + colW / 2;
            return (
              <g key={`ov-${e.key}`}>
                <Arrow x1={CX + (i - 1) * 60} y1={BASE.y + BASE.h} x2={cx} y2={OV_Y - 2} color={OK} />
                <g {...tipProps(`overlays/${e.key === 'stg' ? 'staging' : e.key}: base를 resources로 불러오고 ${e.label} 환경의 차이만 적습니다. ${e.over.join(', ')}.`)}>
                  <rect x={x} y={OV_Y} width={colW} height={OV_H} rx={7} fill={tint(e.color, 14)} stroke={e.color} strokeWidth={1.5} pointerEvents="all" />
                  <text x={cx} y={OV_Y + 17} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                    {e.label} overlay
                  </text>
                  <TipMark x={cx} y={OV_Y + 17} text={`${e.label} overlay`} size={12.5} bold dy={3} />
                  {e.over.map((t, k) => (
                    <text key={k} x={x + 10} y={OV_Y + 35 + k * 14} className={s.ts} style={{fontSize: 10.5}}>
                      {t}
                    </text>
                  ))}
                </g>
                <Arrow x1={cx} y1={OV_Y + OV_H} x2={cx} y2={OUT_Y - 12} color={e.color} />
                <text x={cx} y={OUT_Y + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                  kubectl apply -k
                </text>
              </g>
            );
          })}
          <text x={CX} y={H - 8} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: OK, fontSize: 12.5}}>
            공통은 한 곳, overlay를 열면 그 환경의 차이가 전부
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
