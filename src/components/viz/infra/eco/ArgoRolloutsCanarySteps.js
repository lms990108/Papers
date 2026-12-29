import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// Rollout ingest-api(replicas 10, traffic router 없음)의 canary steps 를 한 단계씩 따라가는 그림.
// steps: setWeight 10 → pause 5m → analysis(ingest-success-rate) → setWeight 50 → pause {} → (promote) 100%.
// 분석: interval 1m, count 3, successCondition result[0] >= 0.99, failureLimit 1 (실패가 1번을 넘으면 Failed).
//   ok  : 0.996, 0.995, 0.997 → Successful → 계속 진행.
//   fail: 0.97, 0.96 → 실패 2번 > 1 → Failed → abort.
// traffic router 가 없으므로 요청 비율 = canary 파드 수 / 10.

const W = 460;
const H = 300;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const OLD_TAG = '20261216.092613';
const NEW_TAG = '20261217.101500';

const STEPS = [
  {code: 'setWeight: 10', tip: 'setWeight: 10 — 새 버전으로 요청의 10%를 보내라는 단계입니다. traffic router가 없으면 파드 수로 맞춰서 10개 중 1개를 새 버전으로 띄웁니다.'},
  {code: 'pause: {duration: 5m}', tip: 'pause: {duration: 5m} — 5분 동안 그대로 둡니다. 그사이 사람이 로그를 보거나, 분석에 쓸 지표가 쌓입니다. 5분이 지나면 저절로 다음 단계로 갑니다.'},
  {code: 'analysis: success-rate', tip: 'analysis — AnalysisTemplate ingest-success-rate로 AnalysisRun을 만들어 Prometheus 지표를 잽니다. 끝날 때까지 다음 단계로 가지 않고, 실패하면 Rollout 전체를 abort합니다.'},
  {code: 'setWeight: 50', tip: 'setWeight: 50 — 10개 중 5개를 새 버전으로 바꿉니다.'},
  {code: 'pause: {}', tip: 'pause: {} — 기간이 없는 pause입니다. 사람이 kubectl argo rollouts promote를 할 때까지 무기한 기다립니다.'},
];

// pods: 'o' 옛 tag stable, 'n' 새 tag canary, 'N' 새 tag 이지만 이제 stable
// done: 끝난 단계 수, cur: 지금 단계 번호(-1 없음, 5 완료), bad: 실패한 단계 번호
const OK = [
  {t: '시작', pods: 'oooooooooo', w: 0, cur: -1, done: 0, m: [], phase: '', status: 'Healthy',
    msg: '옛 tag의 파드 10개가 stable ReplicaSet으로 요청을 모두 받습니다. git의 image tag를 새 tag로 바꿔 Rollout의 template이 달라지면 steps가 시작됩니다.'},
  {t: 'setWeight: 10', pods: 'nooooooooo', w: 10, cur: 0, done: 0, m: [], phase: '', status: 'Progressing',
    msg: 'canary ReplicaSet을 만들고 새 파드 1개를 띄웁니다. traffic router가 없어서 비율은 파드 수로 맞춥니다. stable 9개, canary 1개라 Service로 들어온 요청의 약 10%가 새 버전으로 갑니다.'},
  {t: 'pause 5분', pods: 'nooooooooo', w: 10, cur: 1, done: 1, m: [], phase: '', status: 'Paused',
    msg: '5분 동안 그대로 둡니다. kubectl argo rollouts get rollout ingest-api를 보면 Paused로 나옵니다. 그동안 새 파드가 받은 요청의 지표가 Prometheus에 쌓입니다.'},
  {t: 'analysis 성공', pods: 'nooooooooo', w: 10, cur: 2, done: 2, m: [0.996, 0.995, 0.997], phase: 'Successful', status: 'Progressing',
    msg: '1분 간격으로 세 번 잽니다. 0.996, 0.995, 0.997 모두 0.99 이상이라 실패 0번, AnalysisRun은 Successful입니다. 다음 단계로 넘어갑니다.'},
  {t: 'setWeight: 50', pods: 'nnnnnooooo', w: 50, cur: 3, done: 3, m: [0.996, 0.995, 0.997], phase: 'Successful', status: 'Progressing',
    msg: '새 파드를 5개로 늘리고 옛 파드를 5개로 줄입니다. 요청의 절반이 새 버전으로 갑니다.'},
  {t: 'pause (promote 대기)', pods: 'nnnnnooooo', w: 50, cur: 4, done: 4, m: [0.996, 0.995, 0.997], phase: 'Successful', status: 'Paused',
    msg: '기간 없는 pause라 사람이 판단할 때까지 멈춰 있습니다. 대시보드를 보고 괜찮으면 kubectl argo rollouts promote ingest-api를 합니다.'},
  {t: 'promote → 100%', pods: 'NNNNNNNNNN', w: 100, cur: 5, done: 5, m: [0.996, 0.995, 0.997], phase: 'Successful', status: 'Healthy',
    msg: '남은 단계가 없으니 새 파드를 10개로 늘리고, 새 ReplicaSet이 stable이 됩니다. 옛 ReplicaSet은 0개로 줄어 기록으로만 남습니다.'},
];

const FAIL = [
  OK[0],
  OK[1],
  OK[2],
  {t: 'analysis 첫 측정', pods: 'nooooooooo', w: 10, cur: 2, done: 2, m: [0.97], phase: 'Running', status: 'Progressing',
    msg: '첫 측정이 0.97로 0.99에 못 미칩니다. 실패 1번입니다. failureLimit이 1이라 "1번을 넘어야" Failed이므로 아직은 계속 잽니다.'},
  {t: 'analysis 실패', pods: 'nooooooooo', w: 10, cur: 2, done: 2, bad: 2, m: [0.97, 0.96], phase: 'Failed', status: 'Progressing',
    msg: '두 번째 측정도 0.96입니다. 실패 2번이 failureLimit 1을 넘었으므로 세 번째를 기다리지 않고 AnalysisRun이 Failed로 끝납니다.'},
  {t: 'abort', pods: 'oooooooooo', w: 0, cur: 2, done: 2, bad: 2, m: [0.97, 0.96], phase: 'Failed', status: 'Degraded',
    msg: 'Rollout이 abort됩니다. canary 파드를 내리고 stable(옛 tag)을 다시 10개로 늘려 모든 요청이 옛 버전으로 갑니다. Rollout 상태는 Degraded로 남습니다.'},
  {t: '그다음', pods: 'oooooooooo', w: 0, cur: 2, done: 2, bad: 2, m: [0.97, 0.96], phase: 'Failed', status: 'Degraded',
    msg: 'Rollout의 template에는 아직 새 tag가 적혀 있습니다. 고친 이미지를 새 tag로 다시 배포하거나 git의 tag를 되돌려야 Healthy로 돌아옵니다. 같은 tag로 다시 시도하려면 kubectl argo rollouts retry rollout ingest-api를 씁니다.'},
];

const LIST_X = 10;
const LIST_Y = 84;
const LIST_STEP = 26;
const POD_X0 = 200;
const POD_W = 44;
const POD_H = 34;
const POD_GAP = 6;
const POD_Y0 = 60;
const BAR_X = 200;
const BAR_W = 244;
const BAR_Y = 164;
const AN_Y = 214;

export default function ArgoRolloutsCanarySteps() {
  const [mode, setMode] = useState('ok');
  const [step, setStep] = useState(0);
  const {tipProps, tipLayer} = useSvgTip();

  const steps = mode === 'ok' ? OK : FAIL;
  const last = steps.length - 1;
  const cur = Math.min(step, last);
  const st = steps[cur];
  const pods = Array.from(st.pods);
  const newCount = pods.filter((c) => c !== 'o').length;
  const oldCount = pods.length - newCount;
  const failed = st.m.filter((v) => v < 0.99).length;

  const choose = (m) => {
    setMode(m);
    setStep(0);
  };

  return (
    <Viz
      title="canary steps를 한 단계씩: Rollout ingest-api, replicas 10"
      caption="traffic router 없이 파드 수로 비율을 맞추는 canary입니다. 왼쪽은 Rollout의 steps, 오른쪽 위는 파드 10개(파랑은 옛 tag, 주황은 새 tag), 가운데 막대는 새 버전으로 가는 요청 비율, 아래는 분석 결과입니다. 분석 기준은 성공률 0.99 이상, 실패는 1번까지만 봐 줍니다."
    >
      <Controls>
        <Btn on={mode === 'ok'} onClick={() => choose('ok')}>새 버전이 정상일 때</Btn>
        <Btn on={mode === 'fail'} onClick={() => choose('fail')}>새 버전 오류율이 높을 때</Btn>
      </Controls>
      <Controls>
        <Btn onClick={() => setStep(0)}>처음</Btn>
        <Btn onClick={() => setStep(Math.max(0, cur - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(Math.min(last, cur + 1))}>Next</Btn>
      </Controls>
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={`canary step ${cur + 1}: ${st.t}. 새 버전 파드 ${newCount}개, 옛 버전 파드 ${oldCount}개, 새 버전으로 가는 요청 ${st.w}%, Rollout 상태 ${st.status}.`}
        >
          <g {...tipProps('Rollout ingest-api: Deployment 대신 쓰는 Argo Rollouts의 객체입니다. replicas 10이고 traffic router를 붙이지 않았으므로 요청 비율은 파드 수로만 조절됩니다.')}>
            <rect x={8} y={6} width={W - 16} height={36} rx={8} fill={tint('var(--vc)', 10)} stroke="var(--vc)" strokeWidth={1.3} pointerEvents="all" />
            <text x={W / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              Rollout ingest-api · replicas 10 · 상태 {st.status}
            </text>
            <TipMark x={W / 2} y={22} text={`Rollout ingest-api · replicas 10 · 상태 ${st.status}`} size={12.5} bold dy={3} />
            <text x={W / 2} y={36} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              traffic router 없음 → 비율은 파드 수로
            </text>
          </g>

          {/* steps 목록 */}
          <text x={LIST_X} y={62} className={s.ts} style={{fontWeight: 700}}>
            strategy.canary.steps
          </text>
          {STEPS.map((x, i) => {
            const isCur = i === st.cur;
            const isDone = i < st.done && st.bad !== i;
            const isBad = st.bad === i;
            const y = LIST_Y + i * LIST_STEP;
            const color = isBad ? 'var(--vbad)' : isCur ? 'var(--vb)' : isDone ? 'var(--vok)' : MUTED;
            const mark = isBad ? '✗' : isDone ? '✓' : isCur ? '▶' : '·';
            return (
              <g key={x.code} {...tipProps(x.tip)}>
                <rect
                  x={LIST_X}
                  y={y - 15}
                  width={178}
                  height={22}
                  rx={5}
                  fill={isCur || isBad ? tint(color, 16) : 'none'}
                  stroke={isCur || isBad ? color : 'none'}
                  strokeWidth={1.2}
                  pointerEvents="all"
                />
                <text x={LIST_X + 8} y={y} className={s.ts} style={{fill: color, fontWeight: 700}}>
                  {mark}
                </text>
                <text x={LIST_X + 22} y={y} className={s.ts} style={{fontFamily: 'var(--ifm-font-family-monospace)', fontSize: 10.5, fontWeight: isCur ? 700 : 400}}>
                  {x.code}
                </text>
              </g>
            );
          })}

          {/* 파드 */}
          {pods.map((c, i) => {
            const row = Math.floor(i / 5);
            const col = i % 5;
            const x = POD_X0 + col * (POD_W + POD_GAP);
            const y = POD_Y0 + row * (POD_H + 8);
            const isNew = c !== 'o';
            const color = isNew ? 'var(--vb)' : 'var(--va)';
            const role = c === 'n' ? 'canary' : 'stable';
            const tag = isNew ? NEW_TAG : OLD_TAG;
            const tip =
              c === 'n'
                ? `canary 파드: 새 tag ${tag}로 뜬 파드입니다. canary ReplicaSet에 속하고 요청의 일부를 받습니다.`
                : c === 'N'
                  ? `stable 파드(새 tag ${tag}): promote가 끝나 새 ReplicaSet이 stable이 되었습니다.`
                  : `stable 파드: 옛 tag ${tag}로 떠 있는 파드입니다. 문제가 생기면 모든 요청이 이쪽으로 돌아옵니다.`;
            return (
              <g key={`p-${i}`} {...tipProps(tip)}>
                <rect x={x} y={y} width={POD_W} height={POD_H} rx={6} fill={tint(color, 22)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
                <text x={x + POD_W / 2} y={y + 21} textAnchor="middle" className={s.ts} style={{fontSize: 10, fontWeight: 600, fill: color}}>
                  {role}
                </text>
              </g>
            );
          })}

          {/* 요청 비율 막대 */}
          <g {...tipProps(`요청 비율: Service ingest-api는 label이 맞는 파드 ${pods.length}개에 요청을 고르게 나눕니다. 새 버전 파드가 ${newCount}개라 약 ${st.w}%가 새 버전으로 갑니다.`)}>
            <text x={BAR_X} y={BAR_Y - 6} className={s.ts} style={{fontWeight: 700}}>
              새 버전으로 가는 요청 {st.w}%
            </text>
            <TipMark x={BAR_X} y={BAR_Y - 6} text={`새 버전으로 가는 요청 ${st.w}%`} size={11.5} bold anchor="start" dy={3} />
            <rect x={BAR_X} y={BAR_Y} width={BAR_W} height={16} rx={4} fill={tint('var(--va)', 30)} stroke="var(--va)" strokeWidth={1} pointerEvents="all" />
            <rect x={BAR_X} y={BAR_Y} width={(BAR_W * st.w) / 100} height={16} rx={4} fill={tint('var(--vb)', 60)} stroke={st.w ? 'var(--vb)' : 'none'} strokeWidth={1} />
            <text x={BAR_X + BAR_W} y={BAR_Y + 30} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
              옛 버전 {100 - st.w}%
            </text>
          </g>

          {/* 분석 */}
          <g {...tipProps('AnalysisRun: AnalysisTemplate ingest-success-rate를 실행한 기록입니다. 1분마다 canary 파드의 성공률(5xx가 아닌 응답 / 전체 응답)을 재고, 0.99 미만이면 실패로 셉니다. 실패가 failureLimit 1을 넘으면, 즉 2번이 되면 Failed입니다.')}>
            <rect x={8} y={AN_Y} width={W - 16} height={78} rx={8} fill="none" stroke={MUTED} strokeWidth={1.1} pointerEvents="all" />
            <text x={18} y={AN_Y + 18} className={s.ts} style={{fontWeight: 700}}>
              AnalysisRun · 성공 조건 result[0] &gt;= 0.99 · failureLimit 1
            </text>
            <TipMark x={18} y={AN_Y + 18} text="AnalysisRun · 성공 조건 result[0] >= 0.99 · failureLimit 1" size={11.5} bold anchor="start" dy={3} />
          </g>
          {[0, 1, 2].map((i) => {
            const v = st.m[i];
            const x = 18 + i * 96;
            const has = v !== undefined;
            const ok = has && v >= 0.99;
            const color = !has ? MUTED : ok ? 'var(--vok)' : 'var(--vbad)';
            return (
              <g key={`m-${i}`} {...tipProps(has ? `측정 ${i + 1}: 성공률 ${v}. ${ok ? '0.99 이상이라 성공입니다.' : '0.99 미만이라 실패로 셉니다.'}` : `측정 ${i + 1}: 아직 재지 않았습니다.`)}>
                <rect x={x} y={AN_Y + 30} width={86} height={36} rx={6} fill={has ? tint(color, 14) : 'none'} stroke={color} strokeWidth={1.2} strokeDasharray={has ? undefined : '3 3'} pointerEvents="all" />
                <text x={x + 43} y={AN_Y + 45} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                  측정 {i + 1}
                </text>
                <text x={x + 43} y={AN_Y + 60} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: color}}>
                  {has ? v.toFixed(3) : '-'}
                </text>
              </g>
            );
          })}
          <g {...tipProps(st.phase ? `AnalysisRun 결과: ${st.phase}. 실패 ${failed}번.` : '아직 analysis 단계에 오지 않았습니다.')}>
            <rect x={312} y={AN_Y + 30} width={130} height={36} rx={6} fill="none" pointerEvents="all" />
            <text x={377} y={AN_Y + 45} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              실패 {failed}번 / 결과
            </text>
            <text
              x={377}
              y={AN_Y + 60}
              textAnchor="middle"
              className={s.ts}
              style={{fontWeight: 700, fill: st.phase === 'Failed' ? 'var(--vbad)' : st.phase === 'Successful' ? 'var(--vok)' : MUTED}}
            >
              {st.phase || '대기'}
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
      <div
        aria-live="polite"
        style={{
          marginTop: 8,
          padding: '8px 10px',
          border: '1px solid var(--ifm-color-emphasis-300)',
          borderRadius: 8,
          background: 'color-mix(in srgb, var(--ifm-color-emphasis-200) 35%, transparent)',
        }}
      >
        <div style={{fontSize: '0.85rem', fontWeight: 700}}>
          step {cur + 1} · {st.t}
        </div>
        <div style={{fontSize: '0.82rem', marginTop: 2}}>{st.msg}</div>
      </div>
      <Stats>
        <Stat label="step" value={`${cur + 1} / ${steps.length}`} />
        <Stat label="새 버전 파드" value={`${newCount}개`} />
        <Stat label="Rollout 상태" value={st.status} tone={st.status === 'Degraded' ? 'bad' : undefined} />
      </Stats>
    </Viz>
  );
}
