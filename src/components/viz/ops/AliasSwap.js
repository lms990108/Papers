import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 재색인(blue-green) 한 번을 단계별로 재생한다. 임베딩 모델을 A에서 B로 바꾸는 경우를 가정한다.
// 위쪽: 질의 쪽 (앱 -> 질의 임베딩 -> alias -> 인덱스), 아래쪽: 적재 쪽 (원본 텍스트 -> 재임베딩 -> v2).
// 파랑 = chunks_v1 + 모델 A, 초록 = chunks_v2 + 모델 B, 주황 = 지금 질의가 가는 길.

const W = 520;
const H = 312;
const STEP_MS = 2400;
const BATCHES = 10;

const BLUE = 'var(--va)';
const GREEN = 'var(--vok)';
const ORANGE = 'var(--vb)';
const RED = 'var(--vbad)';
const GREY = 'var(--ifm-color-emphasis-500)';
const tint = (c, p = 12) => `color-mix(in srgb, ${c} ${p}%, transparent)`;

// 단계 목록. 게이트 결과(통과/실패)에 따라 마지막 두 단계가 갈라진다.
const COMMON = [
  {
    key: 'serve',
    title: '① 서비스 중',
    line: '질의 → alias → v1',
    done: 0,
    note: '앱은 인덱스 이름이 아니라 alias chunks만 씁니다. alias가 chunks_v1을 가리키고, 질의 벡터도 chunks_v1에 들어 있는 벡터도 모델 A로 만든 것입니다.',
  },
  {
    key: 'load',
    title: '② v2 적재 중',
    line: '질의는 계속 v1로',
    done: 4,
    note: 'chunks_v2를 옆에 새로 만들고, 원본 텍스트에서 전체를 모델 B로 다시 임베딩해 넣습니다. 이 동안 질의는 alias를 따라 계속 v1로 갑니다. batch마다 done을 기록해 두어서, 중간에 죽어도 done이 아닌 batch만 다시 합니다.',
  },
  {
    key: 'loaded',
    title: '② v2 적재 완료',
    line: 'alias는 아직 v1',
    done: BATCHES,
    note: '적재가 끝났지만 alias는 그대로 v1이고 사용자는 v2를 쓰지 않습니다. 모델 A로 만든 질의 벡터로 모델 B 인덱스를 검색하면 거리가 의미가 없어서, 질의는 인덱스와 같은 모델 쪽에만 갑니다.',
  },
  {
    key: 'gate',
    title: '③ 품질 게이트',
    line: 'v1·v2 recall 비교',
    done: BATCHES,
    note: 'alias를 옮기기 전에 건수를 대조하고, 정답 청크가 알려진 샘플 질의로 recall@k를 v1과 v2에서 비교합니다. 위에서 통과나 실패를 골라 다음 걸음을 보세요.',
  },
];
const PASS = [
  {
    key: 'swap',
    title: '④ alias 전환',
    line: '질의가 즉시 v2로',
    done: BATCHES,
    note: 'alias를 chunks_v1에서 chunks_v2로 한 요청에 원자적으로 옮깁니다. 질의 임베딩 모델도 같은 순간에 B로 바뀝니다(index_alias와 embed_model을 한 설정으로 배포). 문제가 생기면 alias만 되돌리면 되도록 v1은 잠시 남겨 둡니다.',
  },
  {
    key: 'drop',
    title: '⑤ v1 삭제',
    line: '안정 확인 뒤 정리',
    done: BATCHES,
    note: '안정된 것을 확인한 뒤 chunks_v1을 지웁니다. 지운 다음에는 되돌릴 곳이 없으므로 이 시점이 롤백이 끝나는 때입니다.',
  },
];
const FAIL = [
  {
    key: 'fail',
    title: '④ 게이트 실패',
    line: 'alias 그대로, v2 폐기',
    done: BATCHES,
    note: '게이트에 실패하면 alias를 옮기지 않습니다. 질의는 처음부터 끝까지 v1이었으므로 사용자는 영향이 없습니다. v2는 서비스에 나간 적이 없으니 버리고, 원인을 고친 뒤 다시 만듭니다.',
  },
];
const stepsFor = (gate) => [...COMMON, ...(gate === 'pass' ? PASS : FAIL)];

function Box({x, y, w, h, l1, l2, l3, c, fill, dashed, faded, c3, tip}) {
  const cx = x + w / 2;
  const n = [l1, l2, l3].filter(Boolean).length;
  const top = y + h / 2 - ((n - 1) * 17) / 2 + 4.5;
  return (
    <g opacity={faded ? 0.55 : 1} {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={fill} stroke={c} strokeWidth={2} strokeDasharray={dashed ? '5 4' : undefined} pointerEvents="all" />
      {[l1, l2, l3].filter(Boolean).map((t, i) => (
        <text
          key={i}
          x={cx}
          y={top + i * 17}
          textAnchor="middle"
          className={i === 0 ? s.t : s.ts}
          style={i === 0 ? {fontWeight: 700} : i === 2 && c3 ? {fill: c3, fontWeight: 700} : undefined}
        >
          {t}
        </text>
      ))}
      {tip ? <TipMark x={cx} y={top} text={l1} bold /> : null}
    </g>
  );
}

// hover 풀이
const TIP = {
  queryLabel: '질의 쪽은 사용자 질문이 들어와 검색 결과가 나가는 길입니다. 재색인 중에도 이 길은 끊기지 않습니다.',
  loadLabel: '적재 쪽은 새 인덱스를 채우는 길입니다. 사용자 질의와 따로 움직이고, 게이트를 통과하기 전에는 질의에 영향을 주지 않습니다.',
  app: '검색을 요청하는 앱입니다. 인덱스 이름이 아니라 alias 이름 chunks만 알고 있어서, 뒤에서 인덱스가 바뀌어도 코드를 고치지 않습니다.',
  embed: '사용자 질문을 벡터로 바꾸는 단계입니다. 인덱스 안의 벡터와 같은 모델로 만들어야 거리가 의미가 있습니다.',
  alias: 'alias는 인덱스에 붙인 별명입니다. 앱은 chunks라고만 부르고, chunks가 어느 인덱스를 가리킬지는 운영자가 한 요청으로 바꿉니다.',
  v1: 'chunks_v1은 지금까지 서비스하던 인덱스입니다. 모델 A로 만든 벡터가 들어 있습니다.',
  v2: 'chunks_v2는 옆에 새로 만드는 인덱스입니다. 모델 B로 다시 만든 벡터를 채우고, 게이트를 통과하면 서비스를 넘겨받습니다.',
  source: '청크의 원문을 보관해 둔 저장소입니다. 모델을 바꾸면 여기서 읽어 다시 임베딩합니다. 옛 벡터는 새 모델과 섞을 수 없어 쓰지 않습니다.',
  reembed: '원문 전체를 모델 B로 다시 임베딩하는 단계입니다. 청크 1억 개면 속도에 따라 하루에서 며칠이 걸리는 작업이라 batch로 나눠 돌립니다.',
  batch: 'batch 한 칸은 문서 1만 건쯤을 묶은 작업 단위입니다. 색인이 확인응답을 준 뒤에 done으로 칠하므로, 중간에 죽어도 칠해지지 않은 칸만 다시 합니다. 실제로는 1,000칸인 것을 10칸으로 줄여 그렸습니다.',
};
const tipAliasLine = (to, on) =>
  on
    ? `지금 질의가 가는 길입니다. alias chunks가 chunks_${to}를 가리킵니다.`
    : `alias가 가리킬 수 있지만 지금은 가리키지 않는 길입니다.`;
const tipLoadLine = (on) =>
  on
    ? '원문에서 새 인덱스로 벡터가 채워지고 있습니다.'
    : '적재가 끝났거나 아직 시작하지 않아 지금은 흐르지 않는 길입니다.';

export default function AliasSwap() {
  const [gate, setGate] = useState('pass');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

  const steps = stepsFor(gate);
  const last = steps.length - 1;

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setStep((v) => (v >= last ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const choose = (g) => {
    setGate(g);
    setStep((v) => Math.min(v, 4));
  };

  const cur = steps[Math.min(step, last)];
  const pass = gate === 'pass';
  const swapped = pass && step >= 4;
  const failed = !pass && step >= 4;
  const v1Gone = pass && step >= 5;
  const target = swapped ? 'v2' : 'v1';
  const model = swapped ? 'B' : 'A';
  const modelColor = swapped ? GREEN : BLUE;
  const v2Exists = step >= 1;
  const loading = step === 1 || step === 2;

  // v2 상태 줄
  let v2State = '';
  let v2Color;
  if (step === 1) v2State = `적재 중 ${cur.done}/${BATCHES}`;
  else if (step === 2) v2State = '적재 완료';
  else if (step === 3) v2State = '게이트 확인 중';
  else if (failed) {
    v2State = '폐기';
    v2Color = RED;
  } else if (swapped) {
    v2State = '서비스 중';
    v2Color = GREEN;
  }
  let v1State = '서비스 중';
  if (swapped) v1State = '롤백용으로 유지';
  if (v1Gone) v1State = '삭제됨';

  const segs = Array.from({length: BATCHES}, (_, i) => i);
  const segW = (504 - 9 * 3) / BATCHES;

  const arrow = (id, c) => (
    <marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0 L10 5 L0 10 z" fill={c} />
    </marker>
  );

  return (
    <Viz
      title="무중단 재색인: alias 전환과 실패 시 되돌아갈 곳"
      caption="위쪽 줄이 질의 쪽, 아래쪽 줄이 적재 쪽입니다. 파랑은 chunks_v1과 모델 A, 초록은 chunks_v2와 모델 B이고, 주황 화살표가 지금 질의가 가는 길입니다. 아래 막대의 칸 하나는 batch 하나입니다(실제로는 1,000개인 것을 10개로 줄여 그렸습니다). 게이트 결과를 통과와 실패로 바꿔 가며, 적재가 끝나도 주황 화살표가 v1에서 움직이지 않는 것을 확인하세요."
    >
      <Controls>
        <span className={s.ts}>품질 게이트 결과</span>
        <Btn on={pass} onClick={() => choose('pass')}>통과</Btn>
        <Btn on={!pass} onClick={() => choose('fail')}>실패</Btn>
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(last, step + 1)); }}>다음 걸음</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>이전 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label={`재색인 단계 ${cur.title}. alias chunks는 chunks_${target}를 가리키고 질의 임베딩 모델은 ${model}입니다.`}
      >
        <defs>
          {arrow('as-o', ORANGE)}
          {arrow('as-g', GREY)}
          {arrow('as-k', GREEN)}
        </defs>

        <g {...tipProps(TIP.queryLabel)}>
          <text x={8} y={14} className={s.ts}>질의 쪽</text>
          <TipMark x={8} y={14} text="질의 쪽" size={11.5} anchor="start" />
        </g>
        <g {...tipProps(TIP.loadLabel)}>
          <text x={8} y={194} className={s.ts}>적재 쪽</text>
          <TipMark x={8} y={194} text="적재 쪽" size={11.5} anchor="start" />
        </g>

        {/* 질의 쪽 */}
        <Box x={8} y={22} w={64} h={56} l1="앱" c={GREY} fill="transparent" tip={tipProps(TIP.app)} />
        <Box x={92} y={22} w={100} h={56} l1="질의 임베딩" l2={`모델 ${model}`} c={modelColor} fill={tint(modelColor)} c3={modelColor} tip={tipProps(TIP.embed)} />
        <Box x={212} y={22} w={100} h={56} l1="alias" l2="chunks" c={ORANGE} fill={tint(ORANGE, 14)} tip={tipProps(TIP.alias)} />
        <line x1={72} y1={50} x2={90} y2={50} stroke={ORANGE} strokeWidth={2} markerEnd="url(#as-o)" />
        <line x1={192} y1={50} x2={210} y2={50} stroke={ORANGE} strokeWidth={2} markerEnd="url(#as-o)" />

        {/* alias가 가리킬 수 있는 길(점선)과 지금 가리키는 길(주황) */}
        {v2Exists && !failed ? (
          <path d="M312 50 H342 V150 H370" fill="none" stroke={target === 'v2' ? ORANGE : GREY} strokeWidth={target === 'v2' ? 3.5 : 1.5} strokeDasharray={target === 'v2' ? undefined : '4 4'} markerEnd={`url(#${target === 'v2' ? 'as-o' : 'as-g'})`} />
        ) : null}
        {v2Exists && !failed ? (
          <path d="M312 50 H342 V150 H370" fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps(tipAliasLine('v2', target === 'v2'))} />
        ) : null}
        {!v1Gone ? (
          <line x1={312} y1={50} x2={370} y2={50} stroke={target === 'v1' ? ORANGE : GREY} strokeWidth={target === 'v1' ? 3.5 : 1.5} strokeDasharray={target === 'v1' ? undefined : '4 4'} markerEnd={`url(#${target === 'v1' ? 'as-o' : 'as-g'})`} />
        ) : null}
        {!v1Gone ? (
          <line x1={312} y1={50} x2={370} y2={50} stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps(tipAliasLine('v1', target === 'v1'))} />
        ) : null}

        <Box
          x={372}
          y={22}
          w={140}
          h={64}
          l1="chunks_v1"
          l2="모델 A 벡터"
          l3={v1State}
          c={BLUE}
          fill={v1Gone ? 'transparent' : tint(BLUE)}
          dashed={v1Gone}
          faded={swapped || v1Gone}
          c3={swapped && !v1Gone ? ORANGE : undefined}
          tip={tipProps(TIP.v1)}
        />

        <Box
          x={372}
          y={118}
          w={140}
          h={64}
          l1="chunks_v2"
          l2={v2Exists ? '모델 B 벡터' : '아직 없음'}
          l3={v2Exists ? v2State : undefined}
          c={failed ? RED : GREEN}
          fill={v2Exists && !failed ? tint(GREEN) : 'transparent'}
          dashed={!v2Exists || failed}
          faded={!v2Exists || failed}
          c3={v2Color}
          tip={tipProps(TIP.v2)}
        />

        {/* 단계 설명 */}
        <text x={8} y={116} className={s.t} style={{fontWeight: 700}}>{cur.title}</text>
        <text x={8} y={136} className={s.ts}>{cur.line}</text>
        <text x={8} y={154} className={s.ts} style={{fill: modelColor, fontWeight: 700}}>
          {`질의 벡터와 ${target === 'v1' ? 'v1' : 'v2'}가 모두 모델 ${model}`}
        </text>

        {/* 적재 쪽 */}
        <Box x={8} y={202} w={124} h={52} l1="원본 텍스트" l2="저장소" c={GREY} fill="transparent" tip={tipProps(TIP.source)} />
        <Box x={156} y={202} w={120} h={52} l1="전체 재임베딩" l2="모델 B" c={GREEN} fill={loading ? tint(GREEN, 18) : 'transparent'} faded={!loading} tip={tipProps(TIP.reembed)} />
        <line x1={132} y1={228} x2={154} y2={228} stroke={loading ? GREEN : GREY} strokeWidth={loading ? 3 : 1.5} markerEnd={`url(#${loading ? 'as-k' : 'as-g'})`} />
        {v2Exists ? (
          <path d="M276 228 H442 V184" fill="none" stroke={loading ? GREEN : GREY} strokeWidth={loading ? 3 : 1.5} markerEnd={`url(#${loading ? 'as-k' : 'as-g'})`} opacity={failed ? 0.4 : 1} />
        ) : null}
        {v2Exists ? (
          <path d="M276 228 H442 V184" fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps(tipLoadLine(loading))} />
        ) : null}

        {/* batch 체크포인트 진행 막대 */}
        <g {...tipProps(TIP.batch)}>
          <text x={8} y={278} className={s.ts}>v2 적재: batch 체크포인트(done)</text>
          <TipMark x={8} y={278} text="batch 체크포인트" size={11.5} anchor="start" dy={3} />
        </g>
        <text x={512} y={278} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>{`${cur.done}/${BATCHES}`}</text>
        {segs.map((i) => (
          <rect
            key={i}
            x={8 + i * (segW + 3)}
            y={286}
            width={segW}
            height={14}
            rx={3}
            fill={i < cur.done ? (failed ? tint(RED, 40) : GREEN) : 'var(--ifm-color-emphasis-100)'}
            stroke={i < cur.done ? 'none' : 'var(--ifm-color-emphasis-300)'}
            {...tipProps(i < cur.done ? `batch ${i + 1}: 색인이 확인응답을 줘서 done으로 기록된 칸입니다.` : `batch ${i + 1}: 아직 done이 아닌 칸입니다. 재시작하면 이런 칸만 다시 합니다.`)}
          />
        ))}
      </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="alias chunks가 가리킴" value={swapped ? 'chunks_v2' : 'chunks_v1'} tone={swapped ? 'good' : undefined} />
        <Stat label="질의 임베딩 모델" value={`모델 ${model}`} />
        <Stat label="v2 적재(batch)" value={`${cur.done} / ${BATCHES}`} tone={cur.done === BATCHES ? 'good' : undefined} />
      </Stats>
      <Note>{cur.note}</Note>
    </Viz>
  );
}
