import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';

// 짧은 문장 두 개를 여섯 걸음으로 처리하고, 방법(사전·규칙 / 학습한 소형 NER / LLM)에 따라
// 같은 걸음의 결과가 어떻게 달라지는지 보여 준다.
// 결과는 모두 설명용으로 고정한 값이다(실제 모델 출력이 아님). 무작위 없음.
//
// 걸음: 0 원문, 1 개체 찾기, 2 coreference, 3 linking, 4 관계 추출, 5 트리플과 근거
// 정답(설명용): (인사팀, 관리한다, 연차 규정) / (김민수, 이끈다, 인사팀)
// 'HR팀'은 인사팀의 다른 표기이고, '그 팀'은 인사팀을 가리킨다.

const STEPS = ['① 원문', '② 개체 찾기', '③ coreference', '④ linking', '⑤ 관계 추출', '⑥ 트리플과 근거'];
const LAST = STEPS.length - 1;
const STEP_MS = 2600;

const SENTS = [
  [
    {t: '인사팀', m: 'm1'},
    {t: '은 '},
    {t: '연차 규정', m: 'm2'},
    {t: '을 관리합니다.'},
  ],
  [
    {t: '그 팀', m: 'm3'},
    {t: '의 팀장 '},
    {t: '김민수', m: 'm4'},
    {t: '는 '},
    {t: 'HR팀', m: 'm5'},
    {t: '과 협의했습니다.'},
  ],
];
const EV = {
  S1: '인사팀은 연차 규정을 관리합니다.',
  S2: '그 팀의 팀장 김민수는 HR팀과 협의했습니다.',
};

// 개체 종류별 색
const TYPE_COLOR = {team: 'var(--va)', person: 'var(--vc)', rule: 'var(--vb)'};
const MENTION = {
  m1: {type: 'team', text: '인사팀'},
  m2: {type: 'rule', text: '연차 규정'},
  m3: {type: 'pron', text: '그 팀'},
  m4: {type: 'person', text: '김민수'},
  m5: {type: 'team', text: 'HR팀'},
};
const GOLD_ENTITIES = ['m1', 'm2', 'm4', 'm5'];

const METHODS = [
  {
    id: 'rule',
    name: '사전·규칙',
    found: {m1: '사전: 팀', m2: '사전: 규정', m4: '사전: 사람'},
    coref: null,
    link: {m5: null},
    nodes: [
      {name: '인사팀', type: 'team', ms: ['인사팀']},
      {name: '연차 규정', type: 'rule', ms: ['연차 규정']},
      {name: '김민수', type: 'person', ms: ['김민수']},
    ],
    cands: [{s: '인사팀', r: '관리한다', o: '연차 규정'}],
    triples: [
      {s: '인사팀', r: '관리한다', o: '연차 규정', ev: 'S1', st: 'ok'},
      {s: '김민수', r: '이끈다', o: '인사팀', ev: null, st: 'miss'},
    ],
    notes: [
      '원문 두 문장입니다. 이 글에서 (인사팀, 관리한다, 연차 규정)과 (김민수, 이끈다, 인사팀)을 뽑는 것이 목표입니다. 방법을 바꿔 가며 같은 걸음의 결과를 비교하세요.',
      '사전에 들어 있는 이름 셋(인사팀, 연차 규정, 김민수)만 찾습니다. 사전에 없는 "HR팀"은 놓칩니다.',
      '대명사를 풀 규칙이 없습니다. "그 팀"은 무엇을 가리키는지 모른 채 남습니다.',
      '찾은 이름은 사전 표제어와 같아 그대로 노드가 됩니다. "HR팀"은 ②에서 빠져서 합칠 대상이 없습니다.',
      '"X은 Y을 관리합니다" 패턴에 맞는 첫 문장에서만 관계를 뽑습니다. 둘째 문장은 주어를 모르니 건너뜁니다.',
      '트리플 하나는 맞고, 팀장 관계는 놓쳤습니다. 지어낸 것은 없습니다. 패턴에 없는 문장은 건너뛸 뿐입니다.',
    ],
  },
  {
    id: 'ner',
    name: '학습한 소형 NER',
    found: {m1: 'ORG', m4: 'PER', m5: 'ORG'},
    coref: null,
    link: {m5: null},
    nodes: [
      {name: '인사팀', type: 'team', ms: ['인사팀']},
      {name: 'HR팀', type: 'team', ms: ['HR팀']},
      {name: '김민수', type: 'person', ms: ['김민수']},
    ],
    cands: [],
    triples: [
      {s: '인사팀', r: '관리한다', o: '연차 규정', ev: null, st: 'miss'},
      {s: '김민수', r: '이끈다', o: '인사팀', ev: null, st: 'miss'},
    ],
    notes: [
      '원문 두 문장입니다. 이 글에서 (인사팀, 관리한다, 연차 규정)과 (김민수, 이끈다, 인사팀)을 뽑는 것이 목표입니다. 방법을 바꿔 가며 같은 걸음의 결과를 비교하세요.',
      '학습한 NER은 문맥을 보고 이름 구간과 유형(ORG, PER)을 붙입니다. 인사팀, 김민수, HR팀은 찾지만 "연차 규정"은 학습한 유형 목록에 없어 놓칩니다.',
      'NER은 이름 구간만 표시합니다. 대명사가 무엇을 가리키는지는 다루지 않고, "그 팀"은 개체로도 잡히지 않습니다.',
      'NER 모델은 linking을 하지 않습니다. 인사팀과 HR팀이 같은 팀이라는 연결이 없어 노드가 둘로 남습니다.',
      '개체 사이의 관계는 이 모델의 출력에 없습니다. 관계 추출 단계(모델이나 LLM)를 따로 이어 붙여야 합니다.',
      '개체는 셋 나왔지만 트리플은 하나도 없습니다. 정답 둘을 모두 놓친 것으로 셉니다.',
    ],
  },
  {
    id: 'llm',
    name: 'LLM + 구조화 출력',
    found: {m1: 'prompt: 팀', m2: 'prompt: 규정', m4: 'prompt: 사람', m5: 'prompt: 팀'},
    coref: '인사팀',
    link: {m5: '인사팀'},
    nodes: [
      {name: '인사팀', type: 'team', ms: ['인사팀', '그 팀', 'HR팀']},
      {name: '연차 규정', type: 'rule', ms: ['연차 규정']},
      {name: '김민수', type: 'person', ms: ['김민수']},
    ],
    cands: [
      {s: '인사팀', r: '관리한다', o: '연차 규정'},
      {s: '김민수', r: '이끈다', o: '인사팀'},
      {s: '김민수', r: '관리한다', o: '연차 규정'},
    ],
    triples: [
      {s: '인사팀', r: '관리한다', o: '연차 규정', ev: 'S1', st: 'ok'},
      {s: '김민수', r: '이끈다', o: '인사팀', ev: 'S2', st: 'ok'},
      {s: '김민수', r: '관리한다', o: '연차 규정', ev: null, st: 'fake'},
    ],
    notes: [
      '원문 두 문장입니다. 이 글에서 (인사팀, 관리한다, 연차 규정)과 (김민수, 이끈다, 인사팀)을 뽑는 것이 목표입니다. 방법을 바꿔 가며 같은 걸음의 결과를 비교하세요.',
      'LLM은 prompt에 적어 준 유형(팀, 사람, 규정)에 맞춰 네 구간을 모두 찾습니다.',
      '문맥을 읽어 "그 팀"을 바로 앞 문장의 인사팀으로 풉니다.',
      '"HR팀"이 인사팀의 다른 표기라고 판단해 같은 노드로 합칩니다. 이 판단은 문맥이나 별칭 정보에 단서가 있을 때 맞습니다.',
      '관계 후보를 셋 냅니다. 앞의 둘은 문장에 있습니다. 셋째 (김민수, 관리한다, 연차 규정)은 두 문장을 이어 모델이 추론한 것입니다.',
      '근거 문장을 같이 받으면 셋째 트리플은 근거가 없다는 것이 드러납니다. 근거 검사를 켜고 꺼 보세요.',
    ],
  },
];

// hover 풀이
const STEP_TIPS = [
  '추출할 원문입니다. 두 문장이고, 목표는 (인사팀, 관리한다, 연차 규정)과 (김민수, 이끈다, 인사팀) 두 트리플을 뽑는 것입니다.',
  '개체 찾기(NER): 문장 속 이름 구간을 찾고 팀, 사람 같은 유형을 붙입니다. 정답은 인사팀, 연차 규정, 김민수, HR팀 네 곳입니다.',
  'coreference 해소: "그 팀"처럼 앞에 나온 개체를 가리키는 말이 무엇을 가리키는지 찾습니다. 여기서는 바로 앞 문장의 인사팀입니다.',
  'linking·정규화: 같은 것을 가리키는 표기를 한 노드로 묶습니다. 인사팀과 HR팀이 같은 팀이면 노드 하나가 됩니다.',
  '관계 추출: 개체 사이의 관계와 방향을 정해 (주어, 관계, 목적어) 후보를 만듭니다.',
  '트리플과 근거: 후보에 근거 문장을 붙여 최종 트리플로 확정합니다. 근거가 없는 후보는 지어낸 것일 수 있습니다.',
];
const METHOD_TIPS = {
  rule: '미리 만든 이름 목록(사전)과 패턴으로 글에서 같은 구간을 찾는 방법입니다. 결과가 정해져 있고 거의 공짜지만 목록에 없는 것은 못 찾습니다.',
  ner: '이름 구간과 유형(ORG, PER 등)을 찾도록 학습한 작은 모델입니다. 학습한 유형만 찾고 관계는 내지 않습니다.',
  llm: 'LLM에 청크와 지시문을 주고 JSON 같은 정해진 모양으로 개체와 관계를 받는 방법입니다. 한 번에 많이 하지만 없는 사실을 지어내기도 합니다.',
};
const NODE_TIP = '노드 하나입니다. 같은 것을 가리키는 표기가 여러 개면 한 노드로 묶인 것이고, 아래 작은 글씨가 묶인 표기입니다.';
const TRIPLE_TIPS = {
  ok: '문장에 근거가 있는 맞는 트리플입니다.',
  miss: '정답에 있는데 이 방법이 뽑지 못한 트리플입니다.',
  fake: '두 문장을 이어 모델이 추론해 낸 트리플입니다. 어느 문장에도 근거가 없어 틀린 사실입니다.',
};

const STATUS = {
  ok: {label: '맞음', color: 'var(--vok)'},
  miss: {label: '놓침', color: 'var(--vbad)'},
  fake: {label: '지어냄', color: 'var(--vbad)'},
};

const mix = (c, pct) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

const chipStyle = (color, dashed) => ({
  display: 'inline-block',
  margin: '0 3px',
  padding: '0 6px',
  borderRadius: 999,
  border: `1px ${dashed ? 'dashed' : 'solid'} ${color}`,
  color,
  fontSize: '0.72rem',
  lineHeight: 1.5,
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
  cursor: 'help',
});

export default function ExtractionSteps() {
  const [mi, setMi] = useState(2);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [check, setCheck] = useState(false);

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
    const id = setInterval(() => setStep((v) => Math.min(LAST, v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  useEffect(() => {
    if (playing && step >= LAST) setPlaying(false);
  }, [playing, step]);

  const {tipProps, tipLayer} = useSvgTip();
  // HTML 요소에는 style을 우리가 직접 주므로 도우미가 주는 style은 뺀다.
  const tp = (text) => {
    const {style, ...rest} = tipProps(text);
    return rest;
  };
  const M = METHODS[mi];
  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (step >= LAST) setStep(0);
    setPlaying(true);
  };
  const goStep = (v) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(LAST, v)));
  };

  // 문장 안의 구간 꾸밈
  const renderMention = (mid, key) => {
    const info = MENTION[mid];
    const isPron = info.type === 'pron';
    const found = Object.prototype.hasOwnProperty.call(M.found, mid);
    const style = {padding: '1px 1px', borderRadius: 4};
    let chip = null;
    if (!isPron && step >= 1) {
      if (found) {
        style.background = mix(TYPE_COLOR[info.type], 24);
        style.boxShadow = `inset 0 -2px 0 ${TYPE_COLOR[info.type]}`;
      } else {
        style.textDecoration = 'underline dashed var(--vbad)';
        style.textUnderlineOffset = 4;
        chip = <span style={chipStyle('var(--vbad)', true)}>놓침</span>;
      }
    }
    if (isPron && step >= 2) {
      style.background = 'var(--ifm-color-emphasis-200)';
      chip = M.coref ? (
        <span style={chipStyle('var(--vok)')}>→ {M.coref}</span>
      ) : (
        <span style={chipStyle('var(--vbad)', true)}>못 풂</span>
      );
    }
    if (mid === 'm5' && step >= 3 && found) {
      chip = M.link.m5 ? (
        <span style={chipStyle('var(--vok)')}>= {M.link.m5}</span>
      ) : (
        <span style={chipStyle('var(--vbad)', true)}>별개 노드</span>
      );
    }
    let mtip;
    if (isPron) {
      mtip = step >= 2
        ? M.coref
          ? `"그 팀"을 바로 앞 문장의 ${M.coref}으로 풀었습니다. 둘째 문장의 팀장 관계가 인사팀의 것이 됩니다.`
          : '"그 팀"이 가리키는 곳을 풀지 못했습니다. 이 방법에는 대명사를 푸는 단계가 없습니다.'
        : '대명사입니다. 앞 문장의 인사팀을 가리킵니다. 개체 이름이 아니라서 개체 찾기 단계에서는 잡지 않습니다.';
    } else if (step >= 1 && !found) {
      mtip = `${info.text}: 이 방법이 개체로 찾지 못한 이름입니다. 빨간 점선과 "놓침" 표시가 붙습니다.`;
    } else if (step >= 1) {
      mtip = `${info.text}: 이 방법이 찾은 개체 구간입니다. 색은 유형(파랑 팀, 보라 사람, 주황 규정)입니다.`;
    } else {
      mtip = `${info.text}: 문장 속 이름입니다. 개체 후보입니다.`;
    }
    return (
      <React.Fragment key={key}>
        <span {...tp(mtip)} style={{cursor: 'help'}}>
          <span style={style}>{info.text}</span>
          {chip}
        </span>
      </React.Fragment>
    );
  };

  // 결과 영역
  let panel = null;
  if (step === 0) {
    panel = (
      <div style={{color: 'var(--ifm-color-emphasis-700)'}}>
        아직 아무것도 뽑지 않았습니다. 개체는 문장 속 이름이고, 둘째 문장의 "그 팀"과 "HR팀"은 모두 인사팀을 가리킵니다.
      </div>
    );
  } else if (step === 1) {
    panel = (
      <div>
        {GOLD_ENTITIES.map((mid) => {
          const info = MENTION[mid];
          const f = M.found[mid];
          return f ? (
            <span key={mid} style={{...chipStyle(TYPE_COLOR[info.type]), margin: '2px 4px 2px 0', padding: '1px 8px'}}>
              {info.text} <small>({f})</small>
            </span>
          ) : (
            <span key={mid} style={{...chipStyle('var(--vbad)', true), margin: '2px 4px 2px 0', padding: '1px 8px'}}>
              {info.text} 놓침
            </span>
          );
        })}
      </div>
    );
  } else if (step === 2) {
    panel = (
      <div>
        <span style={{...chipStyle('var(--ifm-color-emphasis-700)'), padding: '1px 8px'}}>그 팀</span>
        {' → '}
        {M.coref ? (
          <span style={{...chipStyle('var(--vok)'), padding: '1px 8px'}}>{M.coref}</span>
        ) : (
          <span style={{...chipStyle('var(--vbad)', true), padding: '1px 8px'}}>풀지 못함</span>
        )}
        <div style={{marginTop: 6, color: 'var(--ifm-color-emphasis-700)'}}>
          {M.coref
            ? '"그 팀의 팀장 김민수"가 인사팀의 팀장으로 읽힙니다.'
            : '둘째 문장의 팀장 관계가 어느 팀의 것인지 알 수 없습니다.'}
        </div>
      </div>
    );
  } else if (step === 3) {
    panel = (
      <div>
        <div style={{marginBottom: 4, color: 'var(--ifm-color-emphasis-700)'}}>노드 {M.nodes.length}개</div>
        {M.nodes.map((n) => (
          <span
            key={n.name}
            {...tp(`${NODE_TIP}${n.ms.length > 1 ? ` 이 노드는 ${n.ms.length}개의 표기를 합친 것입니다.` : ''}`)}
            style={{
              cursor: 'help',
              display: 'inline-block',
              margin: '2px 6px 2px 0',
              padding: '2px 10px',
              borderRadius: 8,
              border: `1px solid ${TYPE_COLOR[n.type]}`,
              background: mix(TYPE_COLOR[n.type], 14),
            }}
          >
            <b>{n.name}</b>
            {n.ms.length > 1 ? <small style={{color: 'var(--ifm-color-emphasis-700)'}}> ← {n.ms.join(', ')}</small> : null}
          </span>
        ))}
      </div>
    );
  } else if (step === 4) {
    panel = M.cands.length ? (
      <div>
        {M.cands.map((c, i) => (
          <div key={i}>
            ({c.s}, {c.r}, {c.o})
          </div>
        ))}
      </div>
    ) : (
      <div style={{color: 'var(--ifm-color-emphasis-700)'}}>관계 후보 없음</div>
    );
  } else {
    panel = (
      <div>
        {M.triples.map((t, i) => {
          const dropped = check && t.st === 'fake';
          const st = STATUS[t.st];
          const evText = t.ev ? EV[t.ev] : t.st === 'miss' ? '뽑지 못함' : '근거 문장 없음';
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'baseline',
                gap: '2px 10px',
                padding: '4px 0',
                borderTop: i ? '1px solid var(--ifm-color-emphasis-200)' : 'none',
                opacity: dropped ? 0.55 : 1,
              }}
            >
              <span style={{textDecoration: dropped ? 'line-through' : 'none'}}>
                ({t.s}, {t.r}, {t.o})
              </span>
              <span {...tp(dropped ? '근거 검사가 이 트리플을 걸러 냈습니다. 근거 문장이 없기 때문입니다.' : TRIPLE_TIPS[t.st])} style={{...chipStyle(dropped ? 'var(--ifm-color-emphasis-700)' : st.color, t.st === 'miss')}}>
                {dropped ? '검사에서 제외' : st.label}
              </span>
              <span style={{fontSize: '0.8rem', color: 'var(--ifm-color-emphasis-700)'}}>근거: {evText}</span>
            </div>
          );
        })}
      </div>
    );
  }

  // 통계 (최종 걸음에서만 의미가 있다)
  const done = step === LAST;
  const ok = M.triples.filter((t) => t.st === 'ok').length;
  const miss = M.triples.filter((t) => t.st === 'miss').length;
  const fakeAll = M.triples.filter((t) => t.st === 'fake').length;
  const fake = check ? 0 : fakeAll;
  const dropCount = check ? fakeAll : 0;

  return (
    <Viz
      title="두 문장이 트리플이 되기까지"
      caption="방법을 바꿔 가며 같은 걸음의 결과를 견줍니다. 모든 결과는 차이를 보이려고 정해 둔 설명용 값이며 실제 모델의 출력이 아닙니다. 점선과 빨간 표시는 놓친 것이나 풀지 못한 것이고, 초록은 성공한 연결입니다."
    >
      <div className={s.tipWrap}>
      <Controls>
        <span style={{fontSize: '0.85rem'}}>방법</span>
        {METHODS.map((m, i) => (
          <span key={m.id} {...tp(METHOD_TIPS[m.id])}>
            <Btn on={mi === i} onClick={() => setMi(i)}>
              {m.name}
            </Btn>
          </span>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={togglePlay}>
          {playing ? '일시정지' : step >= LAST ? '처음부터 재생' : '재생'}
        </Btn>
        <Btn onClick={() => goStep(step - 1)}>이전 걸음</Btn>
        <Btn onClick={() => goStep(step + 1)}>다음 걸음</Btn>
        {step === LAST && M.id === 'llm' ? (
          <span {...tp('트리플마다 근거 문장이 있는지 검사합니다. 켜면 근거가 없는 트리플이 걸러집니다.')}>
            <Btn on={check} onClick={() => setCheck(!check)}>
              근거 검사 {check ? '켬' : '끔'}
            </Btn>
          </span>
        ) : null}
      </Controls>
      <div role="group" aria-label={`진행: ${STEPS[step]}`} style={{display: 'flex', flexWrap: 'wrap', gap: '2px 12px', margin: '2px 0 8px', fontSize: '0.8rem'}}>
        {STEPS.map((t, i) => (
          <span
            key={t}
            {...tp(STEP_TIPS[i])}
            style={{
              cursor: 'help',
              padding: '1px 0',
              fontWeight: i === step ? 700 : 400,
              color: i === step ? 'var(--ifm-font-color-base)' : 'var(--ifm-color-emphasis-600)',
              borderBottom: `2px solid ${i === step ? 'var(--vb)' : 'transparent'}`,
            }}
          >
            {t}
          </span>
        ))}
      </div>

      <div
        role="group"
        aria-label="처리 대상 문장"
        style={{
          padding: '8px 12px',
          border: '1px solid var(--ifm-color-emphasis-300)',
          borderRadius: 8,
          lineHeight: 2.3,
          fontSize: '0.95rem',
        }}
      >
        {SENTS.map((parts, si) => (
          <div key={si}>
            {parts.map((p, pi) => (p.m ? renderMention(p.m, `${si}-${pi}`) : <span key={`${si}-${pi}`}>{p.t}</span>))}
          </div>
        ))}
      </div>

      <div
        aria-live="polite"
        style={{
          marginTop: 8,
          padding: '8px 12px',
          minHeight: 96,
          borderRadius: 8,
          background: 'var(--ifm-color-emphasis-100)',
          fontSize: '0.88rem',
          lineHeight: 1.6,
        }}
      >
        <div style={{fontWeight: 600, marginBottom: 4}}>
          {STEPS[step]} · {M.name}
        </div>
        {panel}
      </div>

      <Note>{M.notes[step]}</Note>
      {done ? (
        <Stats>
          <Stat label="맞은 트리플" value={ok} tone={ok ? 'good' : undefined} />
          <Stat label="놓친 것" value={miss} tone={miss ? 'bad' : undefined} />
          <Stat label="지어낸 것" value={fake} tone={fake ? 'bad' : undefined} />
          {dropCount ? <Stat label="검사로 걸러냄" value={dropCount} tone="good" /> : null}
        </Stats>
      ) : null}
      {tipLayer}
      </div>
    </Viz>
  );
}
