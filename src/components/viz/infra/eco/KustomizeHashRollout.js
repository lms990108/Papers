import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// API_TIMEOUT을 1200에서 1800으로 바꿨을 때 두 경로를 비교하는 정적 그림.
// 위: 이름이 고정된 ConfigMap → 파드 템플릿 그대로 → 새 파드 없음(옛 값).
// 아래: configMapGenerator → 이름 해시가 바뀜 → 파드 템플릿의 참조가 바뀜 → 롤링 업데이트.
// 해시 값은 kubectl 1.34.1(Kustomize 5.7.1)로 실제 build한 결과. 좌표: viewBox 460 x 380.

const W = 460;
const H = 380;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const CM = 'var(--va)';
const TPL = 'var(--vc)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, label, lines = [], color, tip, labelColor}) {
  const cx = x + w / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 13)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={cx} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5, fill: labelColor}}>
        {label}
      </text>
      <TipMark x={cx} y={y + 18} text={label} size={12.5} bold dy={3} />
      {lines.map((l, i) => (
        <text
          key={i}
          x={cx}
          y={y + 36 + i * 14}
          textAnchor="middle"
          className={s.ts}
          style={{fontSize: 10.2, fill: l.color, fontWeight: l.bold ? 700 : 400}}
        >
          {l.t}
        </text>
      ))}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED, dash}) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} strokeDasharray={dash} markerEnd="url(#khrArrow)" />;
}

export default function KustomizeHashRollout() {
  const {tipProps, tipLayer} = useSvgTip();

  const B1 = {x: 6, w: 176};
  const B2 = {x: 204, w: 116};
  const B3 = {x: 340, w: 114};
  const AY = 34;
  const AH = 78;
  const BY = 196;
  const BH = 92;

  return (
    <Viz
      title="설정을 바꿨을 때: 고정 이름과 해시 이름"
      caption="API_TIMEOUT을 1200에서 1800으로 바꾼 직후입니다. 위: ConfigMap 이름이 그대로라 Deployment의 파드 템플릿에 바뀐 글자가 없고, 새 파드가 뜨지 않습니다. 아래: configMapGenerator는 내용 해시를 이름에 붙여서 이름이 바뀌고, 그 이름을 가리키는 파드 템플릿도 바뀌어 롤링 업데이트가 일어납니다. 옛 ConfigMap은 남아서 rollout undo 때 다시 쓰입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 줄: 고정 이름 ingest-api-config의 값이 1800으로 바뀌지만 파드 템플릿은 그대로이고 결과는 새 파드 없음이다. 아래 줄: ingest-api-config-d8t8mk2tm4가 ingest-api-config-bc46tggb2g로 이름이 바뀌고, 파드 템플릿의 참조가 바뀌어 롤링 업데이트가 일어난다. 옛 ConfigMap은 남아 rollout undo에 쓰인다."
        >
          <defs>
            <marker id="khrArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위: 고정 이름 ---------- */}
          <text x={6} y={20} className={s.t} style={{fontWeight: 700}}>
            ConfigMap 매니페스트를 직접 쓸 때
          </text>
          <Box
            {...B1}
            y={AY}
            h={AH}
            label="ingest-api-config"
            color={CM}
            lines={[{t: 'API_TIMEOUT "1200" → "1800"'}, {t: '이름은 그대로'}]}
            tip={tipProps('고정 이름 ConfigMap: kubectl apply로 값만 바뀝니다. 이름이 그대로이므로 이 ConfigMap을 가리키는 쪽에서는 달라진 것이 없습니다.')}
          />
          <Arrow x1={B1.x + B1.w} y1={AY + AH / 2} x2={B2.x - 2} y2={AY + AH / 2} />
          <Box
            {...B2}
            y={AY}
            h={AH}
            label="파드 템플릿"
            color={TPL}
            lines={[{t: 'configMapRef:'}, {t: 'ingest-api-config'}, {t: '(바뀐 글자 없음)'}]}
            tip={tipProps('파드 템플릿: Deployment는 이 템플릿이 바뀌어야 새 ReplicaSet을 만듭니다. 여기에는 이름만 적혀 있고 값은 없으니 바뀐 것이 없습니다.')}
          />
          <Arrow x1={B2.x + B2.w} y1={AY + AH / 2} x2={B3.x - 2} y2={AY + AH / 2} />
          <Box
            {...B3}
            y={AY}
            h={AH}
            label="새 파드 없음"
            color={BAD}
            labelColor={BAD}
            lines={[{t: 'gunicorn은 계속'}, {t: '1200초로 동작'}]}
            tip={tipProps('결과: envFrom 값은 컨테이너가 시작할 때 한 번 들어가므로 떠 있는 파드는 옛 값을 씁니다. kubectl rollout restart를 따로 해야 합니다.')}
          />
          <g {...tipProps('이 경로에서는 설정을 바꿀 때마다 kubectl rollout restart deployment/ingest-api 를 배포 절차에 넣어야 합니다.')}>
            <rect x={B3.x - 30} y={AY + AH + 6} width={B3.w + 30} height={20} fill="none" pointerEvents="all" />
            <text x={B3.x + B3.w} y={AY + AH + 20} textAnchor="end" className={s.ts} style={{fontSize: 10.5, fill: BAD, fontWeight: 700}}>
              rollout restart 필요
            </text>
          </g>

          <line x1={6} y1={150} x2={W - 6} y2={150} stroke={LINE} strokeDasharray="4 4" />

          {/* ---------- 아래: 해시 이름 ---------- */}
          <text x={6} y={182} className={s.t} style={{fontWeight: 700}}>
            configMapGenerator로 만들 때
          </text>
          <Box
            {...B1}
            y={BY}
            h={BH}
            label="ingest-api-config-…"
            color={CM}
            lines={[
              {t: '1200 → …-d8t8mk2tm4'},
              {t: '1800 → …-bc46tggb2g', bold: true},
              {t: '값이 바뀌면 이름이 바뀜'},
            ]}
            tip={tipProps('configMapGenerator: 내용으로 계산한 해시를 이름 끝에 붙입니다. API_TIMEOUT=1200이면 ingest-api-config-d8t8mk2tm4, 1800이면 ingest-api-config-bc46tggb2g입니다. 값이 한 글자만 달라도 이름이 바뀝니다.')}
          />
          <Arrow x1={B1.x + B1.w} y1={BY + BH / 2} x2={B2.x - 2} y2={BY + BH / 2} color={OK} />
          <Box
            {...B2}
            y={BY}
            h={BH}
            label="파드 템플릿"
            color={TPL}
            lines={[{t: 'envFrom 참조'}, {t: 'volumes 참조'}, {t: '…-bc46tggb2g로', bold: true}]}
            tip={tipProps('파드 템플릿: Kustomize가 새 이름을 가리키도록 envFrom과 volumes의 참조를 함께 고칩니다. 템플릿의 글자가 바뀌었으니 Deployment가 새 ReplicaSet을 만듭니다.')}
          />
          <Arrow x1={B2.x + B2.w} y1={BY + BH / 2} x2={B3.x - 2} y2={BY + BH / 2} color={OK} />
          <Box
            {...B3}
            y={BY}
            h={BH}
            label="롤링 업데이트"
            color={OK}
            labelColor={OK}
            lines={[{t: '새 파드가'}, {t: '1800으로 시작'}, {t: 'restart 불필요'}]}
            tip={tipProps('결과: 새 파드가 새 ConfigMap을 읽고 뜬 뒤 옛 파드가 내려갑니다. 롤링 업데이트의 순서는 파드와 디플로이먼트 페이지와 같습니다.')}
          />

          <g {...tipProps('옛 ConfigMap: apply는 build 결과에 없는 오브젝트를 지우지 않으므로 …-d8t8mk2tm4가 남습니다. rollout undo를 하면 옛 ReplicaSet이 이 이름을 가리키고 있어 설정까지 함께 되돌아갑니다. 배포마다 쌓이니 정리 방법이 필요합니다.')}>
            <rect x={B1.x} y={BY + BH + 30} width={B1.w} height={44} rx={7} fill={tint(MUTED, 6)} stroke={LINE} strokeDasharray="4 3" pointerEvents="all" />
            <text x={B1.x + B1.w / 2} y={BY + BH + 48} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 700}}>
              옛 …-d8t8mk2tm4 남음
            </text>
            <TipMark x={B1.x + B1.w / 2} y={BY + BH + 48} text="옛 …-d8t8mk2tm4 남음" size={10.5} bold dy={3} />
            <text x={B1.x + B1.w / 2} y={BY + BH + 63} textAnchor="middle" className={s.ts} style={{fontSize: 10.2}}>
              rollout undo 때 다시 쓰임
            </text>
          </g>
          <Arrow x1={B1.x + B1.w / 2} y1={BY + BH} x2={B1.x + B1.w / 2} y2={BY + BH + 28} dash="3 3" />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
