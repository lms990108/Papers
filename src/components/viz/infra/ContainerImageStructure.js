import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 이미지 이름 한 줄이 레지스트리 안에서 무엇을 가리키는지 위에서 아래로 따라가는 정적 그림.
//   이름(레지스트리 / 저장소 : tag) -> image index -> 플랫폼별 manifest + attestation manifest -> config + 레이어
// 색: 실행용 manifest 파랑(--va), 멀티 아키텍처일 때만 생기는 manifest 보라(--vc), attestation 주황(--vb).
// 좌표: viewBox 460 x 430. 이름 줄 y 0~56, index y 82~114, manifest 줄 y 146~194, config·레이어 y 232~400.

const W = 460;
const H = 430;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const RUN = 'var(--va)';
const ARCH = 'var(--vc)';
const ATT = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const MONO = {fontFamily: 'var(--ifm-font-family-monospace)', fontSize: 11.5};
const CH = 6.9; // 고정폭 글자 하나의 어림 폭(11.5px)

// 이름 줄: 세 조각의 시작 글자 위치
const NAME_X = 22;
const NAME_Y = 22;
const PARTS = [
  {text: 'registry.example.com', label: '레지스트리 주소', tip: '레지스트리 주소입니다. 이미지를 보관하고 나눠 주는 서버입니다. 생략하면 Docker Hub(docker.io)로 봅니다.'},
  {text: '/', sep: true},
  {text: 'team/ingest-api', label: '저장소(repository)', tip: '저장소(repository)입니다. 같은 앱의 이미지를 여러 버전 모아 두는 곳이고, 버전마다 tag를 붙입니다.'},
  {text: ':', sep: true},
  {text: '20261216.092613', label: 'tag', tip: 'tag입니다. 저장소 안에서 이미지 하나를 가리키는 이름표입니다. 빌드할 때마다 날짜와 시각으로 새 tag를 붙이면 같은 이름이 다른 이미지를 가리킬 일이 없습니다.'},
];

const IDX = {x: 130, y: 82, w: 200, h: 34};
const MAN_Y = 150;
const MAN_H = 44;
const MAN_W = 136;
const MAN_X = [16, 162, 308];

const CFG = {x: 16, y: 236, w: 160, h: 150};
const LAY_X = 196;
const LAY_W = 248;
const LAY_H = 30;
const LAY_Y0 = 256;
const LAYERS = [
  {label: '③ COPY . /app', sub: '앱 코드, 예 2MB', tip: 'Dockerfile의 COPY 줄이 만든 레이어입니다. 코드만 고치면 이 레이어만 새로 만들어지고 아래 레이어는 캐시를 다시 씁니다.'},
  {label: '② pip install', sub: '라이브러리, 예 120MB', tip: 'RUN pip install 줄이 만든 레이어입니다. requirements.txt가 바뀌지 않으면 빌드 캐시를 다시 쓰고, 노드도 이미 받은 레이어는 다시 받지 않습니다.'},
  {label: '① python:3.12-slim', sub: '기반 이미지의 레이어들', tip: 'FROM으로 가져온 기반 이미지의 레이어입니다. 실제로는 여러 장이지만 한 칸으로 줄여 그렸습니다. 같은 기반을 쓰는 이미지끼리 공유합니다.'},
];

function Box({x, y, w, h, label, sub, sub2, fill, stroke, dash, tip, mono}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={1.5} strokeDasharray={dash} pointerEvents="all" />
      <text x={x + w / 2} y={y + 16} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + 16} text={label} size={12.5} bold dy={2.5} />
      {sub ? (
        <text x={x + w / 2} y={y + 29} textAnchor="middle" className={s.ts} style={mono ? {...MONO, fontSize: 10.5} : {fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
      {sub2 ? (
        <text x={x + w / 2} y={y + 40} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub2}
        </text>
      ) : null}
    </g>
  );
}

export default function ContainerImageStructure() {
  const {tipProps, tipLayer} = useSvgTip();

  // 이름 줄 조각의 x 위치 계산
  let cursor = NAME_X;
  const placed = PARTS.map((p) => {
    const x = cursor;
    const w = p.text.length * CH;
    cursor += w;
    return {...p, x, w};
  });
  const tagPart = placed[4];
  const tagMid = tagPart.x + tagPart.w / 2;
  const idxMid = IDX.x + IDX.w / 2;
  const manTop = MAN_Y;
  const run = MAN_X[0] + MAN_W / 2;

  return (
    <Viz
      title="이미지 이름 한 줄이 가리키는 것"
      caption="tag는 image index를 가리키고, index에는 플랫폼별 manifest가 들어 있습니다. 노드는 자기 CPU 아키텍처에 맞는 manifest 하나를 골라 그 config와 레이어를 받습니다. 점선 상자는 늘 있는 것이 아닙니다. arm64 manifest는 여러 아키텍처로 빌드했을 때만, attestation manifest는 buildx가 provenance·SBOM을 붙였을 때만 생깁니다. 크기와 digest는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="이미지 이름 registry.example.com/team/ingest-api:20261216.092613은 레지스트리 주소, 저장소, tag 세 부분으로 나뉜다. tag는 image index를 가리키고, index 안에는 linux/amd64 manifest, 여러 아키텍처로 빌드했을 때만 생기는 linux/arm64 manifest, provenance와 SBOM을 붙였을 때만 생기는 attestation manifest가 있다. amd64 manifest는 config(실행 명령, 환경 변수, 사용자)와 레이어 세 장(기반 이미지, pip install, 앱 코드)을 가리킨다."
        >
          <defs>
            <marker id="cisArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 이름 줄 ---------- */}
          {placed.map((p, i) =>
            p.sep ? (
              <text key={i} x={p.x} y={NAME_Y} className={s.t} style={{...MONO, fill: MUTED}}>
                {p.text}
              </text>
            ) : (
              <g key={i} {...tipProps(p.tip)}>
                <rect x={p.x - 1} y={NAME_Y - 14} width={p.w + 2} height={44} fill="none" pointerEvents="all" />
                <text x={p.x} y={NAME_Y} className={s.t} style={{...MONO, fontWeight: 700}}>
                  {p.text}
                </text>
                <path
                  d={`M${p.x + 1} ${NAME_Y + 6} v5 h${p.w - 2} v-5`}
                  fill="none"
                  stroke={MUTED}
                  strokeWidth={1}
                />
                <text x={p.x + p.w / 2} y={NAME_Y + 26} textAnchor="middle" className={s.ts}>
                  {p.label}
                </text>
                <TipMark x={p.x + p.w / 2} y={NAME_Y + 26} text={p.label} size={11.5} dy={2.5} />
              </g>
            )
          )}

          {/* tag -> index */}
          <line x1={tagMid} y1={NAME_Y + 32} x2={idxMid + 40} y2={IDX.y - 3} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#cisArrow)" />
          <Box
            x={IDX.x}
            y={IDX.y}
            w={IDX.w}
            h={IDX.h}
            label="image index"
            sub="sha256:1f… (목록)"
            mono
            fill={tint(BASE, 7)}
            stroke={BASE}
            tip={tipProps('image index는 "플랫폼별 manifest의 목록"입니다. tag가 가리키는 것이 이것이고, 여기에도 자기 digest가 있습니다. manifest list라고도 부릅니다.')}
          />

          {/* index -> manifest 셋 */}
          {MAN_X.map((x, i) => (
            <line
              key={i}
              x1={idxMid + (i - 1) * 60}
              y1={IDX.y + IDX.h}
              x2={x + MAN_W / 2}
              y2={manTop - 3}
              stroke={MUTED}
              strokeWidth={1.3}
              strokeDasharray={i === 0 ? undefined : '4 3'}
              markerEnd="url(#cisArrow)"
            />
          ))}
          <Box
            x={MAN_X[0]}
            y={MAN_Y}
            w={MAN_W}
            h={MAN_H}
            label="manifest"
            sub="linux/amd64"
            sub2="노드가 받는 것"
            fill={tint(RUN, 14)}
            stroke={RUN}
            tip={tipProps('실행에 쓰는 image manifest입니다. config 하나와 레이어 목록을 digest로 적어 둡니다. amd64 노드는 index에서 이것을 골라 받습니다.')}
          />
          <Box
            x={MAN_X[1]}
            y={MAN_Y}
            w={MAN_W}
            h={MAN_H}
            label="manifest"
            sub="linux/arm64"
            sub2="멀티 아키텍처일 때만"
            fill={tint(ARCH, 12)}
            stroke={ARCH}
            dash="4 3"
            tip={tipProps('--platform linux/amd64,linux/arm64처럼 여러 아키텍처로 빌드하면 아키텍처마다 manifest가 하나씩 생깁니다. ARM 노드는 이것을 받습니다.')}
          />
          <Box
            x={MAN_X[2]}
            y={MAN_Y}
            w={MAN_W}
            h={MAN_H}
            label="attestation"
            sub="unknown/unknown"
            sub2="provenance·SBOM"
            fill={tint(ATT, 12)}
            stroke={ATT}
            dash="4 3"
            tip={tipProps('buildx가 붙이는 빌드 증명(provenance)과 부품 목록(SBOM)을 담은 manifest입니다. 실행할 수 있는 이미지가 아니라서 레지스트리 화면에 플랫폼이 unknown/unknown으로 보이기도 합니다. --provenance=false --sbom=false로 빌드하면 생기지 않습니다.')}
          />

          {/* manifest(amd64) -> config, 레이어 */}
          <line x1={run - 20} y1={MAN_Y + MAN_H} x2={CFG.x + CFG.w / 2} y2={CFG.y - 3} stroke={RUN} strokeWidth={1.5} markerEnd="url(#cisArrow)" />
          <line x1={run + 30} y1={MAN_Y + MAN_H} x2={LAY_X + 30} y2={LAY_Y0 - 22} stroke={RUN} strokeWidth={1.5} markerEnd="url(#cisArrow)" />

          <g {...tipProps('config는 실행할 때 쓸 기본값입니다. 시작 명령, 환경 변수, 실행 사용자, 작업 디렉터리, 아키텍처가 들어 있습니다. 쿠버네티스 매니페스트의 command, env 같은 값이 이 기본값을 덮어씁니다.')}>
            <rect x={CFG.x} y={CFG.y} width={CFG.w} height={CFG.h} rx={8} fill={tint(RUN, 6)} stroke={RUN} strokeWidth={1.3} pointerEvents="all" />
            <text x={CFG.x + 12} y={CFG.y + 20} className={s.t} style={{fontWeight: 700}}>
              config
            </text>
            <TipMark x={CFG.x + 12} y={CFG.y + 20} text="config" bold anchor="start" />
            {['Cmd: gunicorn …', 'Env: PATH=…', 'User: 1000', 'WorkingDir: /app', 'Architecture: amd64'].map((t, i) => (
              <text key={t} x={CFG.x + 12} y={CFG.y + 46 + i * 20} className={s.ts} style={{...MONO, fontSize: 10.5}}>
                {t}
              </text>
            ))}
          </g>

          <text x={LAY_X} y={LAY_Y0 - 8} className={s.t} style={{fontWeight: 700}}>
            레이어 (아래부터 차례로 쌓임)
          </text>
          {LAYERS.map((l, i) => {
            const y = LAY_Y0 + i * (LAY_H + 6);
            return (
              <g key={l.label} {...tipProps(l.tip)}>
                <rect x={LAY_X} y={y} width={LAY_W} height={LAY_H} rx={5} fill={tint(RUN, 10 + i * 6)} stroke={RUN} strokeWidth={1.2} pointerEvents="all" />
                <text x={LAY_X + 10} y={y + 19} className={s.t} style={{fontSize: 12, fontWeight: 600}}>
                  {l.label}
                </text>
                <TipMark x={LAY_X + 10} y={y + 19} text={l.label} size={12} anchor="start" dy={2.5} />
                <text x={LAY_X + LAY_W - 10} y={y + 19} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
                  {l.sub}
                </text>
              </g>
            );
          })}
          <g {...tipProps('컨테이너를 띄우면 레이어들을 겹쳐 파일 시스템 하나로 보여 주고, 맨 위에 그 컨테이너만 쓰는 얇은 쓰기 층을 올립니다. 컨테이너를 지우면 쓰기 층도 사라집니다.')}>
            <rect x={LAY_X} y={LAY_Y0 + 3 * (LAY_H + 6)} width={LAY_W} height={22} fill="none" pointerEvents="all" />
            <text x={LAY_X + 10} y={LAY_Y0 + 3 * (LAY_H + 6) + 15} className={s.ts}>
              실행하면 맨 위에 컨테이너 전용 쓰기 층이 붙음
            </text>
          </g>

          <text x={W / 2} y={H - 10} textAnchor="middle" className={s.ts}>
            레지스트리에 이미지 하나를 올려도 index·manifest·attestation이 따로 보일 수 있습니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
