import React, {useState} from 'react';
import {Viz, Controls, Slider, Stats, Stat, Note, styles as s} from '../../Viz';
import {box, tint} from './ragToy';
import {Tip} from './ragHtmlTip';

// 설명용 문서: 어절을 token 대신 쓴다. 연차 문장은 topic 0.
const SENTS = [
  {t: '연차는 15일입니다.', topic: 0},
  {t: '입사 첫해는 11일입니다.', topic: 0},
  {t: '병가는 연차와 별도입니다.', topic: 1},
  {t: '병가는 진단서를 내면 쓸 수 있습니다.', topic: 1},
  {t: '출장비는 출장이 끝난 뒤 정산합니다.', topic: 2},
  {t: '출장 신청은 일주일 전에 합니다.', topic: 2},
];
const WORDS = [];
SENTS.forEach((st, si) => st.t.split(' ').forEach((w) => WORDS.push({w, si})));
const TOTAL = WORDS.length;

export default function ChunkTextSplit() {
  const [size, setSize] = useState(4);
  const [ov, setOv] = useState(0);
  const overlap = Math.min(ov, size - 1);
  const stride = size - overlap;
  const chunks = [];
  for (let st = 0; ; st += stride) {
    chunks.push({a: st, b: Math.min(TOTAL, st + size)});
    if (st + size >= TOTAL) break;
  }
  const sentRange = SENTS.map((_, si) => {
    let a = -1;
    let b = -1;
    WORDS.forEach((x, i) => {
      if (x.si === si) {
        if (a < 0) a = i;
        b = i + 1;
      }
    });
    return [a, b];
  });
  const intact = sentRange.filter(([a, b]) => chunks.some((c) => c.a <= a && c.b >= b));
  const hasWhole = chunks.some((c) => c.a <= sentRange[0][0] && c.b >= sentRange[0][1]);
  const orphan = chunks.some((c) => {
    const ws = WORDS.slice(c.a, c.b);
    return ws.some((x) => x.w === '15일입니다.') && !ws.some((x) => x.w === '연차는');
  });

  return (
    <Viz
      title="같은 문서를 청크 크기와 오버랩으로 나누기"
      caption="어절 하나를 token 하나로 본 설명용 문서입니다(실제 token 수와는 다릅니다). 파란 글씨가 연차 문장이고, 주황 밑줄은 앞 청크와 겹친 어절입니다. 말줄임표는 문장이 그 자리에서 잘렸다는 표시입니다."
    >
      <Controls>
        <Slider label="청크 크기(어절)" min={1} max={12} value={size} onChange={setSize} />
        <Slider label="오버랩(어절)" min={0} max={Math.max(0, size - 1)} value={overlap} onChange={setOv} />
      </Controls>
      <div className={s.two}>
        {chunks.map((c, i) => {
          const ws = WORDS.slice(c.a, c.b);
          const cutHead = c.a > 0 && WORDS[c.a - 1].si === WORDS[c.a].si;
          const cutTail = c.b < TOTAL && WORDS[c.b - 1].si === WORDS[c.b].si;
          const prevEnd = i > 0 ? chunks[i - 1].b : 0;
          return (
            <div key={i} style={box({padding: '5px 10px', fontSize: '0.85rem'})}>
              <b><Tip text={`청크 ${i + 1}: 문서의 ${c.a + 1}번째부터 ${c.b}번째 어절까지(${c.b - c.a}개)를 담은 조각입니다. 이 조각이 검색과 prompt의 단위가 됩니다.`}>청크 {i + 1}</Tip></b>{' '}
              {cutHead ? <Tip plain text="문장이 앞 청크의 끝에서 갈려, 이 청크는 문장의 중간부터 시작합니다. 앞부분은 이 청크에 없습니다."><span style={{color: 'var(--vbad)'}}>…</span></Tip> : null}
              {ws.map((x, j) => {
                const word = (
                  <span
                    key={j}
                    style={{
                      color: SENTS[x.si].topic === 0 ? 'var(--va)' : undefined,
                      borderBottom: c.a + j < prevEnd ? '2px solid var(--vb)' : undefined,
                      marginRight: 4,
                    }}
                  >
                    {x.w}
                  </span>
                );
                return c.a + j < prevEnd ? (
                  <Tip key={j} plain text={`"${x.w}"는 앞 청크의 끝과 겹친 어절입니다. 오버랩 덕분에 이 청크에도 들어 있습니다.`}>
                    {word}
                  </Tip>
                ) : (
                  word
                );
              })}
              {cutTail ? <Tip plain text="문장이 이 청크의 끝에서 잘렸습니다. 나머지 뒷부분은 다음 청크에 있습니다."><span style={{color: 'var(--vbad)'}}>…</span></Tip> : null}
            </div>
          );
        })}
      </div>
      <Stats>
        <Stat label={<Tip text="문서를 나눈 조각의 개수입니다. 청크가 많을수록 임베딩과 색인에 저장할 것이 늘어납니다.">청크 수</Tip>} value={`${chunks.length}개`} />
        <Stat label={<Tip text="문장 하나가 어느 한 청크 안에 처음부터 끝까지 들어 있으면 온전하다고 셉니다. 경계에서 갈리고 다른 청크에도 통째로 없으면 세지 않습니다.">온전한 문장</Tip>} value={`${intact.length} / ${SENTS.length}`} tone={intact.length === SENTS.length ? 'good' : 'bad'} />
        <Stat label={<Tip text="질문의 답이 있는 문장 &quot;연차는 15일입니다.&quot;가 한 청크에 통째로 들어 있는지입니다. 없으면 검색이 맞아도 답할 근거가 모자랍니다.">연차 문장 온전</Tip>} value={hasWhole ? '있음' : '없음'} tone={hasWhole ? 'good' : 'bad'} />
      </Stats>
      <Note>
        {orphan
          ? '“연차는” 없이 “15일입니다”만 남은 청크가 생겼습니다. 무엇의 15일인지 청크 안에 없습니다.'
          : size >= 10
          ? '크게 자르면 연차 문장이 병가나 출장 문장과 한 청크에 섞여, 연차와 무관한 내용이 많아집니다.'
          : overlap > 0
          ? '오버랩이 있으면 경계에서 끊긴 문장이 다음 청크 앞에도 남습니다. 청크 수는 늘어납니다.'
          : '오버랩이 0이면 경계 문장은 한 청크에만 있습니다. 오버랩을 올려 온전한 문장 수가 어떻게 변하는지 보세요.'}
      </Note>
    </Viz>
  );
}
