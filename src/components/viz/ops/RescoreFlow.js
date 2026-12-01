import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {POINTS, QUERY, TRUTH, TRUTH_RADIUS, K, simulate} from './rescoreSim';

// 질문 하나에 대해 oversampling + rescoring이 어떻게 동작하는지 단계별로 재생한다.
// 0 정확한 top 10(정답) -> 1 양자화 거리로 후보 C개 -> 2 원본으로 rescoring(또는 건너뜀)하고 상위 10개 반환 -> 3 놓친 정답이 누락인지 순서 밀림인지.
// 점과 점마다의 양자화 오차는 rescoreSim.js의 고정 시드라 버튼을 눌러도 같은 점이 같은 오차를 가진다.
// 거칠기별 오차 크기(평면 한 변의 3%, 9%, 20%)는 설명용 값이다.
//
// 좌표 설계 (viewBox 520 x 340)
//   평면: x 6~346, y 0~340 (정사각형 340). 점 좌표 = 가장자리 여백 8 + 단위좌표 * 324 (가로세로 같은 배율이라 거리가 왜곡되지 않음)
//   오른쪽 패널 x 356~514: 단계 4줄(제목 y 18, 줄 y 44 + 28i), 범례 7줄(제목 y 168, 줄 y 190 + 20j, 마지막 y 310)

const W = 520;
const H = 340;
const PL = 6;
const PS = 340;
const SC = 324;
const STEP_MS = 2400;
const LAST = 3;
const X = (u) => PL + 8 + u * SC;
const Y = (u) => 8 + u * SC;
const BITS = [
  {b: 8, t: '8bit'},
  {b: 4, t: '4bit'},
  {b: 1, t: '1bit'},
];
const OVERS = [1, 3, 5];
const PX = 356;

export default function RescoreFlow() {
  const [bits, setBits] = useState(1);
  const [over, setOver] = useState(3);
  const [rescore, setRescore] = useState(true);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setStill(reduce);
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    if (step >= LAST) {
      setPlaying(false);
      return undefined;
    }
    const id = setTimeout(() => setStep((v) => Math.min(LAST, v + 1)), STEP_MS);
    return () => clearTimeout(id);
  }, [playing, step]);

  // 컨트롤을 바꾸면 처음부터 다시 재생한다(움직임을 줄인 환경에서는 결과 단계로 바로 간다).
  const change = (fn) => {
    fn();
    if (still) {
      setStep(LAST);
      setPlaying(false);
    } else {
      setStep(0);
      setPlaying(true);
    }
  };

  const sim = simulate(bits, over, rescore);
  const {C, candSet, retSet, truthSet, found, lost, slipped} = sim;
  const lostSet = new Set(lost);
  const slipSet = new Set(slipped);
  const candTruth = K - lost.length;

  const kind = (i) => {
    // 점 하나의 상태를 단계에서 파생
    const isTruth = truthSet.has(i);
    if (step >= 3 && isTruth && lostSet.has(i)) return 'lost';
    if (step >= 3 && isTruth && slipSet.has(i)) return 'slip';
    if (step >= 2 && retSet.has(i)) return isTruth ? 'okRet' : 'badRet';
    if (step >= 2 && candSet.has(i)) return 'candDim';
    if (step >= 1 && candSet.has(i)) return 'cand';
    return 'plain';
  };

  const dot = (k) => {
    switch (k) {
      case 'lost': return {r: 5.5, fill: 'var(--vbad)', op: 1};
      case 'slip': return {r: 5.5, fill: 'var(--vb)', op: 1};
      case 'okRet': return {r: 5.5, fill: 'var(--vok)', op: 1};
      case 'badRet': return {r: 5.5, fill: 'var(--vc)', op: 1};
      case 'candDim': return {r: 4, fill: 'var(--va)', op: 0.35};
      case 'cand': return {r: 4.5, fill: 'var(--va)', op: 0.85};
      default: return {r: 3.5, fill: 'var(--ifm-color-emphasis-400)', op: 1};
    }
  };

  const ringColor = (i) => {
    if (step >= 3 && lostSet.has(i)) return 'var(--vbad)';
    if (step >= 3 && slipSet.has(i)) return 'var(--vb)';
    return 'var(--vok)';
  };

  const stepRows = [
    '① 정답 top 10',
    `② 후보 ${C}개 뽑기`,
    rescore ? '③ rescoring해 10개' : '③ 앞 10개 반환',
    '④ 놓친 정답 보기',
  ];
  const legend = [
    {k: 'ring', c: 'var(--vok)', t: '정답 top 10'},
    {k: 'dot', c: 'var(--va)', t: '후보 안'},
    {k: 'dot', c: 'var(--ifm-color-emphasis-400)', t: '후보 밖'},
    {k: 'dot', c: 'var(--vok)', t: '반환(정답)'},
    {k: 'dot', c: 'var(--vc)', t: '반환(정답 아님)'},
    {k: 'dot', c: 'var(--vbad)', t: '누락(후보 밖)'},
    {k: 'dot', c: 'var(--vb)', t: '순서 밀림'},
  ];

  let note;
  if (step === 0) {
    note = `질문(주황 별)에서 가장 가까운 점 10개가 정답입니다(초록 고리). 점선 원 안이 정답 구역이고, 전수 비교로 구한 이 10개가 recall의 기준입니다.`;
  } else if (step === 1) {
    note = `양자화 거리(원래 거리에 점마다 고정된 오차를 더한 값)로 가까운 ${C}개를 후보(파랑)로 뽑았습니다. 오차 때문에 후보 경계가 점선 원과 어긋납니다. 정답 10개 중 ${candTruth}개가 후보 안에, ${lost.length}개가 후보 밖에 있습니다.`;
  } else if (step === 2) {
    note = rescore
      ? `후보 ${C}개의 원본을 읽어 정확한 거리로 다시 정렬하고 위 10개를 돌려줍니다. 후보 안에 있던 정답 ${candTruth}개는 모두 결과에 들어옵니다.`
      : `rescoring이 꺼져 있어 원본은 읽지 않고, 양자화 거리 순서의 앞 10개를 그대로 돌려줍니다. 후보를 ${C}개로 넓혀도 그중 앞 10개만 쓰므로 순서 오차가 결과에 남습니다.`;
  } else {
    const parts = [`정답 10개 중 ${found.length}개를 되찾았습니다(recall ${found.length}/10).`];
    if (lost.length) parts.push(`빨강 ${lost.length}개는 후보 밖이라 누락입니다. rescoring을 켜도 되살릴 수 없고 후보를 넓혀야 줄어듭니다.`);
    if (slipped.length) parts.push(`주황 ${slipped.length}개는 후보 안에 있었지만 순서가 밀려 앞 10개에 못 들었습니다. rescoring이 이 경우를 되살립니다.`);
    if (!lost.length && !slipped.length) parts.push('놓친 정답이 없습니다.');
    note = parts.join(' ');
  }

  const showFrom = (n, v) => (step >= n ? v : '—');

  return (
    <Viz
      title="양자화 거리로 후보를 뽑고 원본으로 다시 점수 내기"
      caption="2차원 평면의 점이 벡터이고, 주황 별이 질문입니다. 초록 고리는 정확한 거리로 가까운 정답 10개입니다. 양자화 거칠기별 오차의 크기(8bit 3%, 4bit 9%, 1bit 20%)는 설명용 값이며 실제 값이 아닙니다. 1bit에서 oversampling을 1배, 3배, 5배로 바꾸고 rescoring을 껐다 켜서, 빨강(누락)과 주황(순서 밀림)이 각각 언제 사라지는지 보세요."
    >
      <Controls>
        <span className={s.ts}>양자화</span>
        {BITS.map((o) => (
          <Btn key={o.b} on={bits === o.b} onClick={() => change(() => setBits(o.b))}>{o.t}</Btn>
        ))}
        <span className={s.ts}>oversampling</span>
        {OVERS.map((o) => (
          <Btn key={o} on={over === o} onClick={() => change(() => setOver(o))}>{o}배</Btn>
        ))}
        <Btn on={rescore} onClick={() => change(() => setRescore(!rescore))}>rescoring {rescore ? '켬' : '끔'}</Btn>
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(LAST, step + 1)); }}>다음 걸음</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>이전 걸음</Btn>
        <Btn onClick={() => { setStep(0); setPlaying(!still); }}>처음으로</Btn>
      </Controls>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="평면의 점에서 양자화 거리로 후보를 뽑고 원본으로 다시 점수를 내는 과정">
        <rect x={PL} y={0.5} width={PS - 1} height={PS - 1} rx={6} fill="color-mix(in srgb, var(--ifm-color-emphasis-200) 40%, transparent)" stroke="var(--ifm-color-emphasis-300)" />
        <circle cx={X(QUERY[0])} cy={Y(QUERY[1])} r={TRUTH_RADIUS * SC} fill="var(--vok)" fillOpacity={0.06} stroke="var(--vok)" strokeDasharray="4 4" strokeOpacity={0.8} />
        {POINTS.map((p, i) => {
          const d = dot(kind(i));
          return <circle key={i} cx={X(p[0])} cy={Y(p[1])} r={d.r} fill={d.fill} fillOpacity={d.op} />;
        })}
        {TRUTH.map((i) => (
          <circle key={`r${i}`} cx={X(POINTS[i][0])} cy={Y(POINTS[i][1])} r={9} fill="none" stroke={ringColor(i)} strokeWidth={2.2} />
        ))}
        <polygon
          points={starPoints(X(QUERY[0]), Y(QUERY[1]), 11, 4.6)}
          fill="var(--vb)"
          stroke="#fff"
          strokeWidth={1.2}
        />

        <text x={PX} y={18} className={s.t} style={{fontWeight: 700}}>단계</text>
        {stepRows.map((t, i) => (
          <g key={i}>
            <rect
              x={PX - 4}
              y={28 + 28 * i}
              width={162}
              height={24}
              rx={5}
              fill={i === step ? 'color-mix(in srgb, var(--va) 16%, transparent)' : 'none'}
              stroke={i === step ? 'var(--va)' : 'none'}
            />
            <text x={PX + 2} y={45 + 28 * i} className={s.t} style={{fontSize: 12.5, fontWeight: i === step ? 700 : 400, opacity: i <= step ? 1 : 0.5}}>{t}</text>
          </g>
        ))}
        <text x={PX} y={166} className={s.t} style={{fontWeight: 700}}>범례</text>
        {legend.map((l, j) => (
          <g key={j}>
            {l.k === 'ring' ? (
              <circle cx={PX + 8} cy={187 + 20 * j} r={6.5} fill="none" stroke={l.c} strokeWidth={2} />
            ) : (
              <circle cx={PX + 8} cy={187 + 20 * j} r={5} fill={l.c} />
            )}
            <text x={PX + 24} y={191 + 20 * j} className={s.ts} style={{fontSize: 12}}>{l.t}</text>
          </g>
        ))}
      </svg>
      <Stats>
        <Stat label="후보 수" value={showFrom(1, `${C}개`)} />
        <Stat label="원본 읽기" value={showFrom(2, rescore ? `${C}번` : '0번')} />
        <Stat label="되찾은 정답" value={showFrom(2, `${found.length} / ${K}`)} tone={step >= 2 ? (found.length === K ? 'good' : 'bad') : undefined} />
        <Stat label="누락 / 순서 밀림" value={showFrom(3, `${lost.length} / ${slipped.length}`)} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}

function starPoints(cx, cy, ro, ri) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? ro : ri;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}
