import React, {useEffect, useMemo, useState} from 'react';
import {Viz, Controls, Btn, Slider, Stats, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import GraphView from './GraphView';
import {CHUNKS, QUESTIONS, TRIPLES, KG_TALL, buildGraph, graphWalk, parseTriples, rank, TRIPLE_TEXT} from './kgToy';

const HOP_MS = 1700;
// "추출에서 빠졌다고 치기"로 뺄 세 쌍: (김민수, 이끈다, 인사팀). 질문 B와 D가 이 쌍을 건넌다.
const DROP_ID = 3;
const dropName = `(${TRIPLES[DROP_ID].join(', ')})`;

const labelOf = (id) => id.slice(2);

export default function HopCompare() {
  const [qi, setQi] = useState(2);
  const [k, setK] = useState(2);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [auto, setAuto] = useState(false); // 움직임을 줄인 환경이면 자동 재생을 쓰지 않는다
  const [drop, setDrop] = useState(-1);
  const q = QUESTIONS[qi];
  const {tipProps, tipLayer} = useSvgTip();
  const ranked = useMemo(() => rank(q.vec), [q]);
  const kk = Math.min(k, ranked.length);
  const topIds = ranked.slice(0, kk).map((r) => r.id);
  const got = q.need.filter((id) => topIds.indexOf(id) >= 0).length;
  const full = got === q.need.length;

  const walk = useMemo(() => graphWalk(q, drop), [q, drop]);
  const {nodes, edges} = useMemo(() => buildGraph(parseTriples(TRIPLE_TEXT).triples), []);
  const last = walk.hops.length - 1;
  const shownStep = Math.max(0, Math.min(step, last));
  const canDrop = q.id === 'B' || q.id === 'D';

  // 처음 열면 간선을 한 홉씩 따라가는 모습이 자동으로 한 번 재생된다. 움직임을 줄인 환경에서는 멈춘 채 시작한다.
  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setAuto(!reduce);
    setPlaying(!reduce);
  }, []);
  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setStep((v) => v + 1), HOP_MS);
    return () => clearInterval(id);
  }, [playing]);
  useEffect(() => {
    if (playing && shownStep >= last) setPlaying(false);
  }, [playing, shownStep, last]);
  const advance = () => {
    if (shownStep >= last) {
      setStep(0);
      setPlaying(auto);
    } else {
      setPlaying(false);
      setStep(shownStep + 1);
    }
  };

  const hlEdges = {};
  const hlNodes = {};
  walk.hops.slice(0, shownStep + 1).forEach((h) => {
    h.edges.forEach((i) => {
      hlEdges[`e${i}`] = true;
      hlNodes[edges[i].s] = true;
      hlNodes[edges[i].o] = true;
    });
  });
  if (q.start && shownStep >= 0) hlNodes[`E:${q.start}`] = true;
  const shownEdges = edges.filter((e, i) => i !== drop);
  const shownNodes = nodes.filter((n) => shownEdges.some((e) => e.s === n.id || e.o === n.id));
  const pickQ = (i) => {
    setQi(i);
    setStep(0);
    setPlaying(auto);
    setDrop(-1);
    setK(2);
  };
  const toggleDrop = () => {
    setDrop(drop >= 0 ? -1 : DROP_ID);
    setStep(0);
    setPlaying(auto);
  };

  return (
    <Viz
      title="벡터 검색과 그래프 따라가기"
      caption="왼쪽은 질문 목록과 청크 목록의 코사인으로 고른 상위 k개입니다. 청크의 목록은 연차, 병가, 인사팀, 재무팀, 팀장, 관리 여섯 칸을 사람이 정한 설명용 값입니다(실제 임베딩 값이 아닙니다). 동점은 번호 순으로 둡니다. 오른쪽은 같은 내용을 세 쌍으로 쌓은 그래프에서 간선을 한 홉씩 따라간 길입니다. 질문을 고르면 자동으로 따라가며, 버튼으로 한 홉씩 넘길 수도 있습니다."
    >
      <div className={s.tipWrap}>
      <Controls>
        {QUESTIONS.map((x, i) => (
          <Btn key={x.id} on={i === qi} onClick={() => pickQ(i)}>
            {x.text}
          </Btn>
        ))}
      </Controls>
      <div className={s.two}>
        <div>
          <Controls>
            <Slider label="k (고를 청크 수)" min={1} max={CHUNKS.length} value={kk} onChange={setK} />
          </Controls>
          <div style={{display: 'grid', gap: 5}}>
            {ranked.map((r, i) => {
              const inK = i < kk;
              const need = q.need.indexOf(r.id) >= 0;
              return (
                <div
                  key={r.id}
                  {...tipProps(
                    `${i + 1}위 c${r.id}: 질문과의 코사인이 ${fmt(r.score, 3)}입니다.${r.tie ? ' 같은 값인 청크가 더 있어서 동점이고, 번호 순으로 셉니다.' : ''}${inK ? ` k = ${kk} 안이라 prompt에 들어갑니다.` : ` k = ${kk} 밖이라 prompt에 들어가지 못합니다.`}${need ? ' 왼쪽의 초록 줄은 이 질문의 답에 필요한 청크라는 표시입니다.' : ''}`,
                  )}
                  style={{
                    cursor: 'help',
                    padding: '3px 9px',
                    border: '1px solid var(--ifm-color-emphasis-300)',
                    borderLeft: `5px solid ${need ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)'}`,
                    borderRadius: 6,
                    fontSize: '0.82rem',
                    lineHeight: 1.4,
                    opacity: inK ? 1 : 0.4,
                    background: inK ? 'color-mix(in srgb, var(--va) 10%, transparent)' : undefined,
                  }}
                >
                  <b>{i + 1}위</b> c{r.id} · 코사인 {fmt(r.score, 3)}
                  {r.tie ? ' (동점)' : ''}
                  {need ? ' · 답에 필요' : ''}
                  <div>{r.text}</div>
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <Controls>
            <Btn onClick={advance}>{shownStep >= last ? '처음부터 다시 따라가기' : '한 홉 따라가기'}</Btn>
            {canDrop ? (
              <Btn on={drop >= 0} onClick={toggleDrop}>
                {drop >= 0 ? `추출에서 뺀 ${dropName} 되돌리기` : `추출에서 ${dropName} 빼기`}
              </Btn>
            ) : null}
          </Controls>
          <GraphView
            nodes={shownNodes}
            edges={shownEdges}
            uid="hc"
            W={380}
            H={340}
            fixed={KG_TALL}
            hlEdges={hlEdges}
            hlNodes={hlNodes}
            label="질문을 따라 간선을 걷는 그래프"
            tipProps={tipProps}
            nodeTip={(n, on) =>
              `${n.label}: ${n.lit ? '값(리터럴) 노드입니다. 점선 상자이고 목적어 자리에만 올 수 있습니다.' : '개체 노드입니다. 세 쌍의 주어나 목적어로 나온 이름입니다.'}${on ? ' 지금 따라가는 길 위에 있습니다.' : ''} 끌어서 옮길 수 있습니다.`
            }
            edgeTip={(e, hl) =>
              `(${labelOf(e.s)}, ${e.p}, ${labelOf(e.o)}): 세 쌍 하나가 간선 하나입니다. 화살표는 주어에서 목적어로 향합니다.${hl ? ' 지금 따라가고 있는 간선입니다.' : ''}`
            }
          />
          <Note>{walk.hops[shownStep].label}.</Note>
        </div>
      </div>
      <Stats>
        <div className={s.stat} {...tipProps(`답에 필요한 청크 ${q.need.length}개 중 k = ${kk} 안에 들어온 개수입니다. 모두 들어와야 벡터 검색으로 답할 수 있습니다.`)}>
          <span>벡터: 필요한 청크</span>
          <b className={s[full ? 'good' : 'bad']}>{`${got} / ${q.need.length}`}</b>
        </div>
        <div className={s.stat} {...tipProps('슬라이더 k로 고른, prompt에 들어간 청크의 개수입니다. 늘릴수록 무관한 청크도 같이 들어옵니다.')}>
          <span>벡터: 들어간 청크</span>
          <b>{`${kk}개`}</b>
        </div>
        <div className={s.stat} {...tipProps('간선을 끝까지 따라가 얻은 답입니다. 따라가는 중에는 …로 비어 있고, 길이 끊기면 찾지 못했다고 나옵니다.')}>
          <span>그래프: 답</span>
          <b className={shownStep === last ? s[walk.ok ? 'good' : 'bad'] : undefined}>{shownStep === last ? walk.answer : '…'}</b>
        </div>
        <div className={s.stat} {...tipProps('간선 하나를 건너는 것이 한 홉입니다. 이 질문에서 답에 닿기까지 건너야 하는 간선의 수입니다.')}>
          <span>그래프: 건넌 홉 수</span>
          <b>{last}</b>
        </div>
      </Stats>
      <Note>
        {q.id === 'B'
          ? '질문에 인사팀이라는 말이 없어서, 인사팀의 팀장 청크와 재무팀의 팀장 청크가 질문에 똑같이 가깝습니다. 필요한 둘을 모두 넣으려면 k를 4까지 올려야 하고, 그만큼 무관한 청크도 들어옵니다. 그래프는 인사팀을 간선에서 찾아냅니다.'
          : q.id === 'C'
            ? '벡터 검색은 정답이 몇 개인지 모르는 채로 k를 정해야 합니다. 그래프는 조건에 맞는 간선을 모두 세어 개수를 바로 냅니다. 규정이 수천 개라면 k로는 셀 수 없습니다.'
            : '질문에 개체 이름이 그대로 있으면 벡터 검색도 첫 번째로 맞는 청크를 올립니다. 한 홉짜리 질문에서는 둘이 크게 다르지 않습니다.'}
        {drop >= 0 ? ' 그래프의 세 쌍이 하나라도 빠지면 길이 끊깁니다. 그래프의 답은 만들어진 그래프만큼만 정확합니다.' : ''}
      </Note>
      {tipLayer}
      </div>
    </Viz>
  );
}
