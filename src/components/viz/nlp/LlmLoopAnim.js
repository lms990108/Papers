import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// LLM이 글을 만드는 루프와 context window가 차오르는 과정을 자동으로 재생한다.
// 장면 1(작은 예): 입력 token -> 모델 -> 다음 token 후보의 비율 -> 하나 고름 -> 입력 뒤에 붙임 -> 반복.
//   예시 글은 본문의 "오늘 날씨 좋다"이고 window 한도는 설명용으로 정한 3칸이다.
//   비율은 본문과 같은 장난감 사전 네 단어(오늘, 날씨, 좋다, 나쁘다)에 점수를 주고 소프트맥스로 계산한다.
//     "오늘" 다음 자리: 점수 (0, ln3, 0, 0) -> 날씨 0.5 (본문의 0.5), 나머지 0.167씩
//     "날씨" 다음 자리: 점수 (0, 0, 2, 0)   -> 좋다 0.711 (본문의 0.711), 나머지 0.096씩
// 장면 2(에이전트 루프): 단계마다 도구 결과 2,000 token이 쌓이면 k번째 요청의 입력은 2,000 x k token.
//   한도 20,000 token은 설명용 값이다. 10번째 요청의 입력이 20,000이라 답을 쓸 칸이 남지 않는다.

const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const softmax = (sc) => {
  const e = sc.map((x) => Math.exp(x));
  const t = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / t);
};
const p3 = (p) => p.toFixed(3);

const VOCAB = ['오늘', '날씨', '좋다', '나쁘다'];
const R1 = softmax([0, Math.log(3), 0, 0]); // 날씨 0.500, 나머지 0.167
const R2 = softmax([0, 0, 2, 0]); // 좋다 0.711, 나머지 0.096
const LIMIT_A = 3;

const PROMPT = {word: '오늘', kind: 'prompt'};
const OUT1 = {word: '날씨', kind: 'out'};
const OUT2 = {word: '좋다', kind: 'out'};

function buildA() {
  const base = {pick: -1, newIdx: -1, bars: null, full: false};
  return [
    {...base, stage: 0, cells: [PROMPT], newIdx: 0,
      cap: `처음 입력은 "오늘" 한 token입니다. context window는 칸이 ${LIMIT_A}개인 장난감 한도이고, 입력이 1칸을 차지합니다.`},
    {...base, stage: 1, cells: [PROMPT], modelOn: true,
      cap: '모델이 window 안의 token을 전부 읽습니다. 지금은 "오늘" 하나뿐입니다.'},
    {...base, stage: 2, cells: [PROMPT], bars: R1,
      cap: `모델이 다음에 올 token 후보마다 비율을 냅니다. 날씨 ${p3(R1[1])}, 나머지 셋은 ${p3(R1[0])}씩이고 합은 1입니다.`},
    {...base, stage: 3, cells: [PROMPT], bars: R1, pick: 1,
      cap: '비율에서 token 하나를 고릅니다. 이 예에서는 가장 큰 칸인 "날씨"를 골랐습니다. 고르는 방법은 다음 token 문서에서 다룹니다.'},
    {...base, stage: 3, cells: [PROMPT, OUT1], bars: R1, pick: 1, newIdx: 1,
      cap: `고른 "날씨"를 입력 맨 뒤에 붙입니다. 모델이 만든 출력이지만 window에서는 입력과 같은 칸을 씁니다. 이제 ${LIMIT_A}칸 중 2칸을 씁니다.`},
    {...base, stage: 0, cells: [PROMPT, OUT1],
      cap: '다시 처음으로 돌아옵니다. 이번 입력은 "오늘", "날씨" 두 token입니다.'},
    {...base, stage: 1, cells: [PROMPT, OUT1], modelOn: true,
      cap: '모델이 "오늘", "날씨"를 처음부터 다시 읽습니다. token 하나를 만들 때마다 모델이 한 번씩 돕니다.'},
    {...base, stage: 2, cells: [PROMPT, OUT1], bars: R2,
      cap: `이번 비율은 좋다 ${p3(R2[2])}, 나머지 셋은 ${p3(R2[0])}씩입니다. 입력이 달라졌으니 비율도 달라집니다.`},
    {...base, stage: 3, cells: [PROMPT, OUT1], bars: R2, pick: 2,
      cap: '가장 큰 칸인 "좋다"를 고릅니다.'},
    {...base, stage: 3, cells: [PROMPT, OUT1, OUT2], bars: R2, pick: 2, newIdx: 2,
      cap: `"좋다"를 붙였습니다. window ${LIMIT_A}칸이 모두 찼습니다.`},
    {...base, stage: -1, cells: [PROMPT, OUT1, OUT2], full: true,
      cap: '한도에 도달했습니다. 모델이 더 쓰고 싶어도 token을 붙일 칸이 없어 루프가 여기서 멈춥니다. 입력(1칸)과 출력(2칸)이 같은 3칸을 나눠 썼습니다.'},
  ];
}

const STEP = 2000; // 단계마다 쌓이는 도구 결과 token
const SEG = 10; // 한도 안의 덩어리 수
const LIMIT_B = STEP * SEG;

function buildB() {
  const ph = [];
  let cum = 0;
  for (let k = 1; k <= SEG; k += 1) {
    const input = STEP * k;
    cum += input;
    const rem = LIMIT_B - input;
    let cap;
    if (k === 1) {
      cap = `1번째 요청입니다. 입력은 ${comma(input)} token이고 한도 ${comma(LIMIT_B)}까지 ${comma(rem)} token 남았습니다. 이 남은 칸에 모델의 답과 다음 도구 결과가 들어가야 합니다.`;
    } else if (k < SEG) {
      cap = `${k}번째 요청입니다. 앞에서 쌓인 것까지 전부 다시 보내므로 입력은 ${comma(STEP)} × ${k} = ${comma(input)} token이고, 한도까지 ${comma(rem)} token 남았습니다.`;
    } else {
      cap = `${k}번째 요청의 입력은 ${comma(STEP)} × ${k} = ${comma(input)} token으로 한도와 같습니다. 남은 칸이 0이라 모델이 답을 쓸 자리가 없습니다. 지금까지 보낸 입력의 합은 ${comma(cum)} token입니다.`;
    }
    ph.push({k, filled: k, input, rem, cum, over: false, cap});
  }
  ph.push({
    k: 11, filled: SEG, input: STEP * 11, rem: 0, cum, over: true,
    cap: `다음 도구 결과 ${comma(STEP)} token도 넣을 자리가 없습니다. 이 입력은 ${comma(STEP)} × 11 = ${comma(STEP * 11)} token으로 한도를 넘습니다. 그래서 이전 내용을 요약하거나 오래된 도구 결과를 지워 칸을 비워야 합니다.`,
  });
  return ph;
}

const STAGES = ['① 입력', '② 모델', '③ 비율', '④ 고름·붙임'];
const STAGE_TIPS = [
  'window 안에 있는 token 전체가 모델에 들어가는 입력입니다. 처음에는 "오늘" 하나입니다.',
  '모델이 window 안의 token을 처음부터 끝까지 읽습니다. token 하나를 만들 때마다 이 일을 한 번 합니다.',
  '모델이 다음에 올 token 후보마다 비율을 냅니다. 후보 전체의 합은 1입니다.',
  '비율에서 token 하나를 골라 입력 맨 뒤에 붙입니다. 그다음 ①로 돌아가 같은 일을 되풀이합니다.',
];
const STEP_MS = 2800;
const W = 460;

// 장면 1 좌표 설계 (viewBox 460 x 262)
//  단계 pill: y 4~30, x = 10 + i*112, 폭 104 (4개, 간격 8, 끝 x=450)
//  window 제목 y 50, 칸 3개: y 58~102, x = 10 / 160 / 310, 폭 140 (간격 10)
//  모델 상자: x 10~150, y 160~224. 화살표: x 152~184, y 192
//  비율 패널: x 186~450, y 130~250. 제목 y 148, 막대 행 y = 156 + 24*i (높이 16), 마지막 행 끝 y 244
//  막대 시작 x 244, 길이 = 비율 * 180 (최대 약 128), 값 글자는 막대 끝 + 6 (최대 x 약 380)
//  반복 안내 글자: x 10, y 244 (모델 상자 아래)
function SceneA({ph, still}) {
  const {tipProps, tipLayer} = useSvgTip();
  const tr = still ? 'none' : 'opacity 500ms ease';
  const trBox = still ? 'none' : 'fill 400ms ease, stroke 400ms ease, stroke-width 400ms ease';
  const colorOf = (kind) => (kind === 'prompt' ? 'var(--vc)' : 'var(--va)');
  const windowStroke = ph.full ? 'var(--vbad)' : 'var(--ifm-color-emphasis-300)';
  return (
    <div className={s.tipWrap}>
    <svg
      viewBox={`0 0 ${W} 262`}
      className={s.svg}
      style={{maxWidth: 520, margin: '0 auto', display: 'block'}}
      role="img"
      aria-label="입력 token이 모델을 지나 다음 token 후보의 비율이 되고, 하나를 골라 입력 뒤에 붙이는 일을 되풀이하며 context window 3칸이 차오르는 과정"
    >
      {STAGES.map((name, i) => {
        const on = ph.stage === i;
        return (
          <g key={`stage-${i}`} transform={`translate(${10 + i * 112}, 4)`} {...tipProps(STAGE_TIPS[i])}>
            <rect
              width={104}
              height={26}
              rx={13}
              style={{
                fill: on ? 'color-mix(in srgb, var(--va) 22%, var(--ifm-background-surface-color))' : 'var(--ifm-background-surface-color)',
                stroke: on ? 'var(--va)' : 'var(--ifm-color-emphasis-300)',
                strokeWidth: on ? 2.5 : 1,
                transition: trBox,
              }}
              pointerEvents="all"
            />
            <text x={52} y={18} textAnchor="middle" className={s.ts} style={{fontWeight: on ? 700 : 400}}>{name}</text>
            <TipMark x={52} y={18} text={name} size={11.5} bold={on} />
          </g>
        );
      })}

      <g {...tipProps(`context window는 모델이 한 번에 읽을 수 있는 token의 한도입니다. 실제 한도는 훨씬 크지만 설명하려고 ${LIMIT_A}칸으로 줄였습니다. 입력과 모델이 만든 출력이 같은 칸을 나눠 씁니다.`)}>
        <text x={10} y={50} className={s.ts}>context window: 한도 {LIMIT_A}칸 (설명용). 입력과 출력이 같은 칸을 씁니다.</text>
        <TipMark x={10} y={50} text={`context window: 한도 ${LIMIT_A}칸 (설명용).`} size={11.5} anchor="start" />
      </g>
      {[0, 1, 2].map((i) => {
        const c = ph.cells[i];
        const isNew = i === ph.newIdx;
        const col = c ? colorOf(c.kind) : 'var(--ifm-color-emphasis-400)';
        return (
          <g
            key={`cell-${i}`}
            transform={`translate(${10 + i * 150}, 58)`}
            {...tipProps(
              c
                ? c.kind === 'prompt'
                  ? `처음 입력한 token "${c.word}"입니다. window 한도 ${LIMIT_A}칸 중 1칸을 씁니다.`
                  : `모델이 만든 token "${c.word}"입니다. 만들어 붙이는 순간 입력과 같은 window 칸을 씁니다.`
                : '아직 비어 있는 칸입니다. 한도 3칸이 다 차면 더 붙일 수 없습니다.'
            )}
          >
            <rect
              width={140}
              height={44}
              rx={8}
              style={{
                fill: c ? `color-mix(in srgb, ${col} 18%, var(--ifm-background-surface-color))` : 'var(--ifm-background-surface-color)',
                stroke: ph.full ? 'var(--vbad)' : col,
                strokeWidth: isNew || ph.full ? 2.5 : 1.2,
                strokeDasharray: c ? 'none' : '4 3',
                transition: trBox,
              }}
              pointerEvents="all"
            />
            {c ? (
              <g>
                <text x={70} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{c.word}</text>
                <text x={70} y={37} textAnchor="middle" className={s.ts}>{c.kind === 'prompt' ? '처음 입력' : '모델이 만든 출력'}</text>
              </g>
            ) : (
              <text x={70} y={27} textAnchor="middle" className={s.ts}>빈 칸</text>
            )}
          </g>
        );
      })}
      <rect x={6} y={54} width={448} height={52} rx={10} fill="none" style={{stroke: windowStroke, strokeWidth: ph.full ? 2 : 0.8, transition: trBox}} />

      <g transform="translate(10, 160)" {...tipProps('모델은 window 안의 token 전체를 읽고 다음 token 후보의 비율을 냅니다. token 하나를 만들 때마다 한 번 돕니다.')}>
        <rect
          pointerEvents="all"
          width={140}
          height={64}
          rx={8}
          style={{
            fill: ph.modelOn ? 'color-mix(in srgb, var(--va) 22%, var(--ifm-background-surface-color))' : 'var(--ifm-background-surface-color)',
            stroke: ph.modelOn ? 'var(--va)' : 'var(--ifm-color-emphasis-300)',
            strokeWidth: ph.modelOn ? 2.5 : 1,
            transition: trBox,
          }}
        />
        <text x={70} y={28} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>모델</text>
        <text x={70} y={48} textAnchor="middle" className={s.ts}>window 전체를 읽음</text>
      </g>
      <g style={{opacity: ph.bars ? 1 : 0.25, transition: tr}}>
        <line x1={152} y1={192} x2={178} y2={192} stroke="var(--ifm-color-emphasis-500)" strokeWidth={2} />
        <polygon points="184,192 177,187 177,197" fill="var(--ifm-color-emphasis-500)" />
      </g>
      <g {...tipProps('고른 token을 붙인 입력으로 ①부터 다시 합니다. 칸이 다 찰 때까지 되풀이됩니다.')}>
        <text x={10} y={244} className={s.ts}>④ 다음에는 ①로 돌아가 반복</text>
        <TipMark x={10} y={244} text="④ 다음에는 ①로 돌아가 반복" size={11.5} anchor="start" />
      </g>

      <rect x={186} y={130} width={264} height={120} rx={8} style={{fill: 'var(--ifm-background-surface-color)', stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}} />
      <g {...tipProps('모델이 후보 단어마다 낸 비율입니다. 네 후보의 합은 1이고, 이 예는 네 단어만 둔 장난감 사전입니다.')}>
        <text x={196} y={148} className={s.ts} style={{fontWeight: 700}}>다음 token 후보의 비율</text>
        <TipMark x={196} y={148} text="다음 token 후보의 비율" size={11.5} bold anchor="start" />
      </g>
      {ph.pick >= 0 ? (
        <text x={442} y={148} textAnchor="end" className={s.ts} style={{fontWeight: 700, fill: 'var(--vok)'}}>고른 것: {VOCAB[ph.pick]}</text>
      ) : null}
      {VOCAB.map((w, i) => {
        const p = ph.bars ? ph.bars[i] : 0;
        const picked = ph.pick === i;
        const y = 156 + i * 24;
        const tp = tipProps(`${w}의 비율 ${p3(p)}입니다.${picked ? ' 가장 큰 칸이라 이 예에서는 이 token을 골랐습니다.' : ''}`);
        return (
          <g key={`bar-${w}`} {...(ph.bars ? tp : {})} style={{...(ph.bars ? tp.style : null), opacity: ph.bars ? 1 : 0, transition: tr, pointerEvents: ph.bars ? undefined : 'none'}}>
            <rect x={190} y={y - 3} width={256} height={22} rx={5} style={{fill: picked ? 'color-mix(in srgb, var(--vok) 16%, var(--ifm-background-surface-color))' : 'var(--ifm-background-surface-color)', stroke: picked ? 'var(--vok)' : 'var(--ifm-background-surface-color)', strokeWidth: 1.5}} />
            <text x={196} y={y + 12} className={s.t} style={{fontWeight: picked ? 700 : 400}}>{w}</text>
            <rect x={244} y={y} width={p * 180} height={16} rx={3} style={{fill: picked ? 'var(--vok)' : 'var(--vb)', stroke: 'none', strokeWidth: 0}} />
            <text x={244 + p * 180 + 6} y={y + 12} className={s.ts} style={{fontWeight: 700}}>{p3(p)}</text>
          </g>
        );
      })}
    </svg>
    {tipLayer}
    </div>
  );
}

// 장면 2 좌표 설계 (viewBox 460 x 172)
//  제목 y 16, 덩어리 10개: y 26~70, x = 10 + i*44, 폭 44 (끝 x=450), 덩어리 번호 y 86
//  남은 칸 괄호: y 98 (가로선), 설명 글자 x 10, y 118
//  한도 초과 상자: x 10~450, y 130~160 (11번째 결과가 못 들어감)
function SceneB({ph, still}) {
  const {tipProps, tipLayer} = useSvgTip();
  const trBox = still ? 'none' : 'fill 400ms ease, stroke 400ms ease, stroke-width 400ms ease';
  const bx = 10 + ph.filled * 44;
  const full = ph.rem === 0;
  return (
    <div className={s.tipWrap}>
    <svg
      viewBox={`0 0 ${W} 172`}
      className={s.svg}
      style={{maxWidth: 520, margin: '0 auto', display: 'block'}}
      role="img"
      aria-label="요청마다 도구 결과 2,000 token씩 context window에 쌓여 10번째 요청에서 한도 20,000 token에 도달하고 답을 쓸 칸이 없어지는 과정"
    >
      <g {...tipProps(`context window의 한도입니다. 설명하려고 ${comma(LIMIT_B)} token으로 정했고, 칸 하나가 도구 결과 ${comma(STEP)} token입니다. 실제 한도는 모델마다 다릅니다.`)}>
        <text x={10} y={16} className={s.ts}>context window: 한도 {comma(LIMIT_B)} token (설명용), 한 칸 = {comma(STEP)} token</text>
        <TipMark x={10} y={16} text={`context window: 한도 ${comma(LIMIT_B)} token (설명용)`} size={11.5} anchor="start" />
      </g>
      {Array.from({length: SEG}, (_, i) => {
        const on = i < ph.filled;
        const isNew = on && i === ph.filled - 1 && !ph.over;
        return (
          <g
            key={`seg-${i}`}
            transform={`translate(${10 + i * 44}, 26)`}
            {...tipProps(
              on
                ? `${i + 1}번째 도구 결과 ${comma(STEP)} token입니다. 에이전트 루프는 매 요청에 앞의 결과를 전부 다시 보내므로 이 칸은 ${i + 1}번째 요청부터 계속 입력에 들어 있습니다.`
                : `아직 비어 있는 칸입니다. ${i + 1}번째 도구 결과(${comma(STEP)} token)가 들어올 자리입니다.`
            )}
          >
            <rect
              width={44}
              height={44}
              pointerEvents="all"
              style={{
                fill: on ? 'color-mix(in srgb, var(--vb) 20%, var(--ifm-background-surface-color))' : 'var(--ifm-background-surface-color)',
                stroke: full && on ? 'var(--vbad)' : on ? 'var(--vb)' : 'var(--ifm-color-emphasis-400)',
                strokeWidth: isNew ? 2.5 : 1,
                strokeDasharray: on ? 'none' : '4 3',
                transition: trBox,
              }}
            />
            {on ? <text x={22} y={27} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>2,000</text> : null}
            <text x={22} y={60} textAnchor="middle" className={s.ts}>{i + 1}</text>
          </g>
        );
      })}
      {full ? (
        <g {...tipProps('입력이 한도를 다 채워서 모델이 답을 쓸 token 칸이 하나도 없습니다. 오래된 도구 결과를 지우거나 요약해 칸을 비워야 합니다.')}>
          <text x={10} y={118} className={s.t} style={{fontWeight: 700, fill: 'var(--vbad)'}}>남은 칸 0 token: 모델이 답을 쓸 자리가 없습니다</text>
          <TipMark x={10} y={118} text="남은 칸 0 token: 모델이 답을 쓸 자리가 없습니다" bold anchor="start" />
        </g>
      ) : (
        <g>
          <line x1={bx} y1={98} x2={450} y2={98} stroke="var(--vok)" strokeWidth={2} />
          <line x1={bx} y1={92} x2={bx} y2={104} stroke="var(--vok)" strokeWidth={2} />
          <line x1={450} y1={92} x2={450} y2={104} stroke="var(--vok)" strokeWidth={2} />
          <g {...tipProps(`한도 ${comma(LIMIT_B)}에서 지금 입력 ${comma(ph.input)}을 뺀 ${comma(ph.rem)} token이 남았습니다. 모델의 답과 다음 도구 결과가 이 칸에 들어갑니다.`)}>
            <rect x={bx} y={90} width={450 - bx} height={32} fill="none" pointerEvents="all" />
            <text x={10} y={120} className={s.t} style={{fontWeight: 700, fill: 'var(--vok)'}}>남은 칸 {comma(ph.rem)} token: 답과 새 도구 결과가 들어갈 자리</text>
            <TipMark x={10} y={120} text={`남은 칸 ${comma(ph.rem)} token: 답과 새 도구 결과가 들어갈 자리`} bold anchor="start" />
          </g>
        </g>
      )}
      {ph.over ? (
        <g {...tipProps(`다음 도구 결과 ${comma(STEP)} token을 더하면 입력이 ${comma(STEP * 11)} token이 되어 한도 ${comma(LIMIT_B)}를 넘습니다. 서비스에서는 요청이 거절되는 경우가 많습니다.`)}>
          <rect x={10} y={130} width={440} height={32} rx={6} style={{fill: 'color-mix(in srgb, var(--vbad) 12%, var(--ifm-background-surface-color))', stroke: 'var(--vbad)', strokeWidth: 2, strokeDasharray: '5 3'}} />
          <text x={230} y={151} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>11번째 도구 결과 2,000 token: 넣을 자리가 없습니다</text>
        </g>
      ) : null}
    </svg>
    {tipLayer}
    </div>
  );
}

const SCENES = [
  {id: 'loop', button: '한 token씩 만들기 (작은 예)', title: 'LLM이 글을 만드는 루프와 context window가 차오르는 과정'},
  {id: 'agent', button: '에이전트 루프에서 차오르기', title: '에이전트 루프에서 context window가 한도에 도달하는 과정'},
];

export default function LlmLoopAnim() {
  const [scene, setScene] = useState('loop');
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);

  const isLoop = scene === 'loop';
  const phases = isLoop ? buildA() : buildB();
  const last = phases.length - 1;
  const idx = Math.min(i, last);
  const ph = phases[idx];
  const sc = SCENES.find((x) => x.id === scene) || SCENES[0];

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
    const id = setInterval(() => setI((k) => (k >= last ? 0 : k + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const pick = (id) => {
    setScene(id);
    setI(0);
  };

  const usedA = isLoop ? ph.cells.length : 0;
  const outA = isLoop ? ph.cells.filter((c) => c.kind === 'out').length : 0;

  return (
    <Viz
      title={sc.title}
      caption="같은 과정을 자동으로 되풀이해 보여 줍니다. window 한도 3칸과 20,000 token은 설명용으로 정한 값이고, 비율(0.5, 0.711)과 2,000 token, 110,000 token은 본문 계산과 같은 값입니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setI(0); }}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, idx - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, idx + 1)); }}>Next</Btn>
        <span className={s.ts}>{idx + 1} / {phases.length}</span>
      </Controls>
      <Controls>
        {SCENES.map((x) => (
          <Btn key={x.id} on={x.id === scene} onClick={() => pick(x.id)}>{x.button}</Btn>
        ))}
      </Controls>
      {isLoop ? <SceneA ph={ph} still={still} /> : <SceneB ph={ph} still={still} />}
      {isLoop ? (
        <Stats>
          <Stat label="window 사용" value={`${usedA} / ${LIMIT_A} 칸`} tone={ph.full ? 'bad' : undefined} />
          <Stat label="모델이 만든 출력" value={`${outA} token`} />
        </Stats>
      ) : (
        <Stats>
          <Stat label="요청" value={`${ph.k}번째`} />
          <Stat label="이 요청의 입력" value={`${comma(ph.input)} token`} tone={ph.over ? 'bad' : undefined} />
          <Stat label="한도까지 남은 칸" value={ph.over ? '한도 초과' : `${comma(ph.rem)} token`} tone={ph.rem === 0 ? 'bad' : 'good'} />
          <Stat label="보낸 입력 합계" value={`${comma(ph.cum)} token`} />
        </Stats>
      )}
      <Note>{ph.cap}</Note>
    </Viz>
  );
}
