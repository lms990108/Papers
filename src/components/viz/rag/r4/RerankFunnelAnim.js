import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {QUERIES, bm25List, denseList, rrf} from './advData';

// reranking의 깔때기를 자동으로 재생한다.
// 1단계 검색이 청크를 순서대로 세움 -> 위에서 n개가 후보 -> reranker가 후보를 한 쌍씩 읽고 점수 -> 점수순 재정렬 -> 위에서 m개만 prompt.
// 질문은 "휴가 일수". 1단계 순서는 같은 문서 위 그림(HybridFuse)의 RRF(k=60) 결과와 같은 코드로 계산한다.
// 재정렬 점수와 쌍당 10ms는 설명용 값이다(실제 모델 출력이 아님). 정답은 c1.
// n과 m은 버튼으로 바꾼다. 바꾸면 처음부터 다시 재생한다.
//
// 좌표 설계 (viewBox 480 x 340)
//   단계 막대: y 6~34, 알약 4개(폭 114, 간격 6, x = 3 + 120k)
//   왼쪽 패널 x 6~332, y 46~332: 제목 y 62, 행 8개(높이 28, 피치 32, 윗변 70 + 32*slot, 마지막 행 아래 y 322), 행 x 10~328(폭 318)
//     행 안: 순위 x 8, id x 34, 설명 x 58(최대 약 140px), 정답 알약 x 176~212, 막대 x 236~276(폭 40), 점수 오른쪽 끝 x 312
//     후보와 후보 밖 사이 점선: y = 68 + 32n
//   오른쪽 reranker 상자 x 340~474, y 46~184: 제목 y 62, 설명 y 79/94, 구분선 y 102, 상태 줄 y 118/134/150/166
//   화살표 y 186~195, prompt 상자 x 340~474, y 198~332: 제목 y 214, 자리 m개(x 348~466, 높이 26, 피치 30, 윗변 224 + 30j, 최대 3개면 y 310까지)

const W = 480;
const H = 340;
const STEP_MS = 2600;
const MS = 10;
const BIG = 1000000;

const Q = QUERIES[0];
const ANS = Q.answer[0];
// 1단계 순서: 키워드(BM25)와 임베딩 순위를 RRF(k=60)로 합친 결과
const FIRST = rrf([bm25List(Q.toks), denseList(Q.dense)], 60).order;
// 설명용 재정렬 점수
const RERANK = {c1: 0.94, c2: 0.12, c3: 0.35, c4: 0.18, c5: 0.02, c6: 0.21, c7: 0.03, c8: 0.01};
// 행에 들어가는 청크 요약(원문은 advData의 청크 텍스트)
const LABEL = {
  c1: '연차 15일, 첫해 11일',
  c2: '병가는 연차와 별도',
  c3: '연차 최대 5일 이월',
  c4: '휴가 신청은 사흘 전',
  c5: '출장비는 끝난 뒤 정산',
  c6: '경조사 휴가 결혼 5일',
  c7: 'ERR-4021 연차 신청 오류',
  c8: 'ERR-4012 급여 조회 오류',
};
const N_OPTIONS = [2, 3, 8];
const M_OPTIONS = [1, 2, 3];
const ROW_X = 10;
const rowTop = (slot) => 70 + slot * 32;
const comma = (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export default function RerankFunnelAnim() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const [n, setN] = useState(3);
  const [m, setM] = useState(2);

  // 단계 번호: 0 후보 도착, 1..n 한 쌍씩 점수, n+1 재정렬, n+2 상위 m개
  const RERANK_PHASE = n + 1;
  const CUT_PHASE = n + 2;
  const LAST = CUT_PHASE;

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
    const id = setInterval(() => setI((x) => (x >= LAST ? 0 : x + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, LAST]);

  const ph = Math.min(i, LAST);

  // 계산: 후보, 재정렬 순서, 최종 목록
  const cand = FIRST.slice(0, n);
  const reranked = cand.slice().sort((a, b) => RERANK[b] - RERANK[a] || a.localeCompare(b));
  const cnt = Math.min(m, n);
  const finalIds = reranked.slice(0, cnt);
  const inCand = cand.indexOf(ANS) >= 0;
  const before = FIRST.indexOf(ANS) + 1;
  const after = reranked.indexOf(ANS) + 1;
  const hit = finalIds.indexOf(ANS) >= 0;
  const calls = Math.min(ph, n);
  const curIdx = ph >= 1 && ph <= n ? ph - 1 : -1;
  const reranking = ph >= RERANK_PHASE;
  const cutting = ph >= CUT_PHASE;

  const choose = (nn, mm) => {
    setN(nn);
    setM(mm);
    setI(0);
    setPlaying(!still);
  };

  const orderTxt = reranked.map((id) => `${id} ${fmt(RERANK[id], 2)}`).join(' > ');
  const candTxt = cand.join(', ');
  const finalTxt = finalIds.join(', ');
  const curId = curIdx >= 0 ? cand[curIdx] : null;

  const caps = [];
  caps.push(
    `질문은 "휴가 일수"입니다. 1단계 검색(위 그림의 RRF, k = 60)이 청크 8개를 이 순서로 세웠고, 위에서 n = ${n}개(${candTxt})가 후보입니다. 나머지는 후보 밖이라 reranker가 보지 않습니다. 정답은 c1이고 1단계 ${before}위입니다. ${inCand ? `n = ${n} 안에 들어 있습니다.` : `n = ${n} 밖이라 후보에 없습니다.`}`,
  );
  cand.forEach((id, k) => {
    caps.push(
      `reranker가 질문과 ${id}를 한 입력으로 읽고 점수 ${fmt(RERANK[id], 2)}를 매깁니다.${id === ANS ? ' 이 청크가 정답 c1입니다.' : ''} 한 쌍을 점수화하려면 모델을 한 번 돌리고, 쌍당 ${MS}ms를 순차로 더하면 지금까지 ${k + 1}번, ${(k + 1) * MS}ms입니다.`,
    );
  });
  caps.push(
    inCand
      ? `후보 ${n}개의 점수가 모두 나왔습니다. 점수가 큰 순서로 다시 줄을 세웁니다: ${orderTxt}. 정답 c1은 1단계 ${before}위에서 ${after}위로 올라왔습니다. 호출은 ${n}번, ${n * MS}ms입니다.`
      : `후보 ${n}개의 점수가 모두 나왔습니다. 점수가 큰 순서로 다시 줄을 세웁니다: ${orderTxt}. 정답 c1은 1단계 ${before}위라서 후보에 없고, reranker는 c1을 한 번도 보지 못했습니다. 호출은 ${n}번, ${n * MS}ms입니다.`,
  );
  caps.push(
    `위에서 m = ${m}개(${finalTxt})만 prompt에 붙입니다.${cnt < m ? ` 후보가 ${n}개뿐이라 ${cnt}개만 붙습니다.` : ''} ${hit ? '정답 c1이 들어 있어 모델이 근거를 읽을 수 있습니다.' : '정답 c1이 없어 모델은 근거 없이 답하게 됩니다. reranking은 후보 안의 순서만 바로잡고 후보 밖의 정답은 살리지 못합니다.'} 청크 ${comma(BIG)}개를 전부 이 모델로 매기면 ${comma(BIG)}번 × ${MS}ms = ${comma((BIG * MS) / 1000)}초(약 2시간 47분)라서, 값싼 검색이 후보 n개로 먼저 줄입니다. 배치와 병렬을 무시한 단순 계산입니다.`,
  );

  // 오른쪽 reranker 상자의 상태 줄
  let lines;
  if (ph === 0) lines = ['후보 도착', `${n}개 대기 중`, '호출 0번', '누적 0ms'];
  else if (curId) lines = [`질문 + ${curId}`, `→ 점수 ${fmt(RERANK[curId], 2)}`, `호출 ${calls}번`, `누적 ${calls * MS}ms`];
  else if (!cutting) lines = ['점수 큰 순으로', '다시 줄 세움', `호출 ${n}번`, `누적 ${n * MS}ms`];
  else lines = [`위에서 ${cnt}개만`, '내보냅니다', `호출 ${n}번`, `누적 ${n * MS}ms`];

  const tr = still ? 'none' : 'opacity 500ms ease';
  const trMove = still ? 'none' : 'transform 700ms ease, opacity 500ms ease';
  const trBox = still ? 'none' : 'fill 400ms ease, stroke 400ms ease, stroke-width 400ms ease';

  const stages = [`1 후보 ${n}개`, '2 점수 매김', '3 재정렬', `4 상위 ${m}개`];
  const stageNow = ph === 0 ? 0 : ph <= n ? 1 : ph === RERANK_PHASE ? 2 : 3;

  return (
    <Viz
      title="reranking 깔때기: 후보 n개를 한 쌍씩 다시 매기고 상위 m개만 통과"
      caption={`같은 과정을 자동으로 되풀이해 보여 줍니다. 질문은 휴가 일수이고 1단계 순서는 위 그림의 RRF(k = 60) 결과입니다. 재정렬 점수와 쌍당 ${MS}ms는 설명용 값입니다. 본문의 n = 20, m = 5 예는 20번 × ${MS}ms = 200ms입니다.`}
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setI(0); }}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, ph - 1)); }}>이전</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(LAST, ph + 1)); }}>다음</Btn>
        <span className={s.ts}>{ph + 1} / {LAST + 1}</span>
      </Controls>
      <Controls>
        <span className={s.ctl}>후보 수 n</span>
        {N_OPTIONS.map((x) => (
          <Btn key={`n-${x}`} on={n === x} onClick={() => choose(x, m)}>{`n = ${x}`}</Btn>
        ))}
        <span className={s.ctl}>최종 개수 m</span>
        {M_OPTIONS.map((x) => (
          <Btn key={`m-${x}`} on={m === x} onClick={() => choose(n, x)}>{`m = ${x}`}</Btn>
        ))}
      </Controls>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        style={{maxWidth: 560, margin: '0 auto', display: 'block'}}
        role="img"
        aria-label="1단계 검색이 세운 청크 8개 중 위에서 n개가 후보가 되고, reranker가 후보를 한 쌍씩 읽어 점수를 매기고, 점수가 큰 순서로 다시 줄을 세워 위에서 m개만 prompt에 붙이는 과정"
      >
        {/* 단계 막대 */}
        {stages.map((name, k) => {
          const on = stageNow === k;
          return (
            <g key={`stage-${k}`} transform={`translate(${3 + 120 * k}, 6)`}>
              <rect
                width={114}
                height={28}
                rx={14}
                style={{
                  fill: on ? 'color-mix(in srgb, var(--va) 20%, var(--ifm-background-surface-color))' : 'var(--ifm-background-surface-color)',
                  stroke: on ? 'var(--va)' : 'var(--ifm-color-emphasis-300)',
                  strokeWidth: on ? 2.5 : 1,
                  transition: trBox,
                }}
              />
              <text x={57} y={19} textAnchor="middle" className={on ? s.t : s.ts} style={{fontWeight: on ? 700 : 400}}>{name}</text>
            </g>
          );
        })}

        {/* 왼쪽: 청크 줄 */}
        <rect x={6} y={46} width={326} height={286} rx={8} style={{fill: 'var(--ifm-background-surface-color)', stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}} />
        <text x={14} y={62} className={s.ts}>{reranking ? '재정렬한 순서 (후보 안에서만 바뀜)' : '1단계 검색이 세운 순서'}</text>

        {FIRST.map((id, idx) => {
          const isCand = idx < n;
          const slot = isCand && reranking ? reranked.indexOf(id) : idx;
          const scored = isCand && ph >= idx + 1;
          const cur = curIdx === idx;
          const passed = cutting && finalIds.indexOf(id) >= 0;
          const dropped = cutting && isCand && !passed;
          const dim = !isCand || dropped;
          const stroke = cur ? 'var(--va)' : passed ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)';
          const fill = passed
            ? 'color-mix(in srgb, var(--vok) 14%, var(--ifm-background-surface-color))'
            : cur
              ? 'color-mix(in srgb, var(--va) 12%, var(--ifm-background-surface-color))'
              : 'var(--ifm-background-surface-color)';
          const sc = RERANK[id];
          return (
            <g key={`row-${id}`} style={{transform: `translate(${ROW_X}px, ${rowTop(slot)}px)`, opacity: dim ? 0.45 : 1, transition: trMove}}>
              <rect x={0} y={0} width={318} height={28} rx={6} style={{fill, stroke, strokeWidth: cur || passed ? 2 : 1, transition: trBox}} />
              <text x={8} y={18} className={s.ts}>{`${slot + 1}위`}</text>
              <text x={34} y={18} className={s.t} style={{fontWeight: 700}}>{id}</text>
              <text x={58} y={18} className={s.ts}>{LABEL[id]}</text>
              {id === ANS ? (
                <g>
                  <rect x={176} y={6} width={36} height={16} rx={8} style={{fill: 'color-mix(in srgb, var(--vc) 18%, var(--ifm-background-surface-color))', stroke: 'var(--vc)', strokeWidth: 1.5}} />
                  <text x={194} y={18} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--vc)'}}>정답</text>
                </g>
              ) : null}
              {isCand ? (
                <g>
                  <rect x={236} y={9} width={40} height={10} rx={3} style={{fill: 'var(--ifm-color-emphasis-100)', stroke: 'none', strokeWidth: 0}} />
                  <rect x={236} y={9} width={sc * 40} height={10} rx={3} style={{fill: passed ? 'var(--vok)' : 'var(--vb)', stroke: 'none', strokeWidth: 0, opacity: scored ? 1 : 0, transition: tr}} />
                  <text x={312} y={19} textAnchor="end" className={s.t} style={{fontWeight: 700}}>{scored ? fmt(sc, 2) : '–'}</text>
                </g>
              ) : (
                <text x={312} y={18} textAnchor="end" className={s.ts}>후보 밖</text>
              )}
            </g>
          );
        })}
        {n < FIRST.length ? (
          <line x1={ROW_X} y1={68 + 32 * n} x2={ROW_X + 318} y2={68 + 32 * n} style={{stroke: 'var(--ifm-color-emphasis-500)', strokeWidth: 1.5, strokeDasharray: '5 4'}} />
        ) : null}

        {/* 오른쪽 위: reranker */}
        <rect
          x={340}
          y={46}
          width={134}
          height={138}
          rx={8}
          style={{
            fill: 'var(--ifm-background-surface-color)',
            stroke: curId ? 'var(--va)' : 'var(--ifm-color-emphasis-300)',
            strokeWidth: curId ? 2.5 : 1,
            transition: trBox,
          }}
        />
        <text x={348} y={62} className={s.t} style={{fontWeight: 700}}>reranker</text>
        <text x={348} y={79} className={s.ts}>질문과 청크를</text>
        <text x={348} y={94} className={s.ts}>한 입력으로 읽음</text>
        <line x1={348} y1={102} x2={466} y2={102} style={{stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}} />
        {lines.map((line, k) => (
          <text key={`line-${k}`} x={348} y={118 + k * 16} className={k === 0 ? s.t : s.ts} style={{fontWeight: k === 0 ? 700 : 400}}>{line}</text>
        ))}

        {/* 화살표 */}
        <polygon points="399,186 415,186 407,195" style={{fill: cutting ? 'var(--vok)' : 'var(--ifm-color-emphasis-400)', stroke: 'none', strokeWidth: 0, transition: trBox}} />

        {/* 오른쪽 아래: prompt */}
        <rect
          x={340}
          y={198}
          width={134}
          height={134}
          rx={8}
          style={{
            fill: 'var(--ifm-background-surface-color)',
            stroke: cutting ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)',
            strokeWidth: cutting ? 2 : 1,
            strokeDasharray: cutting ? 'none' : '5 4',
            transition: trBox,
          }}
        />
        <text x={348} y={214} className={s.ts}>{`prompt (m = ${m})`}</text>
        {Array.from({length: m}, (_, j) => {
          const id = cutting ? finalIds[j] : undefined;
          const y = 224 + j * 30;
          return (
            <g key={`slot-${j}`}>
              <rect
                x={348}
                y={y}
                width={118}
                height={26}
                rx={6}
                style={{
                  fill: id ? 'color-mix(in srgb, var(--vok) 14%, var(--ifm-background-surface-color))' : 'var(--ifm-background-surface-color)',
                  stroke: id ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)',
                  strokeWidth: id ? 1.5 : 1,
                  strokeDasharray: id ? 'none' : '4 3',
                  transition: trBox,
                }}
              />
              {id ? (
                <g>
                  <text x={356} y={y + 18} className={s.t} style={{fontWeight: 700}}>{id}</text>
                  <text x={382} y={y + 18} className={s.ts}>{fmt(RERANK[id], 2)}</text>
                  {id === ANS ? <text x={458} y={y + 18} textAnchor="end" className={s.ts} style={{fontWeight: 700, fill: 'var(--vc)'}}>정답</text> : null}
                </g>
              ) : (
                <text x={407} y={y + 18} textAnchor="middle" className={s.ts}>{cutting ? '후보 부족' : '비어 있음'}</text>
              )}
            </g>
          );
        })}
      </svg>
      <Stats>
        <Stat
          label="정답 c1의 순위"
          value={!reranking ? `1단계 ${before}위` : inCand ? `${before}위 → ${after}위` : `${before}위 → 후보 밖`}
          tone={reranking ? (inCand ? 'good' : 'bad') : undefined}
        />
        <Stat label="reranker 호출" value={`${calls}번`} />
        <Stat label="누적 시간(순차 가정)" value={`${calls * MS}ms`} />
        <Stat label="정답이 prompt에 붙었나" value={cutting ? (hit ? '붙음' : '못 붙음') : '-'} tone={cutting ? (hit ? 'good' : 'bad') : undefined} />
      </Stats>
      <Note>{caps[ph]}</Note>
    </Viz>
  );
}
