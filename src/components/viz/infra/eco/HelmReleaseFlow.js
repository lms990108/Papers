import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// helm upgrade 한 번에 일어나는 일: ① values 병합 → ② 템플릿 렌더링 → ③ 클러스터에 적용 + ④ release 기록(revision Secret).
// 색: values 쪽은 파랑(--va), 템플릿은 보라(--vc), 클러스터 적용은 초록(--vok), release 기록은 주황(--vb).
// 좌표: viewBox 460 x 448.

const W = 460;
const H = 448;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const VAL = 'var(--va)';
const TPL = 'var(--vc)';
const APPLY = 'var(--vok)';
const REC = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, label, sub, sub2, color, tip, bold = true}) {
  const cx = x + w / 2;
  const lines = [label, sub, sub2].filter(Boolean).length;
  const top = y + h / 2 - ((lines - 1) * 15) / 2 + 4;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 14)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={cx} y={top} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 500, fontSize: 12.5}}>
        {label}
      </text>
      <TipMark x={cx} y={top} text={label} size={12.5} bold={bold} dy={3} />
      {sub ? (
        <text x={cx} y={top + 16} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
      {sub2 ? (
        <text x={cx} y={top + 31} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub2}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED}) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} markerEnd="url(#hrfArrow)" />;
}

function Step({x, y, n, text}) {
  return (
    <g>
      <circle cx={x} cy={y - 4} r={9} fill={MUTED} />
      <text x={x} y={y} textAnchor="middle" style={{fontSize: 11, fontWeight: 700, fill: SURF}}>
        {n}
      </text>
      <text x={x + 15} y={y} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
        {text}
      </text>
    </g>
  );
}

export default function HelmReleaseFlow() {
  const {tipProps, tipLayer} = useSvgTip();

  const V1 = {x: 8, y: 40, w: 140, h: 50};
  const V2 = {x: 160, y: 40, w: 140, h: 50};
  const V3 = {x: 312, y: 40, w: 140, h: 50};
  const MERGED = {x: 30, y: 132, w: 180, h: 44};
  const TPLS = {x: 250, y: 132, w: 180, h: 44};
  const RENDER = {x: 110, y: 218, w: 240, h: 58};
  const APP = {x: 8, y: 320, w: 214, h: 54};
  const RECB = {x: 238, y: 320, w: 214, h: 54};
  const REVS = [
    {n: 1, st: 'superseded'},
    {n: 2, st: 'superseded'},
    {n: 3, st: 'deployed'},
  ];

  return (
    <Viz
      title="helm upgrade 한 번에 일어나는 일"
      caption="① 여러 곳의 values를 하나로 합치고(오른쪽이 이김) ② templates/의 빈칸을 채워 평범한 매니페스트를 만듭니다. ③ 그 매니페스트를 API 서버에 적용하는 것은 kubectl apply와 같고, ④ Helm은 이번 배포의 chart·values·매니페스트를 release namespace의 Secret에 revision으로 남깁니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="맨 위에 values.yaml, values-prod.yaml, --set 세 입력이 있고 합쳐져 병합된 values가 된다. 병합된 values와 templates 디렉터리가 렌더링 단계로 들어가고, 렌더링 결과는 클러스터 적용과 release 기록 두 갈래로 나간다. release 기록 아래에 revision 1, 2는 superseded, 3은 deployed로 쌓여 있다."
        >
          <defs>
            <marker id="hrfArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <Step x={16} y={24} n="1" text="values 병합" />
          <text x={W - 8} y={24} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
            오른쪽일수록 우선 →
          </text>
          <Box
            {...V1}
            label="values.yaml"
            sub="chart 기본값"
            sub2="replicaCount: 1"
            color={VAL}
            tip={tipProps('values.yaml: chart 안의 기본값입니다. 환경과 상관없이 같은 값을 둡니다. 다른 곳에서 덮어쓰지 않은 키는 이 값이 그대로 쓰입니다.')}
          />
          <Box
            {...V2}
            label="values-prod.yaml"
            sub="-f 로 준 파일"
            sub2="replicaCount: 3"
            color={VAL}
            tip={tipProps('-f values-prod.yaml: 운영에서 달라지는 값만 적은 파일입니다. -f를 여러 번 주면 오른쪽에 적은 파일이 이깁니다. 맵은 키별로 합쳐지고 목록은 통째로 바뀝니다.')}
          />
          <Box
            {...V3}
            label="--set-string"
            sub="명령줄 값 (가장 우선)"
            sub2="tag=20261217.101500"
            color={VAL}
            tip={tipProps('--set, --set-string: 명령줄에서 준 값이 가장 우선입니다. CI가 이번에 빌드한 이미지 tag를 넘길 때 주로 씁니다. 날짜 tag는 --set-string으로 넘겨 문자열로 고정합니다.')}
          />
          <Arrow x1={V1.x + V1.w / 2} y1={V1.y + V1.h} x2={MERGED.x + 50} y2={MERGED.y - 2} color={VAL} />
          <Arrow x1={V2.x + V2.w / 2} y1={V2.y + V2.h} x2={MERGED.x + MERGED.w / 2 + 20} y2={MERGED.y - 2} color={VAL} />
          <Arrow x1={V3.x + 30} y1={V3.y + V3.h} x2={MERGED.x + MERGED.w - 10} y2={MERGED.y - 2} color={VAL} />

          <Box
            {...MERGED}
            label="병합된 values"
            sub="replicaCount 3, tag 20261217…"
            color={VAL}
            tip={tipProps('병합된 values: 세 입력을 합친 최종 값입니다. 배포 뒤 helm get values ingest-api --all 로 이 값을 다시 볼 수 있습니다.')}
          />
          <Box
            {...TPLS}
            label="templates/*.yaml"
            sub="{{ .Values.replicaCount }} 같은 빈칸"
            color={TPL}
            tip={tipProps('templates: Go template 문법으로 빈칸을 뚫어 둔 매니페스트들입니다. _helpers.tpl의 조각은 include로 불러 씁니다.')}
          />
          <Arrow x1={MERGED.x + MERGED.w / 2} y1={MERGED.y + MERGED.h} x2={RENDER.x + 60} y2={RENDER.y - 2} />
          <Arrow x1={TPLS.x + TPLS.w / 2} y1={TPLS.y + TPLS.h} x2={RENDER.x + RENDER.w - 60} y2={RENDER.y - 2} color={TPL} />

          <Step x={RENDER.x - 92} y={RENDER.y + 30} n="2" text="렌더링" />
          <Box
            {...RENDER}
            label="빈칸 채우기"
            sub="helm template과 같은 단계"
            sub2="결과: 평범한 매니페스트"
            color={TPL}
            tip={tipProps('렌더링: 템플릿 엔진이 빈칸을 채워 평범한 YAML을 만듭니다. 들여쓰기 실수나 지수 표기 tag 같은 문제는 이 단계 결과를 helm template으로 출력해 보면 찾을 수 있습니다.')}
          />
          <Arrow x1={RENDER.x + 50} y1={RENDER.y + RENDER.h} x2={APP.x + APP.w / 2} y2={APP.y - 2} color={APPLY} />
          <Arrow x1={RENDER.x + RENDER.w - 50} y1={RENDER.y + RENDER.h} x2={RECB.x + RECB.w / 2} y2={RECB.y - 2} color={REC} />
          <Step x={16} y={306} n="3" text="적용" />
          <Step x={RECB.x + 4} y={306} n="4" text="기록" />

          <Box
            {...APP}
            label="API 서버에 적용"
            sub="namespace rag의 오브젝트가 바뀜"
            color={APPLY}
            tip={tipProps('적용: 렌더링된 매니페스트를 API 서버에 넣습니다. Helm 4는 새로 설치한 release에 server-side apply를 씁니다. --wait을 주지 않으면 여기서 바로 성공으로 기록합니다.')}
          />
          <Box
            {...RECB}
            label="release 기록 Secret"
            sub="sh.helm.release.v1.ingest-api.v3"
            color={REC}
            tip={tipProps('release 기록: chart, 최종 values, 렌더링된 매니페스트를 묶어 release namespace에 Secret 하나로 저장합니다. type은 helm.sh/release.v1이고 이름 끝의 v3이 revision 번호입니다.')}
          />

          {REVS.map((r, i) => {
            const w = 66;
            const x = RECB.x + i * (w + 8);
            const y = 392;
            const on = r.st === 'deployed';
            return (
              <g
                key={r.n}
                {...tipProps(
                  on
                    ? `revision ${r.n}: 지금 클러스터에 적용된 배포입니다. helm rollback ingest-api ${r.n - 1} 을 하면 revision ${r.n - 1}의 내용이 revision ${r.n + 1}로 새로 기록됩니다.`
                    : `revision ${r.n}: 이전 배포입니다. 기본으로 최근 10개까지 남고, helm get manifest --revision ${r.n} 으로 그때의 매니페스트를 볼 수 있습니다.`,
                )}
              >
                <rect x={x} y={y} width={w} height={40} rx={6} fill={tint(REC, on ? 26 : 8)} stroke={REC} strokeWidth={on ? 1.8 : 1} pointerEvents="all" />
                <text x={x + w / 2} y={y + 17} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700}}>
                  v{r.n}
                </text>
                <text x={x + w / 2} y={y + 32} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                  {r.st}
                </text>
              </g>
            );
          })}
          <line x1={RECB.x + RECB.w / 2} y1={RECB.y + RECB.h} x2={RECB.x + RECB.w / 2} y2={390} stroke={REC} strokeWidth={1} strokeDasharray="3 3" />
          <text x={APP.x + APP.w / 2} y={414} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            kubectl apply와 같은 일
          </text>
          <text x={RECB.x + RECB.w / 2} y={H - 6} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            배포 한 번 = revision 하나, rollback도 새 번호
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
