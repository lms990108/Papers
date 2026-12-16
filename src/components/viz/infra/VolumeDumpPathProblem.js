import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// ingest-api가 쓴 덤프 파일을 agent-api가 읽지 못하는 두 장면을 보여 주는 정적 그림.
// 위: 덤프를 컨테이너 파일시스템에 쓸 때(다른 파드에서 안 보이고 재시작하면 사라짐).
// 아래: 같은 PVC를 두 파드가 다른 mountPath에 붙여 파일에 적힌 절대 경로가 어긋날 때.
// 색: ingest-api 파랑(--va), agent-api 보라(--vc), PVC 주황(--vb), 오류 빨강(--vbad).
// 좌표: viewBox 460 x 452. 위 패널 y 0~200, 구분선 y 206, 아래 패널 y 212부터.

const W = 460;
const H = 452;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const ING = 'var(--va)';
const AGT = 'var(--vc)';
const PVC = 'var(--vb)';
const BAD = 'var(--vbad)';
const OKC = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const L = {x: 12, w: 212};
const R = {x: 236, w: 212};
const PATH = '/usr/src/data/dump/v2/doc1.json';

function PodFrame({x, y, w, h, name, color, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={tint(color, 8)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + 12} y={y + 20} className={s.t} style={{fontWeight: 700}}>
        {name}
      </text>
      <TipMark x={x + 12} y={y + 20} text={name} bold anchor="start" dy={3} />
    </g>
  );
}

export default function VolumeDumpPathProblem() {
  const {tipProps, tipLayer} = useSvgTip();
  const top = {y: 32, h: 112};
  const bot = {y: 232, h: 100};
  const pvc = {x: 130, y: 370, w: 200, h: 52};

  return (
    <Viz
      title="agent-api가 덤프 파일을 찾지 못하는 두 장면"
      caption="위: 덤프를 컨테이너 안에 쓰면 그 파일은 ingest-api 컨테이너에만 있어서 agent-api 쪽에는 같은 경로에 아무것도 없습니다. 파드가 다시 뜨면 ingest-api에서도 사라집니다. 아래: 두 파드가 같은 PVC를 쓰는데 붙인 경로가 다르면, 파일은 있어도 요청에 적힌 절대 경로가 agent-api 안에서는 없는 경로가 됩니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림: ingest-api 파드의 컨테이너 파일시스템에 덤프 파일이 있고, agent-api 파드는 같은 경로를 열지만 파일이 없어 FileNotFoundError가 난다. 아래 그림: 두 파드가 PVC dump-storage를 공유하지만 ingest-api는 /usr/src/data/dump에, agent-api는 /data/dump에 붙여서 요청에 적힌 /usr/src/data/dump 경로를 agent-api가 열지 못한다."
        >
          <defs>
            <marker id="vdpArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 컨테이너 안에 쓸 때 ---------- */}
          <text x={CX} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            덤프를 컨테이너 안에 쓸 때
          </text>
          <PodFrame
            x={L.x}
            y={top.y}
            w={L.w}
            h={top.h}
            name="ingest-api 파드"
            color={ING}
            tip={tipProps('ingest-api: EAI에서 받은 문서를 JSON 덤프로 저장하고 agent-api에 색인을 요청합니다. 볼륨이 없으면 파일은 이 컨테이너의 파일시스템에만 쓰입니다.')}
          />
          <g {...tipProps('컨테이너 파일시스템: 이미지 위에 컨테이너마다 따로 얹히는 쓰기 층입니다. 다른 컨테이너에서는 보이지 않고, 컨테이너가 다시 만들어지면 빈 상태로 돌아갑니다.')}>
            <rect x={L.x + 12} y={top.y + 32} width={L.w - 24} height={70} rx={6} fill={SURF} stroke={LINE} strokeWidth={1.2} pointerEvents="all" />
            <text x={L.x + 22} y={top.y + 50} className={s.ts}>컨테이너 파일시스템</text>
            <text x={L.x + 22} y={top.y + 70} className={s.ts} style={{fontSize: 10.5, fill: 'var(--ifm-font-color-base)'}}>
              {PATH}
            </text>
            <text x={L.x + 22} y={top.y + 90} className={s.ts} style={{fontSize: 10.5, fill: BAD, fontWeight: 700}}>
              파드가 다시 뜨면 사라짐
            </text>
          </g>

          <PodFrame
            x={R.x}
            y={top.y}
            w={R.w}
            h={top.h}
            name="agent-api 파드"
            color={AGT}
            tip={tipProps('agent-api: 요청에 적힌 경로의 덤프 파일을 열어 색인합니다. 자기 컨테이너 파일시스템에서 그 경로를 찾습니다.')}
          />
          <g {...tipProps('agent-api의 컨테이너 파일시스템에는 ingest-api가 쓴 파일이 없습니다. 두 파드는 서로의 컨테이너 파일시스템을 볼 수 없습니다.')}>
            <rect x={R.x + 12} y={top.y + 32} width={R.w - 24} height={70} rx={6} fill={SURF} stroke={LINE} strokeWidth={1.2} pointerEvents="all" />
            <text x={R.x + 22} y={top.y + 50} className={s.ts}>컨테이너 파일시스템</text>
            <text x={R.x + 22} y={top.y + 70} className={s.ts} style={{fontSize: 10.5}}>
              같은 경로에 파일 없음
            </text>
            <text x={R.x + 22} y={top.y + 90} className={s.ts} style={{fontSize: 10.5, fill: BAD, fontWeight: 700}}>
              → FileNotFoundError
            </text>
          </g>

          <g {...tipProps('ingest-api가 agent-api를 HTTP로 부르면서 덤프 파일의 절대 경로를 본문에 적어 보냅니다. 받는 쪽은 그 경로를 자기 파일시스템에서 엽니다.')}>
            <path
              d={`M ${L.x + L.w / 2} ${top.y + top.h} L ${L.x + L.w / 2} 164 L ${R.x + R.w / 2} 164 L ${R.x + R.w / 2} ${top.y + top.h + 2}`}
              fill="none"
              stroke={MUTED}
              strokeWidth={1.5}
              markerEnd="url(#vdpArrow)"
            />
            <path
              d={`M ${L.x + L.w / 2} ${top.y + top.h} L ${L.x + L.w / 2} 164 L ${R.x + R.w / 2} 164 L ${R.x + R.w / 2} ${top.y + top.h + 2}`}
              fill="none"
              stroke="transparent"
              strokeWidth={10}
              pointerEvents="stroke"
            />
            <text x={CX} y={186} textAnchor="middle" className={s.ts} style={{fontSize: 11}}>
              {`색인 요청 {"path": "${PATH}"}`}
            </text>
          </g>

          <line x1={16} y1={206} x2={W - 16} y2={206} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 같은 PVC, 다른 mountPath ---------- */}
          <text x={CX} y={224} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            같은 PVC를 다른 경로에 붙일 때
          </text>

          <g {...tipProps('두 파드가 같은 PVC를 쓰므로 실제 파일은 한 곳에 있습니다. PVC 안에서의 위치는 v2/doc1.json 하나입니다.')}>
            <line x1={L.x + L.w / 2} y1={bot.y + bot.h} x2={pvc.x + 50} y2={pvc.y} stroke={ING} strokeWidth={2} />
            <line x1={R.x + R.w / 2} y1={bot.y + bot.h} x2={pvc.x + pvc.w - 50} y2={pvc.y} stroke={AGT} strokeWidth={2} />
          </g>

          <PodFrame
            x={L.x}
            y={bot.y}
            w={L.w}
            h={bot.h}
            name="ingest-api 파드"
            color={ING}
            tip={tipProps('ingest-api는 PVC를 /usr/src/data/dump에 붙였습니다. 그래서 PVC 안의 v2/doc1.json이 이 컨테이너에서는 /usr/src/data/dump/v2/doc1.json으로 보입니다.')}
          />
          <text x={L.x + 12} y={bot.y + 44} className={s.ts} style={{fontSize: 10.5}}>
            mountPath: /usr/src/data/dump
          </text>
          <text x={L.x + 12} y={bot.y + 64} className={s.ts} style={{fontSize: 10.5}}>
            쓴 파일, 요청에 적은 경로:
          </text>
          <text x={L.x + 12} y={bot.y + 82} className={s.ts} style={{fontSize: 10.5, fill: 'var(--ifm-font-color-base)'}}>
            {PATH}
          </text>

          <PodFrame
            x={R.x}
            y={bot.y}
            w={R.w}
            h={bot.h}
            name="agent-api 파드"
            color={AGT}
            tip={tipProps('agent-api는 같은 PVC를 /data/dump에 붙였습니다. 같은 파일이 여기서는 /data/dump/v2/doc1.json입니다. 요청에 적힌 /usr/src/data/dump/... 는 이 컨테이너에 없는 경로입니다.')}
          />
          <text x={R.x + 12} y={bot.y + 44} className={s.ts} style={{fontSize: 10.5}}>
            mountPath: /data/dump
          </text>
          <text x={R.x + 12} y={bot.y + 64} className={s.ts} style={{fontSize: 10.5, fill: OKC}}>
            파일은 /data/dump/v2/doc1.json
          </text>
          <text x={R.x + 12} y={bot.y + 82} className={s.ts} style={{fontSize: 10.5, fill: BAD, fontWeight: 700}}>
            받은 경로를 열면 FileNotFoundError
          </text>

          <g {...tipProps('PVC dump-storage: 두 파드가 함께 쓰는 저장소입니다. 이 안에서 파일의 위치는 붙인 경로와 상관없이 v2/doc1.json 하나입니다. 경로의 앞부분은 각 파드가 정한 mountPath가 붙인 것입니다.')}>
            <rect x={pvc.x} y={pvc.y} width={pvc.w} height={pvc.h} rx={8} fill={tint(PVC, 14)} stroke={PVC} strokeWidth={1.5} pointerEvents="all" />
            <text x={pvc.x + pvc.w / 2} y={pvc.y + 21} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              PVC dump-storage
            </text>
            <TipMark x={pvc.x + pvc.w / 2} y={pvc.y + 21} text="PVC dump-storage" bold dy={3} />
            <text x={pvc.x + pvc.w / 2} y={pvc.y + 40} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              안의 파일: v2/doc1.json
            </text>
          </g>
          <text x={pvc.x + pvc.w / 2} y={444} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            파일은 하나, 보이는 경로는 파드마다 다름
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
