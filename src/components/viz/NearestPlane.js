import React, {useRef, useState} from 'react';
import {Viz, Controls, Slider, Stats, Stat, useDrag, styles as s} from './Viz';
import {makePoints} from './annSim';
import {useSvgTip} from './SvgTip';
import {Tip} from './rag/r1/ragHtmlTip';

const W = 500;
const H = 340;
const PTS = makePoints(60, 21).map((p) => [20 + p[0] * (W - 40), 20 + p[1] * (H - 40)]);

export default function NearestPlane() {
  const ref = useRef(null);
  const [q, setQ] = useState([250, 170]);
  const [k, setK] = useState(3);
  const {tipProps, tipLayer} = useSvgTip();
  const {start, svgProps} = useDrag(ref, W, H, (id, p) => {
    setQ([Math.max(8, Math.min(W - 8, p[0])), Math.max(8, Math.min(H - 8, p[1]))]);
  });

  const ranked = PTS.map((p, i) => ({i, d: Math.hypot(p[0] - q[0], p[1] - q[1])})).sort((a, b) => a.d - b.d);
  const near = new Set(ranked.slice(0, k).map((r) => r.i));
  const rankOf = {};
  ranked.forEach((r, n) => {
    rankOf[r.i] = n + 1;
  });
  const radius = ranked[k - 1].d;

  return (
    <Viz
      title="가장 가까운 점 k개 찾기"
      caption="질문(주황 점)을 끌어 보세요. 점선 원은 k번째로 가까운 점까지의 거리입니다. 임베딩은 이런 점입니다. 실제 임베딩은 차원이 훨씬 커서(예: 1024차원) 축이 1024개일 뿐 같은 문제입니다."
    >
      <Controls>
        <Slider label={<Tip text="질문과 가까운 순서로 몇 개를 돌려받을지입니다. 검색에서 prompt에 붙일 청크 수(top-k)와 같은 값입니다.">k (찾을 점 수)</Tip>} min={1} max={10} value={k} onChange={setK} />
      </Controls>
      <div className={s.tipWrap}>
      <div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="점들과 질문 점" {...svgProps}>
        <circle cx={q[0]} cy={q[1]} r={radius} fill="var(--vb)" fillOpacity="0.07" stroke="var(--vb)" strokeDasharray="5 4" {...tipProps(`k번째(${k}번째)로 가까운 점까지의 거리를 반지름으로 한 원입니다. 이 안에 든 점 ${k}개가 검색 결과입니다.`)} />
        {PTS.map((p, i) => (
          <circle
            key={i}
            cx={p[0]}
            cy={p[1]}
            r={near.has(i) ? 6 : 4}
            fill={near.has(i) ? 'var(--va)' : 'var(--ifm-color-emphasis-400)'}
            {...tipProps(
              near.has(i)
                ? `임베딩 하나(청크 하나)입니다. 질문과 ${rankOf[i]}번째로 가까워서 k=${k} 안에 들었습니다. 이 점의 청크가 prompt에 붙습니다.`
                : `임베딩 하나(청크 하나)입니다. 질문과 ${rankOf[i]}번째로 가까워 k=${k} 밖입니다. 전부 비교하는 방식은 이런 점까지 모두 거리를 계산합니다.`
            )}
          />
        ))}
        <circle
          cx={q[0]}
          cy={q[1]}
          r={11}
          fill="var(--vb)"
          fillOpacity="0.25"
          stroke="var(--vb)"
          strokeWidth="2"
          onPointerDown={start('q')}
          {...tipProps('질문 벡터입니다. 끌어서 옮기면 가까운 점 k개가 바뀝니다. 실제 검색에서는 질문을 임베딩한 결과가 이 자리에 놓입니다.')}
          style={{cursor: 'grab'}}
        />
      </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label={<Tip text="질문과 가장 가까운 점을 몇 개 찾았는지입니다. 슬라이더의 k와 같습니다.">찾은 점 수 k</Tip>} value={k} />
        <Stat label={<Tip text="질문 점과 거리를 계산한 점의 수입니다. 인덱스 없이 전부 비교하면 점 수만큼 거리를 계산합니다.">질문과 비교한 점 수</Tip>} value={`${PTS.length}개 (전부)`} />
      </Stats>
    </Viz>
  );
}
