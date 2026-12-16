import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// ingest-api 컨테이너의 stdout이 노드 디스크의 어디에 파일로 쌓이고, 어떻게 회전되고, 언제 사라지는지 보여 주는 정적 그림.
// 왼쪽: 노드 하나 안의 ingest-api 파드 → 컨테이너 런타임 → /var/log/pods/... 디렉터리.
// 가운데: 0.log(지금 쓰는 파일)와 회전된 파일 4개. 10Mi마다 회전, 최대 5개.
// 아래: kubectl logs는 0.log만 읽고, 파드가 지워지면 디렉터리째 지워진다.
// 색: 앱 파랑(--va), 지금 파일 초록(--vok), 회전된 파일 회색, 사라지는 것 빨강(--vbad), kubectl 보라(--vc).

const W = 460;
const H = 330;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-400)';
const MONO = 'var(--ifm-font-family-monospace)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Arrow({x1, y1, x2, y2, color = MUTED, dashed = false}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 7 * Math.cos(a);
  const hy = y2 - 7 * Math.sin(a);
  const p1 = `${hx - 3.5 * Math.sin(a)},${hy + 3.5 * Math.cos(a)}`;
  const p2 = `${hx + 3.5 * Math.sin(a)},${hy - 3.5 * Math.cos(a)}`;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? '4 3' : undefined} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={color} />
    </g>
  );
}

const FILES = [
  {name: '0.log', note: '지금 쓰는 중', cur: true, tip: '0.log: 컨테이너가 지금 쓰고 있는 파일입니다. 파일 이름의 0은 재시작 횟수입니다. 컨테이너가 한 번 재시작하면 1.log가 새로 생깁니다. kubectl logs는 이 파일만 읽습니다.'},
  {name: '0.log.20261216-091500', note: '10Mi', tip: '가장 최근에 회전된 파일입니다. 0.log가 10Mi(containerLogMaxSize 기본값)를 넘으면 kubelet이 이름 뒤에 시각을 붙여 떼어 놓고 새 0.log를 엽니다. 가장 최근 것 하나는 압축하지 않습니다.'},
  {name: '0.log.20261216-090200.gz', note: '압축', tip: '그보다 앞서 회전된 파일은 gzip으로 압축됩니다. kubectl logs로는 보이지 않고, 노드에 들어가 zcat으로 읽거나 노드 에이전트가 미리 가져갔어야 합니다.'},
  {name: '0.log.20261216-084800.gz', note: '압축', tip: '회전된 파일이 쌓여 컨테이너당 5개(containerLogMaxFiles 기본값)를 넘으면 가장 오래된 것부터 지워집니다.'},
  {name: '0.log.20261216-083400.gz', note: '곧 삭제', old: true, tip: '가장 오래된 파일입니다. 다음 회전 때 지워집니다. 로그가 분당 2MB씩 나오면 10Mi 파일 5개는 25분 남짓한 분량이라, 그보다 오래된 로그는 노드에도 남지 않습니다.'},
];

export default function LoggingNodeFiles() {
  const {tipProps, tipLayer} = useSvgTip();
  const fx = 190;
  const fw = 262;
  const fy0 = 92;
  const fh = 24;

  return (
    <Viz
      title="컨테이너 로그는 노드 디스크의 파일이다"
      caption="ingest-api가 stdout으로 쓴 줄은 컨테이너 런타임이 노드의 /var/log/pods 아래 파일에 적습니다. 파일이 10Mi를 넘으면 kubelet이 떼어 놓고 새 파일을 열며, 컨테이너마다 5개까지만 남깁니다. kubectl logs는 지금 쓰는 파일 하나만 읽고, 파드가 지워지면 이 디렉터리도 함께 지워집니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="노드 하나 안에서 ingest-api 파드의 stdout이 컨테이너 런타임을 거쳐 /var/log/pods/rag_ingest-api-7c9d8b6f5d-x2k8q_uid/ingest-api/ 디렉터리의 파일로 쓰인다. 디렉터리에는 지금 쓰는 0.log와 회전된 파일 네 개가 있고, 오래된 것은 압축되거나 지워진다. kubectl logs는 0.log만 읽고, 파드를 지우면 디렉터리 전체가 지워진다."
        >
          {/* 노드 테두리 */}
          <rect x={4} y={4} width={W - 8} height={250} rx={10} fill="none" stroke={LINE} strokeWidth={1.2} strokeDasharray="5 4" />
          <text x={16} y={22} className={s.ts} style={{fontWeight: 700}}>
            노드 worker-2
          </text>

          {/* 파드 */}
          <g {...tipProps('ingest-api 파드: gunicorn과 앱이 print나 logging으로 stdout, stderr에 줄을 씁니다. 앱은 파일 위치를 몰라도 됩니다.')}>
            <rect x={16} y={40} width={138} height={50} rx={7} fill={tint('var(--va)', 12)} stroke="var(--va)" strokeWidth={1.4} pointerEvents="all" />
            <text x={85} y={60} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              ingest-api 파드
            </text>
            <TipMark x={85} y={60} text="ingest-api 파드" size={12} bold dy={3} />
            <text x={85} y={78} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              stdout · stderr
            </text>
          </g>
          <Arrow x1={85} y1={90} x2={85} y2={118} color="var(--va)" />
          <g {...tipProps('컨테이너 런타임(containerd 등): 컨테이너의 stdout, stderr를 받아 kubelet이 정한 경로에 CRI 로그 형식으로 씁니다. 한 줄 앞에 시각, stdout/stderr 구분, 줄이 끝났는지(F) 이어지는지(P)를 붙입니다.')}>
            <rect x={16} y={120} width={138} height={40} rx={7} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
            <text x={85} y={144} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              컨테이너 런타임
            </text>
            <TipMark x={85} y={144} text="컨테이너 런타임" size={12} bold dy={3} />
          </g>
          <Arrow x1={154} y1={140} x2={fx - 4} y2={fy0 + fh / 2} color={MUTED} />
          <g {...tipProps('kubelet: 로그 파일의 경로와 회전을 맡습니다. 기본으로 10Mi마다 회전하고 컨테이너당 5개까지 남깁니다(containerLogMaxSize, containerLogMaxFiles).')}>
            <rect x={16} y={176} width={138} height={34} rx={7} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
            <text x={85} y={197} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              kubelet: 10Mi × 5 회전
            </text>
            <TipMark x={85} y={197} text="kubelet: 10Mi × 5 회전" size={11.5} bold dy={3} />
          </g>

          {/* 디렉터리 */}
          <g {...tipProps('파드 로그 디렉터리: /var/log/pods/<namespace>_<파드 이름>_<파드 UID>/<컨테이너 이름>/ 꼴입니다. /var/log/containers/ 아래에는 이 파일을 가리키는 바로가기(심볼릭 링크)가 파드_namespace_컨테이너-ID.log 이름으로 있어, 노드 에이전트는 보통 이쪽을 읽습니다.')}>
            <text x={fx} y={44} className={s.ts} style={{fontFamily: MONO, fontSize: 10.5}}>
              /var/log/pods/
            </text>
            <text x={fx} y={58} className={s.ts} style={{fontFamily: MONO, fontSize: 10.5}}>
              rag_ingest-api-7c9d8b6f5d-x2k8q_‹uid›/
            </text>
            <text x={fx} y={72} className={s.ts} style={{fontFamily: MONO, fontSize: 10.5, fontWeight: 700}}>
              ingest-api/
            </text>
            <TipMark x={fx} y={72} w={70} anchor="start" dy={3} />
            <rect x={fx - 6} y={32} width={fw + 6} height={46} fill="transparent" pointerEvents="all" />
          </g>
          {FILES.map((f, i) => {
            const y = fy0 + i * (fh + 6);
            const c = f.cur ? 'var(--vok)' : f.old ? 'var(--vbad)' : MUTED;
            return (
              <g key={f.name} {...tipProps(f.tip)}>
                <rect x={fx} y={y} width={fw} height={fh} rx={4} fill={tint(c, f.cur ? 16 : 8)} stroke={c} strokeWidth={1.2} pointerEvents="all" />
                <text x={fx + 8} y={y + 16} className={s.ts} style={{fontFamily: MONO, fontSize: 10.5, fontWeight: f.cur ? 700 : 400}}>
                  {f.name}
                </text>
                <text x={fx + fw - 8} y={y + 16} textAnchor="end" className={s.ts} style={{fontSize: 10.5, fill: f.old ? 'var(--vbad)' : undefined}}>
                  {f.note}
                </text>
              </g>
            );
          })}

          {/* kubectl logs */}
          <g {...tipProps('kubectl logs: API 서버를 거쳐 그 노드의 kubelet에 요청하고, kubelet은 지금 쓰는 파일(0.log)만 읽어 돌려줍니다. 회전된 파일의 내용은 나오지 않습니다.')}>
            <rect x={16} y={270} width={150} height={34} rx={7} fill={tint('var(--vc)', 12)} stroke="var(--vc)" strokeWidth={1.4} pointerEvents="all" />
            <text x={91} y={291} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              kubectl logs
            </text>
            <TipMark x={91} y={291} text="kubectl logs" size={12} bold dy={3} />
          </g>
          <Arrow x1={166} y1={280} x2={fx - 3} y2={fy0 + fh - 4} color="var(--vc)" dashed />
          <text x={176} y={300} className={s.ts} style={{fontSize: 10.5, fill: 'var(--vc)'}}>
            0.log 하나만 읽는다
          </text>

          <g {...tipProps('파드를 지우거나(배포로 교체, kubectl delete pod) 노드에서 쫓겨나면 kubelet이 이 디렉터리를 통째로 지웁니다. 노드가 꺼지면 디스크째 닿을 수 없습니다. 그 전에 노드 에이전트가 가져가 다른 곳에 저장해 두어야 남습니다.')}>
            <rect x={300} y={262} width={152} height={52} rx={7} fill={tint('var(--vbad)', 10)} stroke="var(--vbad)" strokeWidth={1.3} pointerEvents="all" />
            <text x={376} y={282} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12, fill: 'var(--vbad)'}}>
              파드 삭제 = 디렉터리 삭제
            </text>
            <TipMark x={376} y={282} text="파드 삭제 = 디렉터리 삭제" size={12} bold dy={3} />
            <text x={376} y={300} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              배포 교체 · 축출 · 노드 장애
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
