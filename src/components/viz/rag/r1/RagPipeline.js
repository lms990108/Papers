import React, {useState} from 'react';
import {Viz, Controls, Btn, Slider, Bar, Note, fmt, styles as s} from '../../Viz';
import {CHUNKS, QUESTIONS, rankChunks, box} from './ragToy';
import {Tip} from './ragHtmlTip';

const STEPS = ['문서', '조각(청크)', '검색', '붙이기', '답'];
const STEP_TIPS = [
  '규정 문서를 아직 자르지 않은 처음 상태입니다.',
  '문서를 짧은 조각(청크) 셋으로 나누고, 조각마다 뜻을 숫자 목록으로 적어 둡니다. 이 준비는 질문이 오기 전에 끝나 있습니다.',
  '질문과 가까운 청크를 점수가 큰 순서로 줄 세우고, 위에서 k개만 남깁니다.',
  '남긴 청크와 질문을 한 입력(prompt)으로 이어 붙입니다.',
  'LLM이 그 입력을 읽고 답합니다. 청크 없이 질문만 보냈을 때와 나란히 비교합니다.',
];

export default function RagPipeline() {
  const [step, setStep] = useState(0);
  const [qi, setQi] = useState(0);
  const [k, setK] = useState(1);
  const q = QUESTIONS[qi];
  const ranked = rankChunks(q.vec);
  const picked = ranked.slice(0, k);
  const pickedIds = picked.map((c) => c.id);
  const hasNeed = q.need.every((id) => pickedIds.indexOf(id) >= 0);
  const prompt = picked.map((c) => `[${c.id}] ${c.text}`).join('\n') + `\n\n질문: ${q.text}\n답:`;

  return (
    <Viz
      title="RAG 파이프라인: 문서에서 답까지"
      caption="단계 버튼이나 다음 버튼으로 한 칸씩 넘기고, 검색 단계부터 나오는 질문과 k를 바꿔 보세요. 문서, 수 목록, 질문은 모두 설명용 값입니다. 답 칸은 실제 LLM 출력이 아니라, 필요한 청크가 입력에 들어갔는지에 따라 달라지는 장면을 보여 줍니다."
    >
      <Controls>
        {STEPS.map((n, i) => (
          <Tip key={n} text={STEP_TIPS[i]} plain>
            <Btn on={i === step} onClick={() => setStep(i)}>
              {i + 1}. {n}
            </Btn>
          </Tip>
        ))}
        <Btn onClick={() => setStep(Math.min(STEPS.length - 1, step + 1))}>다음 →</Btn>
      </Controls>
      {step >= 2 ? (
        <Controls>
          {QUESTIONS.map((x, i) => (
            <Btn key={x.text} on={i === qi} onClick={() => setQi(i)}>
              {x.text}
            </Btn>
          ))}
          <Slider label="k (붙일 청크 수)" min={1} max={3} value={k} onChange={setK} />
        </Controls>
      ) : null}

      {step === 0 ? (
        <div style={box()}>
          <b>규정 문서 (설명용)</b>
          <div>{CHUNKS.map((c) => c.text).join(' ')}</div>
          <Note>문서는 아직 한 덩어리입니다. 질문은 “{q.text}”입니다.</Note>
        </div>
      ) : null}

      {step === 1 ? (
        <div className={s.two}>
          {CHUNKS.map((c) => (
            <div key={c.id} style={box()}>
              <b><Tip text={`규정 문서를 자른 조각 ${c.id}번입니다. 이 조각 하나가 검색의 단위이고, 붙일 때도 이 단위로 붙습니다.`}>청크 [{c.id}]</Tip></b>
              <div>{c.text}</div>
              <div className={s.legend}><Tip text="청크의 뜻을 숫자 세 개로 적은 설명용 값입니다. 실제 임베딩은 이런 숫자가 수백~수천 개이고, 모델이 글에서 계산해 줍니다.">수 목록(연차, 병가, 출장)</Tip>: {c.vec.join(', ')}</div>
            </div>
          ))}
          <Note>수 목록은 청크의 뜻을 숫자 세 개로 적은 설명용 값이고, 세 칸은 차례로 연차, 병가, 출장입니다.</Note>
        </div>
      ) : null}

      {step === 2 ? (
        <div>
          {ranked.map((c, i) => (
            <Bar
              key={c.id}
              label={<Tip text={`질문과의 코사인 유사도가 ${i + 1}번째로 큰 청크입니다. 위에서 k개까지만 prompt에 붙습니다.`}>{`${i + 1}위 청크 [${c.id}]`}</Tip>}
              value={c.score}
              max={1}
              color={i < k ? 'var(--vok)' : 'var(--ifm-color-emphasis-400)'}
              text={`${fmt(c.score, 3)}${i < k ? ' 선택' : ''}`}
            />
          ))}
          <Note>
            막대는 질문과 청크의 <Tip text="두 수 목록이 같은 방향을 가리키는 정도입니다. 같은 방향이면 1, 직각이면 0입니다. 계산은 검색 문서에서 다룹니다.">코사인 유사도</Tip>이고, 두 수 목록이 같은 방향에 가까울수록 큽니다. 질문 수 목록은 {q.vec.join(', ')}이고, 위의 {k}개만 남깁니다.
            {qi === 1 && k === 1 ? ' 휴가 일수는 연차와 병가 사이에 있어서 병가 청크가 1위입니다. k를 2로 올려 보세요.' : ''}
          </Note>
        </div>
      ) : null}

      {step === 3 ? (
        <div>
          <pre style={box({margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit'})}>{prompt}</pre>
          <Note>고른 청크 {k}개와 질문이 한 입력으로 이어졌습니다. 이 글 전체를 LLM이 먼저 읽습니다.</Note>
        </div>
      ) : null}

      {step === 4 ? (
        <div className={s.two}>
          <div style={box()}>
            <b><Tip text="청크를 붙이지 않고 질문만 보낸 경우입니다. 모델은 이 회사의 규정을 학습한 적이 없습니다.">LLM만</Tip></b>
            <div>입력: {q.text}</div>
            <div style={{color: 'var(--vbad)'}}>답: 보통 15일입니다.</div>
            <div className={s.legend}>규정이 학습에 없으므로 그럴듯하지만 근거가 없는 문장입니다.</div>
          </div>
          <div style={box({borderColor: hasNeed ? 'var(--vok)' : 'var(--vbad)'})}>
            <b><Tip text={`검색으로 고른 청크 ${k}개를 질문과 함께 보낸 경우입니다. 필요한 청크가 그 안에 있어야 근거 있는 답이 나옵니다.`}>RAG (k = {k})</Tip></b>
            <div>입력에 붙은 청크: {pickedIds.map((id) => `[${id}]`).join(' ')}</div>
            {hasNeed ? (
              <div style={{color: 'var(--vok)'}}>답: {q.answer}</div>
            ) : (
              <div style={{color: 'var(--vbad)'}}>답: 필요한 청크 [{q.need.join(', ')}]가 입력에 없습니다. 붙은 청크를 따라가거나 근거 없는 문장을 잇게 됩니다.</div>
            )}
            <div className={s.legend}>{hasNeed ? '근거가 입력에 있습니다.' : '검색 단계에서 이미 빗나간 경우입니다.'}</div>
          </div>
        </div>
      ) : null}
    </Viz>
  );
}
