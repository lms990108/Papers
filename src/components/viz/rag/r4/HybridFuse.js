import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {QUERIES, byId, bm25List, denseList, rrf} from './advData';

const initLists = (q) => ({kw: bm25List(q.toks), de: denseList(q.dense)});

const short = (t) => (t.length > 22 ? `${t.slice(0, 22)}…` : t);

// 풀이가 있는 이름표에 붙이는 점선 밑줄(HTML용)
const UL = {textDecoration: 'underline dotted', textDecorationColor: 'var(--ifm-color-emphasis-500)', textUnderlineOffset: 3};

function Column({title, ids, win, answer, titleTip, tipProps}) {
  return (
    <div>
      <div className={s.title} style={{margin: '0 0 4px'}} {...tipProps(titleTip)}><span style={UL}>{title}</span></div>
      {ids.length === 0 ? <div className={s.note}>목록이 비었습니다.</div> : null}
      {ids.slice(0, win).map((id, i) => (
        <div
          key={id}
          {...tipProps(`${id}는 ${title} 목록의 ${i + 1}위입니다.${answer.indexOf(id) >= 0 ? ' 초록 칸은 정답 청크입니다.' : ''} 위 ${win}개만 합치는 데 씁니다.`)}
          style={{
            cursor: 'help',
            display: 'grid',
            gridTemplateColumns: '2em 1fr',
            alignItems: 'center',
            gap: 6,
            padding: '3px 6px',
            marginBottom: 3,
            border: '1px solid var(--ifm-color-emphasis-300)',
            borderRadius: 6,
            fontSize: '0.82rem',
            background: answer.indexOf(id) >= 0 ? 'color-mix(in srgb, var(--vok) 14%, transparent)' : 'transparent',
          }}
        >
          <b>{i + 1}위</b>
          <span>{id} {short(byId(id).text)}{answer.indexOf(id) >= 0 ? ' (정답)' : ''}</span>
        </div>
      ))}
    </div>
  );
}

// 설명용으로 고정한 값: RRF 상수 k = 60, 각 목록에서 위 5개만 쓴다.
const K = 60;
const WIN = 5;
// 합치면 도움이 되는 경우 → 해가 되는 경우 → 차이가 없는 경우 순서로 보여 준다.
const ORDER = [2, 0, 1];

export default function HybridFuse() {
  const [qi, setQi] = useState(ORDER[0]);
  const k = K;
  const win = WIN;
  const q = QUERIES[qi];
  const {tipProps, tipLayer} = useSvgTip();
  const lists = initLists(q);

  const kw = lists.kw.slice(0, win);
  const de = lists.de.slice(0, win);
  const {score, order} = rrf([kw, de], k);
  const rk = (list, id) => (list.indexOf(id) >= 0 ? list.indexOf(id) + 1 : null);
  const pos = (list, a) => {
    const ps = a.map((id) => rk(list, id)).filter((x) => x);
    return ps.length ? `${Math.min(...ps)}위` : '목록 밖';
  };
  const ansFused = order.length ? `${Math.min(...q.answer.map((id) => (order.indexOf(id) >= 0 ? order.indexOf(id) + 1 : 99)))}` : '99';
  const top = order[0];
  const topTerms = top
    ? [rk(kw, top), rk(de, top)].filter((x) => x).map((r) => `1/(${k}+${r})`)
    : [];
  const topVals = top
    ? [rk(kw, top), rk(de, top)].filter((x) => x).map((r) => fmt(1 / (k + r), 5))
    : [];

  return (
    <Viz
      title="두 순위를 reciprocal rank fusion으로 합치기"
      caption="질문 세 개를 차례로 눌러 두 순위를 합친 결과가 어떻게 달라지는지 비교해 보세요. 키워드 목록은 문서 끝 details의 BM25 함수로 계산한 값이고, 임베딩 목록은 설명용 코사인으로 만든 순위입니다. k는 60으로 고정했고 각 목록의 위 5개만 씁니다. 합친 점수는 Cormack 등(2009)의 함수 그대로입니다."
    >
      <div className={s.tipWrap}>
      <Controls>
        {ORDER.map((i) => (
          <Btn key={QUERIES[i].key} on={i === qi} onClick={() => setQi(i)}>질문: {QUERIES[i].text}</Btn>
        ))}
      </Controls>
      <div className={s.two}>
        <Column title="키워드 검색(BM25)" ids={lists.kw} win={win} answer={q.answer} tipProps={tipProps} titleTip="질문의 글자가 청크에 있는지 보는 검색입니다. 질문 단어가 청크에 많이 나올수록, 그 단어가 문서 전체에서 드물수록 점수가 높습니다." />
        <Column title="임베딩 검색" ids={lists.de} win={win} answer={q.answer} tipProps={tipProps} titleTip="질문과 청크의 뜻이 가까운지 보는 검색입니다. 순위는 설명용으로 정한 코사인 값으로 매겼습니다." />
      </div>
      <table className={s.grid}>
        <thead>
          <tr>
            <th {...tipProps('두 목록을 합친 RRF 점수가 큰 순서로 다시 센 순위입니다.')}><span style={UL}>합친 순위</span></th>
            <th {...tipProps('청크 번호입니다. 청크의 내용은 위쪽 두 목록에 있습니다.')}><span style={UL}>청크</span></th>
            <th {...tipProps('키워드 목록에서의 순위입니다. —는 그 목록의 위 5개에 없다는 뜻이고, 그쪽에서는 점수를 받지 못합니다.')}><span style={UL}>키워드 순위</span></th>
            <th {...tipProps('임베딩 목록에서의 순위입니다. —는 그 목록의 위 5개에 없다는 뜻이고, 그쪽에서는 점수를 받지 못합니다.')}><span style={UL}>임베딩 순위</span></th>
            <th {...tipProps('두 목록에서 받은 1/(60+순위)를 더한 값입니다. 예를 들어 키워드 1위, 임베딩 2위이면 1/61 + 1/62 = 0.0325입니다.')}><span style={UL}>RRF 점수</span></th>
          </tr>
        </thead>
        <tbody>
          {order.map((id, i) => (
            <tr key={id} className={q.answer.indexOf(id) >= 0 ? s.cellOn : undefined}>
              <td>{i + 1}</td>
              <td style={{textAlign: 'left'}}>{id}{q.answer.indexOf(id) >= 0 ? ' (정답)' : ''}</td>
              <td>{rk(kw, id) || '—'}</td>
              <td>{rk(de, id) || '—'}</td>
              <td>{fmt(score[id], 5)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {top ? (
        <Note>
          1등 {top}의 계산: {topTerms.join(' + ')} = {topVals.join(' + ')} = {fmt(score[top], 5)}. 목록에 없는 쪽(—)은 항이 없습니다.
        </Note>
      ) : (
        <Note>두 목록이 모두 비어서 합칠 것이 없습니다.</Note>
      )}
      <Stats>
        <div className={s.stat} {...tipProps('키워드 검색만 썼을 때 정답 청크의 순위입니다. 목록 밖은 질문의 글자가 정답 청크에 하나도 없다는 뜻입니다.')}>
          <span>키워드 목록에서 정답</span>
          <b className={s[pos(kw, q.answer) === '1위' ? 'good' : 'bad']}>{pos(kw, q.answer)}</b>
        </div>
        <div className={s.stat} {...tipProps('임베딩 검색만 썼을 때 정답 청크의 순위입니다.')}>
          <span>임베딩 목록에서 정답</span>
          <b className={s[pos(de, q.answer) === '1위' ? 'good' : 'bad']}>{pos(de, q.answer)}</b>
        </div>
        <div className={s.stat} {...tipProps('두 목록을 RRF로 합친 뒤 정답 청크의 순위입니다. 합쳐서 나아졌는지 나빠졌는지 위 두 값과 비교해 보세요.')}>
          <span>합친 뒤 정답</span>
          <b className={s[ansFused === '1' ? 'good' : 'bad']}>{ansFused === '99' ? '목록 밖' : `${ansFused}위`}</b>
        </div>
      </Stats>
      <Note>{q.note}</Note>
      {tipLayer}
      </div>
    </Viz>
  );
}
