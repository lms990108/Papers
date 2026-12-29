import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark, textWidth} from '../../SvgTip';

// prefill 뒤에 decode를 한 token씩 자동 재생하며, KV cache가 있을 때와 없을 때를 위아래 두 줄로 비교한다.
// 칸 하나 = token 하나의 key 또는 value. 연산은 4x4 가중치 하나를 곱하는 단위로, token 하나에 32번(2 x 4x4 = 2 x 16)이다.
// 값: prompt 4 token, decode 4번(5~8번째 token). 캐시 있음 step당 32번, 없음은 (4 + j) x 32번.
//   누적(있음) = 128 + 32j = 160, 192, 224, 256 / 누적(없음) = 128 + sum 32(4 + i) = 288, 480, 704, 960
//   token 하나가 캐시에 남기는 수는 key 4 + value 4 = 8, 캐시에 쌓인 수 = 8 x (캐시에 있는 token 수)
//
// 장면(frame): prefill 1장 + decode마다 2장(before: 새 token이 들어옴 / calc: 계산 결과) = 9장.
//   before에서 캐시 없음 줄은 이전 K/V가 남아 있지 않아 전부 점선, calc에서 전부 주황으로 바뀌어 '다시 계산'이 보인다.
//
// 좌표 설계 (그리는 영역 480 x 256, viewBox는 폭 460으로 좌우 여백을 줄여 쓴다: Viz가 470 이상이면 가로 스크롤 상자로 바꿔 hover 풀이가 잘리기 때문)
//   가로: 칸 폭 50, 피치 58 -> x(c) = 8 + 58c (c = 0..7), 마지막 칸 끝 = 8 + 58 x 7 + 50 = 464 (오른쪽 여백 16)
//   세로: 구간 이름 y=14, 구간 선 y=21, token 이름 y=38
//         위 줄(캐시 있음) 제목 y=62, key 칸 y=70..94, value 칸 y=98..122
//         구분선 y=134
//         아래 줄(캐시 없음) 제목 y=156, key 칸 y=164..188, value 칸 y=192..216
//         범례 y=234..246 (견본 12 x 12), 글자 baseline y=244
//   제목은 왼쪽(최대 약 230px), 이번 연산 횟수는 오른쪽 끝(x=464, 약 110px)이라 겹치지 않는다.

const M = 4; // prompt token 수
const D = 4; // decode 횟수
const OPS = 32; // token 하나의 연산 횟수
const KV = 8; // token 하나가 캐시에 남기는 수 (key 4 + value 4)
const TOKENS = ['The', 'cat', 'sat', 'on', 'the', 'soft', 'mat', '.'];
const ORD = ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째'];

function buildFrames() {
  const frames = [];
  let accWith = M * OPS;
  let accWithout = M * OPS;
  frames.push({kind: 'prefill', L: M, cached: M, opsWith: M * OPS, opsWithout: M * OPS, accWith, accWithout});
  for (let j = 1; j <= D; j += 1) {
    const L = M + j;
    const before = {kind: 'before', j, L, cached: L - 1, opsWith: null, opsWithout: null, accWith, accWithout};
    accWith += OPS;
    accWithout += L * OPS;
    const calc = {kind: 'calc', j, L, cached: L, opsWith: OPS, opsWithout: L * OPS, accWith, accWithout};
    frames.push(before, calc);
  }
  return frames;
}

const FRAMES = buildFrames();
const LAST = FRAMES.length - 1;

function cacheState(f, c) {
  if (f.kind === 'prefill') return 'calc';
  if (c < f.L - 1) return 'cached';
  return f.kind === 'calc' ? 'calc' : 'none';
}

function noCacheState(f) {
  if (f.kind === 'prefill') return 'calc';
  return f.kind === 'calc' ? 'calc' : 'none';
}

function describe(f, idx) {
  if (f.kind === 'prefill') {
    return `준비: prompt ${M} token(${TOKENS.slice(0, M).join(' ')})을 prefill로 한꺼번에 읽었습니다. token마다 key 4개와 value 4개(수 8개)를 만들었고, 그림에서는 key 칸 하나와 value 칸 하나가 token 하나의 몫입니다. token 하나의 연산을 ${OPS}번으로 세면(4×4 가중치 16개에 곱셈과 덧셈을 한 번씩) ${M} token은 ${M} × ${OPS} = ${f.opsWith}번입니다. 이 시점에는 두 줄이 같습니다. 이제 decode로 token을 하나씩 이어 씁니다.`;
  }
  const ord = ORD[f.L - 1];
  const tok = TOKENS[f.L - 1];
  if (f.kind === 'before') {
    return `decode ${f.j}번째: ${ord} token(${tok})이 들어옵니다. 캐시 있음 줄에는 앞 ${f.L - 1} token의 key와 value가 캐시에 남아 있습니다(파랑). 캐시 없음 줄에는 남아 있는 것이 없어서 모든 칸이 점선입니다. ${ord} token의 칸은 아직 계산 전입니다.`;
  }
  const base = `decode ${f.j}번째 계산: 캐시 있음 줄은 ${ord} token의 key와 value만 새로 계산하고(주황) 앞 ${f.L - 1} token은 캐시에서 읽습니다(파랑). 연산은 ${OPS}번이고 캐시에는 수 ${KV * f.L}개(${KV} × ${f.L})가 쌓였습니다. 캐시 없음 줄은 앞 ${f.L - 1} token까지 ${f.L} token 전부를 다시 계산합니다(주황). 연산은 ${f.L} × ${OPS} = ${f.opsWithout}번입니다.`;
  if (idx === LAST) {
    return `${base} 정리: decode ${D}번이 끝났을 때 누적 연산은 캐시 있음 ${f.accWith}번, 캐시 없음 ${f.accWithout}번으로 ${(f.accWithout / f.accWith).toFixed(2)}배입니다. 길이가 길수록 차이가 커져서 본문 위쪽의 4,000 token 예에서는 약 470배가 됩니다. 대신 캐시는 token마다 수 ${KV}개를 메모리에 남깁니다. 메모리가 모자라 캐시를 지우면 아래 줄처럼 다시 계산해야 합니다(KV recomputation).`;
  }
  return base;
}

const W = 480;
const H = 256;
const VB_X = 6; // viewBox 왼쪽 시작점(내용은 x=8..464, 좌우 여백 2px)
const VB_W = 460;
const X0 = 8;
const PITCH = 58;
const CW = 50;
const CH = 24;
const colX = (c) => X0 + PITCH * c;

const STYLE = {
  calc: {stroke: 'var(--vb)', fill: 'color-mix(in srgb, var(--vb) 30%, var(--ifm-background-surface-color))', dash: 'none', weight: 700},
  cached: {stroke: 'var(--va)', fill: 'color-mix(in srgb, var(--va) 25%, var(--ifm-background-surface-color))', dash: 'none', weight: 400},
  none: {stroke: 'var(--ifm-color-emphasis-500)', fill: 'var(--ifm-background-surface-color)', dash: '4 3', weight: 400},
};

function Cell({x, y, label, state, show, still, tip}) {
  const st = STYLE[state];
  return (
    <g style={{opacity: show ? 1 : 0, pointerEvents: show ? undefined : 'none', transition: still ? 'none' : 'opacity 400ms ease'}} {...(show ? tip : {})}>
      <rect
        x={x}
        y={y}
        width={CW}
        height={CH}
        rx={5}
        strokeWidth={1.5}
        style={{fill: st.fill, stroke: st.stroke, strokeDasharray: st.dash, transition: still ? 'none' : 'fill 500ms ease, stroke 500ms ease'}}
      />
      <text x={x + CW / 2} y={y + CH / 2 + 4} textAnchor="middle" className={s.ts} style={{fontWeight: st.weight}}>{label}</text>
    </g>
  );
}

// 칸 하나의 hover 풀이: 어느 줄(캐시 있음/없음)에서 이 칸이 어떤 상태인지 말해 준다.
function cellTip(withCache, state, tok, label, f, c) {
  const what = `${tok}의 ${label}`;
  if (f.kind === 'prefill') return `${what}입니다. prompt를 prefill로 한꺼번에 읽으면서 계산한 값입니다.`;
  const fresh = c === f.L - 1;
  if (withCache) {
    if (state === 'cached') return `${what}입니다. 앞 step에서 계산해 캐시에 남겨 둔 값이라 이번에는 읽기만 합니다.`;
    if (state === 'calc') return `${what}입니다. 이번 step에 새로 계산한 값이고, 계산 뒤 캐시에 덧붙입니다.`;
    return `${what}입니다. 방금 들어온 token의 칸이라 아직 계산 전입니다.`;
  }
  if (state === 'calc') return fresh ? `${what}입니다. 이번에 들어온 token이라 새로 계산한 값입니다.` : `${what}입니다. 캐시가 없어서 앞 token인데도 이번에 다시 계산한 값입니다.`;
  return fresh ? `${what}입니다. 방금 들어온 token의 칸이라 아직 계산 전입니다.` : `${what}입니다. 캐시가 없어서 앞 step의 값이 남아 있지 않습니다. 이번에 다시 계산해야 합니다.`;
}

function Panel({title, color, counter, yTitle, yKey, yVal, states, L, still, f, withCache, tipProps, titleTip, counterTip}) {
  return (
    <g>
      <g {...tipProps(titleTip)}>
        <text x={X0} y={yTitle} className={s.t} style={{fill: color, fontWeight: 700}}>{title}</text>
        <TipMark x={X0} y={yTitle} text={title} bold anchor="start" />
      </g>
      <g {...tipProps(counterTip)}>
        <text x={X0 + 7 * PITCH + CW} y={yTitle} textAnchor="end" className={s.ts}>{counter}</text>
        <TipMark x={X0 + 7 * PITCH + CW} y={yTitle} w={textWidth(counter, 11.5)} anchor="end" />
      </g>
      {TOKENS.map((tok, c) => (
        <g key={`${tok}-${c}`}>
          <Cell x={colX(c)} y={yKey} label="key" state={states[c]} show={c < L} still={still} tip={tipProps(cellTip(withCache, states[c], tok, 'key', f, c))} />
          <Cell x={colX(c)} y={yVal} label="value" state={states[c]} show={c < L} still={still} tip={tipProps(cellTip(withCache, states[c], tok, 'value', f, c))} />
        </g>
      ))}
    </g>
  );
}

const STEP_MS = 2800;

export default function KvCacheAnim() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

  const idx = Math.min(i, LAST);
  const f = FRAMES[idx];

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
    const id = setInterval(() => setI((k) => (k >= LAST ? 0 : k + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const withStates = TOKENS.map((_, c) => cacheState(f, c));
  const withoutStates = TOKENS.map(() => noCacheState(f));
  const counter = (n) => (n === null ? '계산 전' : `이번 연산 ${n}번`);
  const last = idx === LAST;

  return (
    <Viz
      title="KV cache가 있을 때와 없을 때: decode를 한 token씩"
      caption="칸 하나는 token 하나의 key 또는 value입니다. 위 줄은 캐시를 쓰고, 아래 줄은 쓰지 않습니다. token이 하나 늘 때마다 어느 칸을 새로 계산하는지 보세요."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, idx - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(LAST, idx + 1)); }}>Next</Btn>
        <span className={s.ts}>{idx + 1} / {FRAMES.length}</span>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`${VB_X} 0 ${VB_W} ${H}`} className={s.svg} role="img" aria-label="prompt 4 token을 prefill한 뒤 decode를 한 token씩 하는 동안, 캐시가 있으면 새 token의 key와 value 한 칸씩만 계산하고, 캐시가 없으면 앞 token의 key와 value까지 매번 전부 다시 계산하는 모습">
        <g {...tipProps('처음 주어진 prompt 4 token입니다. prefill로 한꺼번에 읽으면서 key와 value를 만듭니다.')}>
          <rect x={X0} y={3} width={textWidth('prompt (prefill로 계산)', 11.5) + 4} height={15} fill="transparent" pointerEvents="all" />
          <text x={X0} y={14} className={s.ts}>prompt (prefill로 계산)</text>
          <TipMark x={X0} y={14} text="prompt (prefill로 계산)" size={11.5} anchor="start" />
        </g>
        <line x1={colX(0)} y1={21} x2={colX(3) + CW} y2={21} stroke="var(--ifm-color-emphasis-500)" />
        <g {...tipProps('그다음부터 token을 하나씩 이어 쓰는 구간입니다. 한 번에 token 하나가 붙고, 그림에서는 4번 반복합니다.')}>
          <rect x={colX(4)} y={3} width={textWidth('decode (한 token씩)', 11.5) + 4} height={15} fill="transparent" pointerEvents="all" />
          <text x={colX(4)} y={14} className={s.ts}>decode (한 token씩)</text>
          <TipMark x={colX(4)} y={14} text="decode (한 token씩)" size={11.5} anchor="start" />
        </g>
        <line x1={colX(4)} y1={21} x2={colX(7) + CW} y2={21} stroke="var(--ifm-color-emphasis-500)" />
        {TOKENS.map((tok, c) => (
          <g key={`h-${tok}-${c}`} style={{opacity: c < f.L ? 1 : 0, pointerEvents: c < f.L ? undefined : 'none', transition: still ? 'none' : 'opacity 400ms ease'}} {...(c < f.L ? tipProps(`${ORD[c]} token '${tok}'입니다. 아래 key 칸과 value 칸이 이 token의 몫입니다.`) : {})}>
            <rect x={colX(c)} y={26} width={CW} height={16} fill="transparent" pointerEvents="all" />
            <text x={colX(c) + CW / 2} y={38} textAnchor="middle" className={s.ts}>{tok}</text>
          </g>
        ))}

        <Panel
          title="캐시 있음: 새 token만 계산"
          color="var(--va)"
          counter={counter(f.opsWith)}
          yTitle={62}
          yKey={70}
          yVal={98}
          states={withStates}
          L={f.L}
          still={still}
          f={f}
          withCache
          tipProps={tipProps}
          titleTip="앞 token의 key와 value를 캐시에 남겨 두는 경우입니다. token이 붙을 때마다 새 token의 칸만 계산합니다."
          counterTip={`이번 step에 한 연산 횟수입니다. token 하나는 4×4 가중치 16개에 곱셈과 덧셈을 한 번씩 해서 2 × 16 = ${OPS}번으로 셉니다.`}
        />
        <line x1={X0} y1={134} x2={colX(7) + CW} y2={134} stroke="var(--ifm-color-emphasis-300)" />
        <Panel
          title="캐시 없음: 매번 전부 계산"
          color="var(--vbad)"
          counter={counter(f.opsWithout)}
          yTitle={156}
          yKey={164}
          yVal={192}
          states={withoutStates}
          L={f.L}
          still={still}
          f={f}
          withCache={false}
          tipProps={tipProps}
          titleTip="key와 value를 남겨 두지 않는 경우입니다. token이 붙을 때마다 앞 token까지 전부 다시 계산합니다."
          counterTip={`이번 step에 한 연산 횟수입니다. token 하나가 ${OPS}번이고, 다시 계산할 token이 늘어 step마다 커집니다.`}
        />

        <rect x={8} y={234} width={12} height={12} rx={3} strokeWidth={1.5} style={{fill: STYLE.calc.fill, stroke: STYLE.calc.stroke}} />
        <g {...tipProps('이번 step에 계산한 칸입니다. 캐시 있음 줄에서는 새 token의 칸뿐이고, 캐시 없음 줄에서는 token 전체입니다.')}>
          <rect x={26} y={233} width={textWidth('이번에 계산', 11.5) + 4} height={15} fill="transparent" pointerEvents="all" />
          <text x={26} y={244} className={s.ts}>이번에 계산</text>
          <TipMark x={26} y={244} text="이번에 계산" size={11.5} anchor="start" />
        </g>
        <rect x={132} y={234} width={12} height={12} rx={3} strokeWidth={1.5} style={{fill: STYLE.cached.fill, stroke: STYLE.cached.stroke}} />
        <g {...tipProps('앞 step에서 계산해 캐시에 남겨 둔 칸입니다. 다시 계산하지 않고 읽기만 합니다.')}>
          <rect x={150} y={233} width={textWidth('캐시에서 읽음', 11.5) + 4} height={15} fill="transparent" pointerEvents="all" />
          <text x={150} y={244} className={s.ts}>캐시에서 읽음</text>
          <TipMark x={150} y={244} text="캐시에서 읽음" size={11.5} anchor="start" />
        </g>
        <rect x={262} y={234} width={12} height={12} rx={3} strokeWidth={1.5} style={{fill: STYLE.none.fill, stroke: STYLE.none.stroke, strokeDasharray: STYLE.none.dash}} />
        <g {...tipProps('아직 계산하지 않았거나(방금 들어온 token), 캐시가 없어서 남아 있지 않은 칸입니다.')}>
          <rect x={280} y={233} width={textWidth('아직 없음, 남아 있지 않음', 11.5) + 4} height={15} fill="transparent" pointerEvents="all" />
          <text x={280} y={244} className={s.ts}>아직 없음, 남아 있지 않음</text>
          <TipMark x={280} y={244} text="아직 없음, 남아 있지 않음" size={11.5} anchor="start" />
        </g>
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="누적 연산 (캐시 있음)" value={`${f.accWith}번`} tone={last ? 'good' : undefined} />
        <Stat label="누적 연산 (캐시 없음)" value={`${f.accWithout}번`} tone={last ? 'bad' : undefined} />
        <Stat label="캐시에 쌓인 수 (캐시 있음)" value={`${KV * f.cached}개`} />
      </Stats>
      <Note>{describe(f, idx)}</Note>
    </Viz>
  );
}
