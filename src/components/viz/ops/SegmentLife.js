import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 한 shard 안의 segment가 쓰기 → refresh → 수정 → merge를 거치는 모습을 단계별로 따라간다.
// 문서 한 개를 칸 하나로 그린다. 숫자는 설명용이다(문서 단위).
//
// hover 풀이: SvgTip. viewBox가 470 이상이라 Viz가 svg의 바로 바깥 상자에 가로 스크롤(overflow)을 걸므로,
// svg는 안쪽 div에 넣고 tipWrap은 그 바깥에 둔다(툴팁이 잘리지 않게).
//
// 단계: 0 쓰기(버퍼) / 1 refresh / 2 더 쌓임 / 3 문서 수정 / 4 merge 진행 중 / 5 merge 완료

const W = 540;
const H = 372;
const CW = 22; // 문서 칸 폭
const CH = 28; // 문서 칸 높이
const GAP = 12; // segment 사이 간격
const X0 = 16;
const STEP_MS = 2400;

// 문서 이름. 앞의 세 segment는 불변이고, 수정된 b, d, h는 새 segment s4에 새 버전이 생긴다.
const SEGS = [
  {id: 's1', docs: ['a', 'b', 'c', 'd', 'e', 'f']},
  {id: 's2', docs: ['g', 'h', 'i', 'j']},
  {id: 's3', docs: ['k', 'l', 'm', 'n']},
  {id: 's4', docs: ['b′', 'd′', 'h′'], isNew: true},
];
const UPDATED = ['b', 'd', 'h'];
const MERGED = SEGS.flatMap((g) => g.docs).filter((d) => !UPDATED.includes(d)); // 살아 있는 문서 14개
const BUFFER = ['a', 'b', 'c', 'd', 'e', 'f'];
const PEAK = 31; // 17 + 14

const STEPS = [
  {
    title: '문서를 씁니다',
    note: '새 문서 6개가 쓰기 버퍼에 들어옵니다. 아직 검색되지 않고, 디스크의 segment도 없습니다.',
  },
  {
    title: 'refresh',
    note: 'refresh가 버퍼의 문서로 segment s1을 만듭니다. 이제 검색되고, segment는 한 번 만들어지면 고치지 않는 불변 파일입니다. 벡터 필드가 있으면 이 segment 안에 HNSW 그래프가 따로 만들어집니다.',
  },
  {
    title: 'segment가 쌓입니다',
    note: '쓰기와 refresh가 반복되어 작은 segment s2, s3이 생깁니다. 디스크 합계가 문서 14개입니다. knn 검색은 segment마다 그래프를 따로 탐색하므로 탐색 대상이 3개로 늘었습니다.',
  },
  {
    title: '문서를 수정합니다',
    note: 'b, d, h를 수정했습니다. 옛 문서(회색 빗금)는 지워지지 않고 삭제 표시만 붙어 s1, s2에 그대로 남습니다. 새 버전 b′, d′, h′는 새 segment s4에 쓰입니다. 수정했는데 디스크가 14개에서 17개로 늘었습니다.',
  },
  {
    title: 'merge 진행 중',
    note: 'merge가 s1~s4를 읽으며 삭제 표시가 없는 문서만 새 segment M으로 옮겨 씁니다. 끝나기 전에는 옛 segment를 지울 수 없어 옛 17개와 새 14개가 함께 있고, 디스크 합계가 31개로 최대입니다. 이 구간이 merge 임시 공간입니다.',
  },
  {
    title: 'merge 완료',
    note: '옛 segment 4개가 지워지고 M만 남았습니다. 삭제 표시된 문서 3개가 실제로 버려져 합계가 14개로 줄었고, 벡터 필드가 있어도 탐색할 segment가 1개입니다. 공간은 merge가 끝나야 돌아옵니다.',
  },
];
const MAXSTEP = STEPS.length - 1;

function stateOf(step) {
  const buffer = step === 0 ? BUFFER : [];
  // 디스크에 보이는 segment
  let segs = [];
  if (step === 1) segs = [SEGS[0]];
  if (step === 2) segs = SEGS.slice(0, 3);
  if (step >= 3 && step <= 4) segs = SEGS;
  const wasted = step >= 3 && step <= 4 ? UPDATED.length : 0;
  const merging = step === 4;
  const merged = step >= 4;
  let disk = 0;
  if (step === 1) disk = 6;
  else if (step === 2) disk = 14;
  else if (step === 3) disk = 17;
  else if (step === 4) disk = PEAK;
  else if (step === 5) disk = MERGED.length;
  let knn = 0;
  if (step === 1) knn = 1;
  else if (step === 2) knn = 3;
  else if (step === 3 || step === 4) knn = 4;
  else if (step === 5) knn = 1;
  return {buffer, segs, wasted, merging, merged, disk, knn};
}

const CELL_TIP = {
  buffer: (l) => `문서 ${l}: 쓰기 버퍼(메모리)에 막 들어온 문서입니다. 아직 segment가 아니라서 검색되지 않습니다.`,
  live: (l) => `문서 ${l}: 살아 있는 문서입니다. segment 안에 저장되어 있고 검색됩니다.`,
  dead: (l) => `문서 ${l}: 수정되면서 옛 버전이 된 문서입니다. segment는 불변이라 지우지 못하고 삭제 표시만 붙었고, merge가 끝나기 전에는 공간을 계속 차지합니다.`,
  fresh: (l) => `문서 ${l}: 수정으로 새로 쓰인 버전입니다. 기존 segment를 고치지 않고 새 segment s4에 쓰입니다.`,
  out: (l) => `문서 ${l}: merge가 삭제 표시 없는 문서만 골라 새 segment M으로 옮겨 쓴 칸입니다.`,
};
const TIP_BUFFER = '쓰기 버퍼는 refresh 전의 새 문서를 모아 두는 메모리 영역입니다. 여기 있는 문서는 아직 검색되지 않습니다. refresh는 기본 1초마다 일어납니다.';
const TIP_DISK = 'segment는 shard 안의 불변 파일 묶음입니다. 한 번 쓰면 고치지 않고, 문서를 수정하면 옛 문서에 삭제 표시만 하고 새 문서를 새 segment에 씁니다.';
const TIP_MERGE = 'merge는 작은 segment를 큰 segment로 합치고, 이때 삭제 표시된 문서를 실제로 버립니다. 백그라운드에서 자동으로 돕니다. 합치는 동안 옛 segment와 새 segment가 함께 있습니다.';
const TIP_TOTAL = '디스크 합계입니다. 칸 개수가 곧 디스크 사용량입니다. 파랑은 살아 있는 문서, 빗금은 삭제 표시만 된 문서, 보라는 merge가 새로 쓰는 segment입니다.';
const TIP_PEAK = 'merge 중 디스크가 가장 커지는 지점입니다. 옛 segment 17개와 새 segment 14개가 함께 있어 문서 31개 분량입니다.';
const TIP_HNSW = '벡터 필드가 있으면 segment마다 HNSW 그래프가 따로 만들어집니다. knn 검색은 segment마다 그래프를 각각 탐색하므로 segment가 많을수록 느립니다.';
const tipSeg = (id) => `segment ${id}: 한 번 만들어지면 고치지 않는 불변 파일 묶음입니다. 안의 문서에 삭제 표시를 할 수는 있어도 내용을 바꾸지는 못합니다.`;

function Cell({x, y, label, kind, tip}) {
  // kind: live | dead | fresh | out
  const fill =
    kind === 'dead'
      ? 'url(#seglife-hatch)'
      : kind === 'fresh'
        ? 'color-mix(in srgb, var(--vb) 30%, transparent)'
        : kind === 'out'
          ? 'color-mix(in srgb, var(--vc) 24%, transparent)'
          : 'color-mix(in srgb, var(--va) 22%, transparent)';
  const stroke =
    kind === 'dead' ? 'var(--vbad)' : kind === 'fresh' ? 'var(--vb)' : kind === 'out' ? 'var(--vc)' : 'var(--va)';
  return (
    <g {...tip}>
      <rect x={x} y={y} width={CW - 2} height={CH} rx={3} fill={fill} stroke={stroke} strokeWidth={1.2} pointerEvents="all" />
      <text
        x={x + (CW - 2) / 2}
        y={y + CH / 2 + 4}
        textAnchor="middle"
        className={s.ts}
        style={kind === 'dead' ? {fill: 'var(--ifm-color-emphasis-600)', textDecoration: 'line-through'} : undefined}
      >
        {label}
      </text>
    </g>
  );
}

function HnswTag({x, y, active, tip}) {
  const c = active ? 'var(--vc)' : 'var(--ifm-color-emphasis-500)';
  return (
    <g {...tip}>
      <rect x={x} y={y - 2} width={56} height={18} fill="transparent" />
      <circle cx={x + 5} cy={y + 8} r={3} fill={c} />
      <circle cx={x + 15} cy={y + 4} r={3} fill={c} />
      <circle cx={x + 15} cy={y + 13} r={3} fill={c} />
      <line x1={x + 5} y1={y + 8} x2={x + 15} y2={y + 4} stroke={c} />
      <line x1={x + 5} y1={y + 8} x2={x + 15} y2={y + 13} stroke={c} />
      <text x={x + 23} y={y + 12} className={s.ts}>HNSW</text>
      <TipMark x={x + 23} y={y + 12} text="HNSW" size={11.5} anchor="start" />
    </g>
  );
}

export default function SegmentLife() {
  const {tipProps, tipLayer} = useSvgTip();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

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
    const id = setInterval(() => setStep((v) => (v >= MAXSTEP ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const st = stateOf(step);
  const info = STEPS[step];

  // 디스크 합계 막대(문서 단위 → 픽셀)
  const BX = X0;
  const BW = W - 2 * X0;
  const unit = BW / PEAK;
  const live = st.disk - st.wasted - (st.merging ? MERGED.length : 0);
  const barSeg = [
    {n: live, fill: 'color-mix(in srgb, var(--va) 40%, transparent)', stroke: 'var(--va)'},
    {n: st.wasted, fill: 'url(#seglife-hatch)', stroke: 'var(--vbad)'},
    {n: st.merging ? MERGED.length : 0, fill: 'color-mix(in srgb, var(--vc) 40%, transparent)', stroke: 'var(--vc)'},
  ];
  let bx = BX;

  // 디스크 segment 위치 계산
  let sx = X0;
  const placed = st.segs.map((g) => {
    const x = sx;
    sx += g.docs.length * CW + GAP;
    return {g, x};
  });

  return (
    <Viz
      title="segment의 일생: 수정해도 디스크가 안 줄고, merge 중에는 늘어난다"
      caption="칸 하나가 문서 하나이고, 숫자는 설명용입니다(실제 크기가 아닌 문서 개수). 파랑은 살아 있는 문서, 주황은 수정으로 새로 쓰인 문서, 회색 빗금은 삭제 표시만 되고 공간을 차지하는 문서, 보라는 merge가 새로 쓰는 segment입니다. 단계를 넘기며 '디스크 합계' 막대가 언제 줄고 언제 늘어나는지 보세요."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(MAXSTEP, step + 1)); }}>다음 걸음</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>이전 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="한 shard 안에서 segment가 쓰기, refresh, 수정, merge를 거치며 디스크 합계가 변하는 모습">
        <defs>
          <pattern id="seglife-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="color-mix(in srgb, var(--ifm-color-emphasis-500) 25%, transparent)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--vbad)" strokeWidth="2" />
          </pattern>
        </defs>

        {/* 쓰기 버퍼 */}
        <g {...tipProps(TIP_BUFFER)}>
          <text x={X0} y={18} className={s.t}>쓰기 버퍼 (메모리)</text>
          <TipMark x={X0} y={18} text="쓰기 버퍼 (메모리)" anchor="start" />
        </g>
        <text x={W - X0} y={18} textAnchor="end" className={s.ts}>아직 검색되지 않음</text>
        <rect x={X0 - 4} y={24} width={W - 2 * X0 + 8} height={CH + 12} rx={6} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeDasharray="4 3" />
        {st.buffer.map((d, i) => (
          <Cell key={d} x={X0 + i * CW} y={30} label={d} kind="live" tip={tipProps(CELL_TIP.buffer(d))} />
        ))}

        {/* 디스크 segment */}
        <g {...tipProps(TIP_DISK)}>
          <text x={X0} y={92} className={s.t}>디스크의 segment (한 번 쓰면 수정 불가)</text>
          <TipMark x={X0} y={92} text="디스크의 segment (한 번 쓰면 수정 불가)" anchor="start" />
        </g>
        <rect x={X0 - 4} y={98} width={W - 2 * X0 + 8} height={84} rx={6} fill="none" stroke="var(--ifm-color-emphasis-300)" />
        {placed.map(({g, x}) => {
          const w = g.docs.length * CW;
          return (
            <g key={g.id}>
              <rect
                x={x - 3}
                y={104}
                width={w + 4}
                height={72}
                rx={5}
                fill="none"
                stroke={st.merging ? 'var(--vc)' : 'var(--ifm-color-emphasis-400)'}
                strokeDasharray={st.merging ? '4 3' : undefined}
                strokeWidth={st.merging ? 1.6 : 1}
              />
              {g.docs.map((d, i) => {
                const isDead = !g.isNew && UPDATED.includes(d) && step >= 3;
                const kind = isDead ? 'dead' : g.isNew ? 'fresh' : 'live';
                return <Cell key={d} x={x + i * CW} y={110} label={d} kind={kind} tip={tipProps(CELL_TIP[kind](d))} />;
              })}
              <g {...tipProps(tipSeg(g.id))}>
                <rect x={x} y={110 + CH + 1} width={28} height={14} fill="transparent" />
                <text x={x} y={110 + CH + 12} className={s.ts}>{g.id}</text>
                <TipMark x={x} y={110 + CH + 12} text={g.id} size={11.5} anchor="start" />
              </g>
              <HnswTag x={x} y={110 + CH + 18} active tip={tipProps(TIP_HNSW)} />
            </g>
          );
        })}
        {st.segs.length === 0 ? (
          <text x={X0 + 4} y={146} className={s.ts}>{step === 5 ? '옛 segment 4개는 모두 삭제됨' : 'segment 없음'}</text>
        ) : null}

        {/* merge가 새로 쓰는 segment */}
        <g {...tipProps(TIP_MERGE)}>
          <text x={X0} y={206} className={s.t}>merge가 새로 쓰는 segment</text>
          <TipMark x={X0} y={206} text="merge가 새로 쓰는 segment" anchor="start" />
        </g>
        <rect x={X0 - 4} y={212} width={W - 2 * X0 + 8} height={68} rx={6} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeDasharray={st.merged ? undefined : '4 3'} />
        {st.merged ? (
          <g>
            <rect x={X0 - 3} y={218} width={MERGED.length * CW + 4} height={CH + 28} rx={5} fill="none" stroke="var(--vc)" strokeWidth={step === 5 ? 1.2 : 1.6} strokeDasharray={step === 4 ? '4 3' : undefined} />
            {MERGED.map((d, i) => (
              <Cell key={d} x={X0 + i * CW} y={224} label={d} kind="out" tip={tipProps(CELL_TIP.out(d))} />
            ))}
            <g {...tipProps('segment M: merge가 새로 만드는 segment입니다. 끝나기 전에는 옛 segment를 지울 수 없어서 옛 것과 함께 디스크를 차지합니다.')}>
              <rect x={X0} y={224 + CH + 1} width={70} height={14} fill="transparent" />
              <text x={X0} y={224 + CH + 12} className={s.ts}>M{step === 4 ? ' (쓰는 중)' : ''}</text>
              <TipMark x={X0} y={224 + CH + 12} text={`M${step === 4 ? ' (쓰는 중)' : ''}`} size={11.5} anchor="start" />
            </g>
            <HnswTag x={X0 + 84} y={224 + CH + 2} active tip={tipProps(TIP_HNSW)} />
          </g>
        ) : (
          <text x={X0 + 4} y={256} className={s.ts}>merge 시작 전</text>
        )}

        {/* 디스크 합계 막대 */}
        <g {...tipProps(TIP_TOTAL)}>
          <text x={X0} y={296} className={s.t}>디스크 합계</text>
          <TipMark x={X0} y={296} text="디스크 합계" anchor="start" />
        </g>
        <g {...tipProps(TIP_PEAK)}>
          <text x={W - X0} y={296} textAnchor="end" className={s.ts}>점선이 merge 중 최대치(문서 {PEAK}개)</text>
          <TipMark x={W - X0} y={296} text={`점선이 merge 중 최대치(문서 ${PEAK}개)`} size={11.5} anchor="end" />
        </g>
        <rect x={BX} y={304} width={BW} height={20} rx={4} fill="var(--ifm-color-emphasis-100)" />
        {barSeg.map((b, i) => {
          if (b.n <= 0) return null;
          const x = bx;
          bx += b.n * unit;
          const tip = [
            '살아 있는 문서가 차지하는 디스크입니다. 문서 하나가 한 칸입니다.',
            '삭제 표시만 되고 아직 지워지지 않은 옛 문서가 차지하는 디스크입니다. merge가 끝나야 돌아옵니다.',
            'merge가 새 segment M에 옮겨 쓰는 문서가 차지하는 디스크입니다. 옛 segment가 안 지워진 채 겹쳐 있어서 합계가 커집니다.',
          ][i];
          return <rect key={i} x={x} y={304} width={b.n * unit} height={20} fill={b.fill} stroke={b.stroke} strokeWidth={1} {...tipProps(tip)} />;
        })}
        <line x1={BX + BW} y1={300} x2={BX + BW} y2={328} stroke="var(--vbad)" strokeDasharray="3 2" />
        <line x1={BX + BW} y1={298} x2={BX + BW} y2={330} stroke="transparent" strokeWidth={12} pointerEvents="stroke" {...tipProps(TIP_PEAK)} />
        <text x={X0} y={346} className={s.ts}>파랑 = 살아 있는 문서, 빗금 = 삭제 표시만 됨, 보라 = merge가 쓰는 segment</text>
        <text x={X0} y={362} className={s.ts}>HNSW 아이콘 = 벡터 필드가 있을 때 segment마다 따로 있는 그래프</text>
      </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="단계" value={`${step + 1} / ${MAXSTEP + 1}`} />
        <Stat label="디스크 합계" value={`${st.disk}개`} tone={st.disk === PEAK ? 'bad' : step === 5 ? 'good' : undefined} />
        <Stat label="삭제 표시된 문서(낭비)" value={`${st.wasted}개`} tone={st.wasted > 0 ? 'bad' : undefined} />
        <Stat label="knn이 탐색하는 segment" value={`${st.knn}개`} />
      </Stats>
      <Note><b>{info.title}.</b> {info.note}</Note>
    </Viz>
  );
}
