import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// contextual retrieval 흐름: 문서 하나(청크 5개)가 LLM 호출 5번이 되고, 호출마다 문서 전체 + 청크를 읽는다.
// 첫 호출은 문서 부분을 캐시에 쓰고(주황), 2~5번째는 캐시에서 읽는다(파랑 옅게). 출력은 청크마다 맥락 문장 75 token.
// 맥락 + 청크가 임베딩 모델과 BM25 색인 두 곳으로 간다.
// 숫자는 예제 규모: 청크 500 token, 문서 2,500 token, 지시문 50 token, 맥락 문장 평균 75 token(Anthropic 글의 50~100 token 범위).
// 좌표: viewBox 460 x 420. 열 5개, 열 폭 84, 간격 2.

const W = 460;
const H = 420;
const N = 5;
const COL_W = 84;
const GAP = 4;
const LEFT = (W - (N * COL_W + (N - 1) * GAP)) / 2;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-500)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const colX = (i) => LEFT + i * (COL_W + GAP);
const colC = (i) => colX(i) + COL_W / 2;

const DOC_Y = 30;
const DOC_H = 36;
const CALL_Y = 110;
const CALL_H = 84;
const OUT_Y = 236;
const OUT_H = 44;
const SINK_Y = 340;
const SINK_H = 44;

function Arrow({x1, y1, x2, y2, color = LINE}) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const a = 6;
  const p1 = `${x2 - a * Math.cos(ang - 0.4)},${y2 - a * Math.sin(ang - 0.4)}`;
  const p2 = `${x2 - a * Math.cos(ang + 0.4)},${y2 - a * Math.sin(ang + 0.4)}`;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.3} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={color} />
    </g>
  );
}

export default function InputQualityContextualPipeline() {
  const {tipProps, tipLayer} = useSvgTip();
  const sinks = [
    {x: 40, w: 180, label: '임베딩 모델', sub: '→ embedding 필드', tip: '맥락 문장을 앞에 붙인 청크를 임베딩합니다. "전년도 대비 3% 늘었다"만 있던 청크가 어느 보고서의 어느 절인지 담은 벡터가 됩니다.'},
    {x: 240, w: 180, label: 'BM25 색인', sub: '→ ES body·context 필드', tip: '같은 글을 BM25 색인에도 넣습니다. 맥락 문장에 든 "인사팀", "채용" 같은 낱말로도 키워드 검색이 걸립니다.'},
  ];
  return (
    <Viz
      title="contextual retrieval: 청크마다 LLM이 맥락 문장을 쓰는 흐름"
      caption="문서 하나가 청크 5개로 나뉘면 LLM 호출도 5번입니다. 호출마다 문서 전체(2,500 token)와 그 청크(500 token)를 읽히고, 문서 부분은 첫 호출에서 캐시에 쓴 뒤 나머지 4번은 캐시에서 읽습니다. 출력된 맥락 문장을 청크 앞에 붙여 임베딩과 BM25 색인 두 곳에 넣습니다. token 수는 예제 규모의 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="맨 위 문서 하나가 청크 1부터 5로 나뉜다. 각 청크마다 LLM 호출이 하나씩 있고, 호출은 문서 전체 2,500 token과 청크 500 token을 읽는다. 첫 호출은 문서를 캐시에 쓰고 나머지는 캐시에서 읽는다. 호출마다 맥락 문장 약 75 token이 나와 청크 앞에 붙고, 결과가 임베딩 모델과 BM25 색인으로 간다."
        >
          {/* 문서 */}
          <text x={LEFT} y={DOC_Y - 10} className={s.t} style={{fontWeight: 700}}>
            문서 1건 = 청크 5개, 2,500 token
          </text>
          {Array.from({length: N}, (_, i) => (
            <g key={`d${i}`} {...tipProps(`청크 ${i + 1}: 500 token. 이 청크 하나에 LLM 호출이 하나씩 붙습니다.`)}>
              <rect x={colX(i)} y={DOC_Y} width={COL_W} height={DOC_H} rx={4} fill={tint('var(--va)', 22)} stroke="var(--va)" strokeWidth={1.2} />
              <text x={colC(i)} y={DOC_Y + 22} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                청크 {i + 1}
              </text>
            </g>
          ))}

          {/* 문서 → 호출 */}
          {Array.from({length: N}, (_, i) => (
            <Arrow key={`a${i}`} x1={colC(i)} y1={DOC_Y + DOC_H} x2={colC(i)} y2={CALL_Y - 2} />
          ))}

          {/* LLM 호출 */}
          {Array.from({length: N}, (_, i) => {
            const first = i === 0;
            const cacheColor = first ? 'var(--vb)' : 'var(--va)';
            const tip = first
              ? '호출 1: 입력은 문서 2,500 + 청크 500 + 지시문 50 = 3,050 token입니다. 문서 부분을 prompt 캐시에 씁니다. 제공자에 따라 캐시 쓰기에는 웃돈이 붙기도 합니다.'
              : `호출 ${i + 1}: 입력은 같은 3,050 token이지만 문서 2,500 token은 캐시에서 읽습니다. 캐시 읽기는 일반 입력보다 싸게 매겨져 같은 문서를 되풀이해 읽는 비용이 줄어듭니다.`;
            return (
              <g key={`c${i}`} {...tipProps(tip)}>
                <rect x={colX(i)} y={CALL_Y} width={COL_W} height={CALL_H} rx={7} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.3} />
                <text x={colC(i)} y={CALL_Y + 16} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700}}>
                  LLM 호출 {i + 1}
                </text>
                <TipMark x={colC(i)} y={CALL_Y + 16} text={`LLM 호출 ${i + 1}`} size={11.5} bold />
                <rect x={colX(i) + 6} y={CALL_Y + 24} width={COL_W - 12} height={30} rx={4} fill={tint(cacheColor, first ? 30 : 14)} stroke={cacheColor} strokeOpacity={0.7} strokeDasharray={first ? 'none' : '3 2'} />
                <text x={colC(i)} y={CALL_Y + 37} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                  문서 2,500
                </text>
                <text x={colC(i)} y={CALL_Y + 50} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: cacheColor, fontWeight: 600}}>
                  {first ? '캐시에 씀' : '캐시에서 읽음'}
                </text>
                <text x={colC(i)} y={CALL_Y + 70} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                  + 청크 500
                </text>
              </g>
            );
          })}

          {/* 호출 → 출력 */}
          {Array.from({length: N}, (_, i) => (
            <Arrow key={`b${i}`} x1={colC(i)} y1={CALL_Y + CALL_H} x2={colC(i)} y2={OUT_Y - 2} />
          ))}

          {/* 출력 */}
          {Array.from({length: N}, (_, i) => (
            <g key={`o${i}`} {...tipProps(`출력: 청크 ${i + 1}이 문서 안에서 무엇에 관한 부분인지 쓴 맥락 문장(평균 75 token)입니다. 이 문장을 청크 ${i + 1} 앞에 붙입니다.`)}>
              <rect x={colX(i)} y={OUT_Y} width={COL_W} height={OUT_H} rx={4} fill={tint('var(--va)', 22)} stroke="var(--va)" strokeWidth={1.2} />
              <rect x={colX(i)} y={OUT_Y} width={COL_W} height={14} rx={4} fill={tint('var(--vc)', 45)} stroke="var(--vc)" strokeWidth={1.2} />
              <text x={colC(i)} y={OUT_Y + 11} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: 'var(--ifm-font-color-base)'}}>
                맥락 75
              </text>
              <text x={colC(i)} y={OUT_Y + 33} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                청크 {i + 1}
              </text>
            </g>
          ))}

          {/* 출력 → 두 곳 */}
          {Array.from({length: N}, (_, i) =>
            sinks.map((k) => <Arrow key={`s${i}-${k.x}`} x1={colC(i)} y1={OUT_Y + OUT_H} x2={k.x + k.w / 2} y2={SINK_Y - 2} color={tint(LINE, 70)} />)
          )}
          {sinks.map((k) => (
            <g key={k.label} {...tipProps(k.tip)}>
              <rect x={k.x} y={SINK_Y} width={k.w} height={SINK_H} rx={8} fill={tint('var(--va)', 10)} stroke="var(--va)" strokeWidth={1.5} />
              <text x={k.x + k.w / 2} y={SINK_Y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {k.label}
              </text>
              <TipMark x={k.x + k.w / 2} y={SINK_Y + 18} text={k.label} bold />
              <text x={k.x + k.w / 2} y={SINK_Y + 34} textAnchor="middle" className={s.ts}>
                {k.sub}
              </text>
            </g>
          ))}
          <text x={W / 2} y={H - 8} textAnchor="middle" className={s.ts}>
            청크 100만 개 = 호출 100만 번, 입력의 82%가 문서 반복
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
