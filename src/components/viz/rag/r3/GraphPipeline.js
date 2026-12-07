import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Note, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import GraphCanvas from './GraphCanvas';
import {CHUNKS, LEVELS, buildGraph, commOf, GROUP_COLORS} from './graphToy';

// 풀이가 있는 이름표에 붙이는 점선 밑줄(HTML용)
const UL = {textDecoration: 'underline dotted', textDecorationColor: 'var(--ifm-color-emphasis-500)', textUnderlineOffset: 3};
const STEPS = ['청크', '개체·관계 추출', '그래프', '커뮤니티', '요약'];
const box = {
  padding: '8px 12px',
  border: '1px solid var(--ifm-color-emphasis-300)',
  borderRadius: 8,
  background: 'var(--ifm-background-color)',
  fontSize: '0.88rem',
  lineHeight: 1.55,
};

export default function GraphPipeline() {
  const [step, setStep] = useState(2); // 그래프 단계에서 시작한다
  const {tipProps, tipLayer} = useSvgTip();
  const g = buildGraph(CHUNKS.length);
  const entMentions = CHUNKS.reduce((a, c) => a + c.ents.length, 0);
  const relMentions = CHUNKS.reduce((a, c) => a + c.rels.length, 0);
  const heavy = g.edges.filter((e) => e.w > 1);
  const comms = LEVELS[1].comms;
  const gi = (node) => {
    const c = commOf(1, node);
    return c ? comms.indexOf(c) : -1;
  };

  return (
    <Viz
      title="GraphRAG 색인: 청크에서 요약까지"
      caption="처음에는 3단계(그래프)가 열려 있습니다. 단계 버튼을 눌러 앞뒤로 오가 보세요. 청크, 개체, 관계, 커뮤니티 나눔과 요약문은 모두 설명용 값입니다. 실제 LLM이 추출한 결과도, 실제 커뮤니티 탐지 결과도 아닙니다."
    >
      <div className={s.tipWrap}>
      <Controls>
        {STEPS.map((name, i) => (
          <Btn key={name} on={i === step} onClick={() => setStep(i)}>
            {i + 1}. {name}
          </Btn>
        ))}
      </Controls>

      {step <= 1 ? (
        <div style={{display: 'grid', gap: 6}}>
          {CHUNKS.map((c) => (
            <div key={c.id} style={box}>
              <b {...tipProps('문서를 일정한 길이로 자른 조각(청크) 하나입니다. 괄호 안 번호는 청크 번호이고, 그래프의 간선이 어느 청크에서 나왔는지 따라가는 데 씁니다.')}>
                <span style={UL}>청크 [{c.id}]</span>
              </b>{' '}
              {c.text}
              {step === 1 ? (
                <div className={s.legend} style={{marginTop: 4}}>
                  <span {...tipProps('LLM이 청크에서 뽑은 이름입니다. 사람, 팀, 프로젝트, 시스템처럼 그래프에서 노드가 됩니다.')}>
                    <span style={UL}>개체</span>: {c.ents.join(', ')}
                  </span>
                  <br />
                  <span {...tipProps('개체 둘을 잇는 (주어, 관계, 목적어) 세 쌍입니다. 그래프에서는 노드 사이의 간선 하나가 됩니다.')}>
                    <span style={UL}>관계</span>: {c.rels.map((r) => `(${r[0]}, ${r[1]}, ${r[2]})`).join(' ')}
                  </span>
                </div>
              ) : null}
            </div>
          ))}
          {step === 0 ? <Note>문서를 청킹으로 나눈 상태입니다. 아직 아무것도 추출하지 않았습니다. 다음 단계에서 LLM이 청크마다 개체와 관계를 뽑습니다.</Note> : null}
        </div>
      ) : null}

      {step === 2 ? <GraphCanvas nodes={g.nodes} edges={g.edges} showRel label="청크 6개에서 만든 그래프. 선 위의 글자는 관계 이름이고 굵은 선은 두 청크에서 나온 관계입니다" /> : null}

      {step === 3 ? (
        <GraphCanvas
          nodes={g.nodes}
          edges={g.edges}
          color={(node) => GROUP_COLORS[Math.max(0, gi(node)) % GROUP_COLORS.length]}
          tag={(node) => (commOf(1, node) ? commOf(1, node).tag : '')}
          edgeOn={(e) => gi(e.a) === gi(e.b)}
          label="커뮤니티별로 색을 칠한 그래프"
        />
      ) : null}

      {step === 4 ? (
        <div className={s.two}>
          {comms.map((c, i) => (
            <div key={c.id} style={{...box, borderColor: GROUP_COLORS[i]}}>
              <b {...tipProps(`촘촘히 이어진 노드 묶음입니다. 이 묶음에는 노드 ${c.nodes.length}개가 있고, LLM이 색인 때 이 묶음의 요약문을 미리 써 둡니다. 글로벌 검색은 이 요약들을 모아 답합니다.`)}>
                <span style={UL}>커뮤니티 {c.tag}</span>
              </b>{' '}
              ({c.nodes.join(', ')})
              <div>{c.summary}</div>
            </div>
          ))}
        </div>
      ) : null}

      {step === 2 ? (
        <Stats>
          <div className={s.stat} {...tipProps(`청크마다 뽑힌 개체 이름은 모두 ${entMentions}번(언급)이고, 같은 이름을 하나로 합치면 노드 ${g.nodes.length}개가 됩니다.`)}>
            <span>개체 언급 → 노드</span>
            <b>{`${entMentions} → ${g.nodes.length}`}</b>
          </div>
          <div className={s.stat} {...tipProps(`청크마다 뽑힌 관계는 모두 ${relMentions}번(언급)이고, 같은 관계는 하나로 합쳐 엣지(선) ${g.edges.length}개가 됩니다.`)}>
            <span>관계 언급 → 엣지</span>
            <b>{`${relMentions} → ${g.edges.length}`}</b>
          </div>
          <div className={s.stat} {...tipProps('같은 관계가 둘 이상의 청크에서 나오면 선이 하나로 합쳐지고 가중치(굵기)만 올라갑니다. 가중치가 2 이상인 선의 개수입니다.')}>
            <span>가중치 2 이상 엣지</span>
            <b>{`${heavy.length}개`}</b>
          </div>
        </Stats>
      ) : null}
      {step === 2 ? (
        <Note>
          같은 이름은 하나의 노드로 합니다. 같은 관계가 다른 청크에서 또 나오면 엣지는 하나이고 굵기(가중치)만 올라갑니다.
          {heavy.length ? ` 이 그림에서는 ${heavy.map((e) => `${e.a}-${e.b}`).join(', ')}(청크 ${heavy[0].chunks.join(', ')})가 그렇습니다.` : ''}
        </Note>
      ) : null}
      {step === 3 ? (
        <Note>색과 표지(A, B)가 같은 노드끼리 한 커뮤니티입니다. 점선은 두 커뮤니티를 가로지르는 관계입니다.</Note>
      ) : null}
      {tipLayer}
      </div>
    </Viz>
  );
}
