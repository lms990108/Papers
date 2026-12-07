import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {BASE, BLOCK, TAIL, CACHED, SCENARIOS, lookup} from './prefixMatchSim';
import {useSvgTip, TipMark} from '../SvgTip';

// 이전 요청이 남긴 block 사슬(위)과 이번 요청의 사슬(아래)을 앞에서부터 한 블록씩 비교한다.
// 블록 하나 = 4 token, hash는 (앞 블록 hash, 이 블록 내용)으로 만든다. 계산은 prefixMatchSim.js에 있다.

const W = 460;
const X0 = 6;
const PITCH = 37;
const BW = 34;
const BH = 44;
const YA = 26; // 저장된 사슬
const YB = 106; // 이번 요청
const STEP_MS = 1500;

const mix = (c, p) => `color-mix(in srgb, var(${c}) ${p}%, transparent)`;
const KIND = {
  hit: {fill: mix('--vok', 30), stroke: 'var(--vok)', tag: 'hit', tagColor: 'var(--vok)'},
  changed: {fill: mix('--vbad', 28), stroke: 'var(--vbad)', tag: 'miss', tagColor: 'var(--vbad)'},
  cascade: {fill: mix('--vb', 26), stroke: 'var(--vb)', tag: 'miss', tagColor: 'var(--vb)'},
  new: {fill: mix('--va', 18), stroke: 'var(--va)', tag: '새 내용', tagColor: 'var(--va)'},
};
const bx = (i) => X0 + i * PITCH;

// hover 설명
const KIND_OF = {T: '도구 정의', S: 'system prompt', U: 'user 메시지', A: 'assistant 응답', R: '도구 결과', D: '시각'};
const kindOf = (id) => KIND_OF[id[0]] || id;
const TIP_CHAIN = '이전 요청의 token 열을 4 token씩 잘라 블록으로 만들고 블록마다 hash를 붙여 저장해 둔 것입니다. 가득 찬 블록만 저장됩니다.';
const TIP_STORED = (id, hash) => `${id}: 저장된 블록입니다. ${kindOf(id)} 내용이고, 아래 ${hash}는 처음부터 이 블록까지를 대표하는 hash입니다.`;
const TIP_TAIL = `블록을 다 채우지 못한 마지막 ${TAIL} token입니다. 가득 찬 블록만 캐시하므로 같아도 매번 다시 계산합니다.`;
const TIP_UNSEEN = '아직 조회하지 않은 블록입니다. 걸음을 진행하면 앞에서부터 하나씩 hash를 계산해 저장된 목록에서 찾습니다.';
const TIP_SEEN = {
  hit: (r) => `${r.id}: hash ${r.hash}가 저장된 목록에 있어서 hit입니다. 이 블록의 key와 value는 다시 계산하지 않습니다.`,
  changed: (r) => `${r.id}: 내용이 저장된 것과 달라 처음으로 miss가 난 블록입니다. 사슬이 여기서 끊깁니다.`,
  cascade: (r) => `${r.id}: 내용은 저장된 블록과 같습니다. 그런데 hash에 앞 블록의 hash가 들어가므로 앞이 달라지면 이 블록의 hash도 ${r.hash}로 달라져 miss입니다.`,
  new: (r) => `${r.id}: 저장된 적 없는 새 내용이라 miss입니다. 새로 계산하고 저장합니다.`,
};
const TIP_HITLINE = '같은 자리의 저장된 블록과 hash가 같아서 그 블록의 key와 value를 그대로 씁니다.';
const TIP_CASCADELINE = '내용이 같은 블록이 저장돼 있지만 hash가 달라서 쓰지 못합니다.';

export default function PrefixMatch() {
  const [sid, setSid] = useState('time');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const sc = SCENARIOS.find((x) => x.id === sid);
  const res = lookup(sc.blocks);
  const n = res.rows.length;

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
    const id = setInterval(() => setStep((v) => (v >= n ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, n]);

  const choose = (id) => {
    setSid(id);
    setStep(0);
  };

  const shown = res.rows.slice(0, step);
  const hitsShown = shown.filter((r) => r.hit).length;
  const total = n * BLOCK + TAIL;
  const reuse = hitsShown * BLOCK;
  const done = step >= n;
  const finalReuse = res.hits * BLOCK;

  let note;
  if (step === 0) {
    note = `${sc.label}. 위 줄이 이전 요청이 저장해 둔 블록 사슬이고 아래 줄이 이번 요청입니다. 앞에서부터 블록 hash를 계산해 저장된 목록에 있는지 봅니다. 다음 걸음을 눌러 보세요.`;
  } else if (!done) {
    const r = res.rows[step - 1];
    const prev = step === 1 ? '비어 있는 시작값' : `앞 블록 hash ${res.rows[step - 2].hash}`;
    if (r.hit) {
      note = `블록 ${step}(${r.id}): hash ${r.hash} = H(${prev}, ${r.id}). 저장된 목록에 있어서 hit입니다. 이 블록의 key와 value는 다시 계산하지 않습니다.`;
    } else if (r.kind === 'cascade') {
      note = `블록 ${step}(${r.id}): 내용은 저장된 ${r.id}와 같지만 ${prev}가 달라서 hash가 ${r.hash}로 다릅니다. 저장된 목록에 없어 miss입니다. 앞에서 바뀐 것이 여기까지 번졌습니다.`;
    } else if (r.kind === 'changed') {
      note = `블록 ${step}(${r.id}): hash ${r.hash}는 저장된 목록에 없습니다. 이 블록의 내용이 저장된 것과 달라서 사슬이 여기서 끊깁니다.`;
    } else {
      note = `블록 ${step}(${r.id}): 처음 보는 내용이라 hash ${r.hash}가 저장된 목록에 없습니다. 새로 계산한 뒤 저장합니다.`;
    }
  } else {
    note = `${sc.why} 마지막 ${TAIL} token은 블록이 다 차지 않아 어느 경우에도 캐시하지 않습니다.`;
  }

  const {tipProps, tipLayer} = useSvgTip();
  const hitLine = (i) => (
    <g key={`l${i}`} {...tipProps(TIP_HITLINE)}>
      <line x1={bx(i) + BW / 2} y1={YA + BH} x2={bx(i) + BW / 2} y2={YB} stroke="var(--vok)" strokeWidth={2} />
      <line x1={bx(i) + BW / 2} y1={YA + BH} x2={bx(i) + BW / 2} y2={YB} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
    </g>
  );

  return (
    <Viz
      title="앞이 바뀌면 어디까지 hit인가"
      caption="블록 하나는 4 token이고 글자는 블록의 내용(T 도구 정의, S system, U user, A assistant, R 도구 결과, D 시각, 작은 따옴표는 고친 내용)입니다. 그 아래의 네 자리 값이 hash입니다. 시각 추가를 고른 채 끝까지 따라가 보세요. 내용이 그대로인 블록도 hash가 달라지는 것을 확인한 뒤, 같은 방법으로 다른 변경을 비교해 보세요."
    >
      <Controls>
        {SCENARIOS.map((x) => (
          <Btn key={x.id} on={sid === x.id} onClick={() => choose(x.id)}>
            {x.label}
          </Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(n, step + 1)); }}>다음 걸음</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>이전 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} 246`} className={s.svg} role="img" aria-label="이전 요청이 저장한 블록 hash 사슬과 이번 요청의 블록을 앞에서부터 비교해 어디까지 hit이고 어디부터 miss인지 보여 주는 그림">
        <g {...tipProps(TIP_CHAIN)}>
          <text x={X0} y={YA - 8} className={s.ts}>저장된 사슬 (이전 요청, 가득 찬 블록만)</text>
          <TipMark x={X0} y={YA - 8} text="저장된 사슬" size={11.5} anchor="start" dy={2.5} />
        </g>
        {BASE.map((id, i) => (
          <g key={`a${i}`} {...tipProps(TIP_STORED(id, CACHED[i]))}>
            <rect x={bx(i)} y={YA} width={BW} height={BH} rx={5} fill="var(--ifm-color-emphasis-100)" stroke="var(--ifm-color-emphasis-400)" />
            <text x={bx(i) + BW / 2} y={YA + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{id}</text>
            <text x={bx(i) + BW / 2} y={YA + 36} textAnchor="middle" className={s.ts}>{CACHED[i]}</text>
          </g>
        ))}
        <g {...tipProps(TIP_TAIL)}>
          <rect x={bx(BASE.length)} y={YA} width={22} height={BH} rx={5} fill="none" stroke="var(--ifm-color-emphasis-400)" strokeDasharray="3 3" pointerEvents="all" />
          <text x={bx(BASE.length) + 11} y={YA + 27} textAnchor="middle" className={s.ts}>{TAIL}</text>
        </g>

        {/* 연결선: hit는 같은 자리, 내용은 같은데 miss인 블록은 점선 */}
        {shown.map((r, i) => {
          if (r.hit) return hitLine(i);
          if (r.kind === 'cascade') {
            const j = BASE.indexOf(r.id);
            return (
              <g key={`l${i}`} {...tipProps(TIP_CASCADELINE)}>
                <line x1={bx(j) + BW / 2} y1={YA + BH} x2={bx(i) + BW / 2} y2={YB} stroke="var(--vb)" strokeWidth={1.8} strokeDasharray="4 3" />
                <line x1={bx(j) + BW / 2} y1={YA + BH} x2={bx(i) + BW / 2} y2={YB} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
              </g>
            );
          }
          return null;
        })}

        {res.rows.map((r, i) => {
          const seen = i < step;
          const k = KIND[r.kind];
          return (
            <g key={`b${i}`} {...tipProps(seen ? TIP_SEEN[r.kind](r) : TIP_UNSEEN)}>
              <rect
                x={bx(i)}
                y={YB}
                width={BW}
                height={BH}
                rx={5}
                fill={seen ? k.fill : 'var(--ifm-color-emphasis-100)'}
                stroke={seen ? k.stroke : 'var(--ifm-color-emphasis-300)'}
                strokeWidth={seen ? 2 : 1}
                strokeDasharray={seen && r.kind === 'new' ? '4 3' : undefined}
              />
              <text x={bx(i) + BW / 2} y={YB + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, opacity: seen ? 1 : 0.5}}>{r.id}</text>
              <text x={bx(i) + BW / 2} y={YB + 36} textAnchor="middle" className={s.ts} style={{opacity: seen ? 1 : 0.35}}>{seen ? r.hash : '····'}</text>
              {seen ? (
                <text x={bx(i) + BW / 2} y={YB + BH + 18} textAnchor="middle" className={s.ts} style={{fill: k.tagColor, fontWeight: 700}}>{k.tag}</text>
              ) : null}
            </g>
          );
        })}
        <g {...tipProps(TIP_TAIL)}>
          <rect x={bx(n)} y={YB} width={22} height={BH} rx={5} fill="none" stroke="var(--ifm-color-emphasis-400)" strokeDasharray="3 3" pointerEvents="all" />
          <text x={bx(n) + 11} y={YB + 27} textAnchor="middle" className={s.ts}>{TAIL}</text>
        </g>
        {done ? <text x={bx(n) + 11} y={YB + BH + 18} textAnchor="middle" className={s.ts}>캐시 안 됨</text> : null}
        {step > 0 && step <= n ? (
          <polygon points={`${bx(step - 1) + BW / 2},${YB - 3} ${bx(step - 1) + BW / 2 - 5},${YB - 11} ${bx(step - 1) + BW / 2 + 5},${YB - 11}`} fill="var(--vc)" />
        ) : null}
        <text x={X0} y={YB + BH + 40} className={s.ts}>이번 요청: {sc.label}</text>

        {/* 범례 */}
        {[
          ['hit', 'hit: hash가 저장돼 있음'],
          ['changed', '처음 달라진 블록'],
          ['cascade', '내용은 같지만 앞 때문에 miss'],
          ['new', '새 내용'],
        ].map(([kind, label], i) => {
          const k = KIND[kind];
          const x = X0 + (i % 2) * 222;
          const y = 202 + Math.floor(i / 2) * 20;
          return (
            <g key={kind}>
              <rect x={x} y={y} width={14} height={14} rx={3} fill={k.fill} stroke={k.stroke} strokeWidth={1.5} strokeDasharray={kind === 'new' ? '3 2' : undefined} />
              <text x={x + 20} y={y + 12} className={s.ts}>{label}</text>
            </g>
          );
        })}
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="걸음" value={`${step} / ${n}`} />
        <Stat label="재사용 token" value={`${reuse} / ${total}`} tone={reuse > 0 ? 'good' : undefined} />
        <Stat label="새로 계산할 token" value={done ? `${total - finalReuse}` : '조회 중'} tone={done && finalReuse < total / 2 ? 'bad' : undefined} />
        <Stat label="적중률" value={done ? `${Math.round((finalReuse / total) * 100)}%` : '—'} tone={done ? (finalReuse >= total / 2 ? 'good' : 'bad') : undefined} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}
