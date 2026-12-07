import React from 'react';
import {Viz, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {QUESTIONS, rank} from './kgToy';

// 벡터 검색이 막히는 두 질문을 보여 주는 정적 그림.
// ①: 답이 두 청크에 나뉜 질문. 청크 6개를 질문과의 코사인 순으로 줄 세우고 k=2에서 자른다(kgToy의 같은 데이터, 같은 문서의 HopCompare와 같은 값).
// ②: 항목을 모두 세야 하는 질문. 규정 청크 10개가 있는데 k=5이면 5개만 본다(설명용 예).
// 색: prompt에 들어가는 청크 파랑(--va), 답에 필요한 청크 초록(--vok), 놓친 청크와 틀린 개수 빨강(--vbad).
// 좌표: viewBox 460 x 452. 패널 ① T=4, ② T=316. k 경계 아래 줄은 경계 글자 자리로 20 더 내린다.

const W = 460;
const H = 452;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const Q = QUESTIONS[2]; // 연차 규정을 관리하는 팀의 팀장은 누구인가요?
const K1 = 2;
const T1 = 4;
const T2 = 316;
const ROW_Y0 = T1 + 62;
const ROW_H = 24;
const ROW_STEP = 28;
const CUT_GAP = 20; // k 경계 아래 줄을 더 내리는 거리
const rowY = (i) => ROW_Y0 + i * ROW_STEP + (i >= K1 ? CUT_GAP : 0);
const BAR_X = 292;
const BAR_W = 64;

const TIP_P1 = '답이 청크 두 곳에 나뉜 질문입니다. 어느 팀이 관리하는지는 한 청크에, 그 팀의 팀장이 누구인지는 다른 청크에 있습니다.';
const TIP_P2 = '조건에 맞는 항목을 모두 찾아야 셀 수 있는 질문입니다. 벡터 검색은 항목이 몇 개인지 모르는 채로 k를 정해야 합니다.';
const TIP_COS = '질문과 청크가 얼마나 닮았는지 나타내는 코사인 값입니다. 1에 가까울수록 닮았고, 이 그림의 값은 설명용으로 정한 벡터로 계산했습니다.';
const TIP_NEED = '답을 내려면 반드시 있어야 하는 청크입니다.';
const TIP_CUT = 'k=2의 경계입니다. 점수 순으로 위 2개만 prompt에 들어가고 아래는 버려집니다.';

const TIP_RULE_IN = '규정 청크 하나입니다. 위 5개(k=5)가 prompt에 들어갑니다.';
const TIP_RULE_OUT = '규정 청크 하나입니다. 순위가 6위 이하라서 k=5 밖이고, prompt에 들어가지 못해 세지 못합니다.';
const TIP_BRACKET = 'k=5로 prompt에 붙이는 범위입니다. 규정이 10개여도 청크는 5개만 봅니다.';
const TIP_COUNT = '벡터 검색이 보고 세는 개수입니다. 규정이 10개여도 청크를 5개만 보므로 답은 5를 넘을 수 없습니다.';

export default function KnowledgeGraphLimit() {
  const {tipProps, tipLayer} = useSvgTip();
  const ranked = rank(Q.vec);
  const cutY = rowY(K1 - 1) + ROW_H + 5;
  const needOut = ranked.map((r, i) => ({r, i})).filter((x) => Q.need.indexOf(x.r.id) >= 0 && x.i >= K1);
  const lostScore = needOut.length ? fmt(needOut[0].r.score, 3) : null;
  const tieIds = needOut.length ? ranked.filter((r) => r.tie && fmt(r.score, 3) === lostScore && Q.need.indexOf(r.id) < 0).map((r) => `c${r.id}`) : [];

  // 패널 ②
  const RN = 10;
  const R_W = 38;
  const R_GAP = 4;
  const R_X = (i) => 22 + i * (R_W + R_GAP);
  const R_Y = T2 + 64;
  const R_H = 28;

  return (
    <Viz
      title="벡터 검색이 막히는 두 가지 질문"
      caption="청크 6개와 코사인 값은 설명용으로 정한 벡터로 계산했고, 아래 계산 절의 그림과 같은 값입니다. 규정 청크 10개는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="벡터 검색이 막히는 두 질문. 첫째, 연차 규정을 관리하는 팀의 팀장을 물으면 청크를 코사인 순으로 줄 세웠을 때 연차 규정은 인사팀이 관리합니다가 1위, 연차는 15일입니다가 2위이고, 팀장이 김민수라는 청크는 무관한 두 청크와 동점이라 4위여서 k=2로는 들어오지 못한다. 둘째, 인사팀이 관리하는 규정이 10개일 때 k=5이면 청크를 5개만 보므로 센 개수가 5를 넘을 수 없다."
        >
          {/* ---------- 패널 ① ---------- */}
          <g {...tipProps(TIP_P1)}>
            <circle cx={19} cy={T1 + 9} r={9} fill={tint('var(--va)', 18)} stroke="var(--va)" strokeWidth={1.5} />
            <text x={19} y={T1 + 13} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              1
            </text>
            <text x={34} y={T1 + 14} className={s.t} style={{fontWeight: 700}}>
              답이 두 청크에 나뉜 질문
            </text>
            <TipMark x={34} y={T1 + 14} text="답이 두 청크에 나뉜 질문" bold anchor="start" />
          </g>
          <rect x={12} y={T1 + 26} width={W - 24} height={26} rx={13} fill={SURF} stroke={LINE} strokeWidth={1.5} />
          <text x={W / 2} y={T1 + 43} textAnchor="middle" className={s.t}>
            질문: {Q.text}
          </text>

          {ranked.map((r, i) => {
            const y = rowY(i);
            const inK = i < K1;
            const need = Q.need.indexOf(r.id) >= 0;
            const lost = need && !inK;
            const stroke = lost ? 'var(--vbad)' : inK ? 'var(--va)' : LINE;
            const tipRow = `${i + 1}위 c${r.id}: 질문과의 코사인이 ${fmt(r.score, 3)}입니다.${r.tie ? ' 같은 값인 청크가 더 있어서 동점이고, 번호 순으로 셉니다.' : ''}${inK ? ' k=2 안이라 prompt에 들어갑니다.' : ' k=2 밖이라 prompt에 들어가지 못합니다.'}${need ? ' 답에 필요한 청크입니다.' : ''}`;
            return (
              <g key={`row-${r.id}`} {...tipProps(tipRow)} opacity={inK || need ? 1 : 0.55}>
                <rect x={12} y={y} width={W - 24} height={ROW_H} rx={6} fill={inK ? tint('var(--va)', 12) : lost ? tint('var(--vbad)', 8) : SURF} stroke={stroke} strokeWidth={inK || lost ? 1.8 : 1} />
                <text x={20} y={y + 16} className={s.ts} style={{fontWeight: 700}}>
                  {i + 1}위
                </text>
                <text x={50} y={y + 16} className={s.t} style={{fontWeight: 700}}>
                  c{r.id}
                </text>
                <text x={76} y={y + 16} className={s.ts}>
                  {r.text}
                </text>
                <rect x={BAR_X} y={y + 7} width={BAR_W} height={10} rx={3} fill="var(--ifm-color-emphasis-100)" />
                <rect x={BAR_X} y={y + 7} width={r.score * BAR_W} height={10} rx={3} fill={need ? 'var(--vok)' : 'var(--ifm-color-emphasis-500)'} />
                <text x={BAR_X + BAR_W + 8} y={y + 16} className={s.ts} style={{fontVariantNumeric: 'tabular-nums', fontWeight: 700}}>
                  {fmt(r.score, 3)}
                </text>
                {need ? (
                  <g {...tipProps(TIP_NEED)}>
                    <rect x={W - 58} y={y + 4} width={40} height={16} rx={8} fill={tint('var(--vok)', 18)} stroke="var(--vok)" strokeWidth={1.2} />
                    <text x={W - 38} y={y + 16} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--vok)'}}>
                      필요
                    </text>
                    <TipMark x={W - 38} y={y + 16} text="필요" size={11.5} bold dy={3} />
                  </g>
                ) : null}
              </g>
            );
          })}

          {/* k=2 경계 */}
          <g {...tipProps(TIP_CUT)}>
            <line x1={12} y1={cutY} x2={W - 12} y2={cutY} stroke="var(--va)" strokeWidth={2} strokeDasharray="6 4" />
            <line x1={12} y1={cutY} x2={W - 12} y2={cutY} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={W - 12} y={cutY + 14} textAnchor="end" className={s.ts} style={{fill: 'var(--va)', fontWeight: 700, paintOrder: 'stroke', stroke: SURF, strokeWidth: 3}}>
              k=2: 여기까지만 prompt에
            </text>
          </g>

          {needOut.length ? (
            <g {...tipProps(`c${needOut[0].r.id}에는 '연차 규정'이라는 말이 없어서 질문과 닮지 않습니다.`)}>
              <text x={12} y={rowY(ranked.length - 1) + ROW_H + 18} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
                {`팀장이 나오는 c${needOut[0].r.id}는 ${needOut[0].i + 1}위${tieIds.length ? `, 무관한 ${tieIds.join('·')}과 같은 점수` : ''}라서 k=2에 못 들어옵니다`}
              </text>
              <TipMark
                x={12}
                y={rowY(ranked.length - 1) + ROW_H + 18}
                text={`팀장이 나오는 c${needOut[0].r.id}는 ${needOut[0].i + 1}위${tieIds.length ? `, 무관한 ${tieIds.join('·')}과 같은 점수` : ''}라서 k=2에 못 들어옵니다`}
                size={11.5}
                bold
                anchor="start"
              />
            </g>
          ) : null}
          <line x1={12} y1={T2 - 8} x2={W - 12} y2={T2 - 8} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 패널 ② ---------- */}
          <g {...tipProps(TIP_P2)}>
            <circle cx={19} cy={T2 + 9} r={9} fill={tint('var(--va)', 18)} stroke="var(--va)" strokeWidth={1.5} />
            <text x={19} y={T2 + 13} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              2
            </text>
            <text x={34} y={T2 + 14} className={s.t} style={{fontWeight: 700}}>
              항목을 모두 세야 하는 질문
            </text>
            <TipMark x={34} y={T2 + 14} text="항목을 모두 세야 하는 질문" bold anchor="start" />
          </g>
          <rect x={12} y={T2 + 26} width={W - 24} height={26} rx={13} fill={SURF} stroke={LINE} strokeWidth={1.5} />
          <text x={W / 2} y={T2 + 43} textAnchor="middle" className={s.t}>
            질문: 인사팀이 관리하는 규정은 몇 개인가요?
          </text>

          {Array.from({length: RN}, (_, i) => {
            const inK = i < 5;
            return (
              <g key={`rule-${i}`} {...tipProps(inK ? TIP_RULE_IN : TIP_RULE_OUT)}>
                <rect x={R_X(i)} y={R_Y} width={R_W} height={R_H} rx={6} fill={inK ? tint('var(--va)', 20) : SURF} stroke={inK ? 'var(--va)' : 'var(--vbad)'} strokeWidth={inK ? 1.8 : 1.5} strokeDasharray={inK ? undefined : '4 3'} />
                <text x={R_X(i) + R_W / 2} y={R_Y + 18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                  규정{i + 1}
                </text>
              </g>
            );
          })}
          <g {...tipProps(TIP_BRACKET)}>
            <path d={`M${R_X(0)} ${R_Y + R_H + 6} V${R_Y + R_H + 11} H${R_X(4) + R_W} V${R_Y + R_H + 6}`} fill="none" stroke={MUTED} strokeWidth={1.2} />
            <rect x={R_X(0)} y={R_Y + R_H + 4} width={R_X(4) + R_W - R_X(0)} height={10} fill="none" pointerEvents="all" />
            <text x={R_X(0)} y={R_Y + R_H + 28} className={s.ts}>
              k=5: 청크 5개만 봄
            </text>
            <TipMark x={R_X(0)} y={R_Y + R_H + 28} text="k=5: 청크 5개만 봄" size={11.5} anchor="start" />
          </g>
          <g {...tipProps(TIP_COUNT)}>
            <text x={R_X(5)} y={R_Y + R_H + 28} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              센 개수 5개 (실제 10개)
            </text>
            <TipMark x={R_X(5)} y={R_Y + R_H + 28} text="센 개수 5개 (실제 10개)" size={11.5} bold anchor="start" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
