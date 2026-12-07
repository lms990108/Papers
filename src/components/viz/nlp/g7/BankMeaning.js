import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 "은행"으로 시작하지만 뜻이 다른 두 문장을 앞만 읽는 모델과 앞뒤를 모두 읽는 모델에 넣었을 때 첫 token(은행)의 벡터가 어떻게 되는지 보여 주는 정적 그림.
// token을 쪼갠 모양과 벡터 값(숫자 둘)은 설명용이다. 앞만 읽으면 첫 자리 token은 읽을 것이 없어 두 문장에서 벡터가 같다.
// 좌표: viewBox 460 x 412. 패널 둘(P=0, P=210), 패널 안: 제목 P+16, 부제 P+32, 문장 이름 P+52, 화살 호 P+60~90, token P+90~118, 벡터 상자 P+132~166, 결론 P+190.

const W = 460;
const H = 412;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TOK_W = 52;
const TOK_PITCH = 55;
const TOK_H = 28;
const COL_X = [6, 237];

const SENTS = [
  {name: '문장 ①: 은행에서 돈을 찾았다', toks: ['은행', '에서', '돈을', '찾았다'], sense: '금융 기관'},
  {name: '문장 ②: 은행이 노랗게 물들었다', toks: ['은행', '이', '노랗게', '물들었다'], sense: '은행나무'},
];

const PANELS = [
  {
    P: 0,
    title: '앞만 읽는 모델 (다음 token 방식)',
    sub: '각 token은 자기 앞의 token만 읽습니다 (점선: 읽지 못함)',
    vecs: ['[0.4, 0.3]', '[0.4, 0.3]'],
    concl: '두 벡터가 똑같아 어느 은행인지 구별하지 못합니다',
    conclColor: 'var(--vbad)',
    both: false,
  },
  {
    P: 210,
    title: '앞뒤를 모두 읽는 모델 (버트)',
    sub: '각 token은 앞뒤의 모든 token을 읽습니다 (화살표: 읽는 token)',
    vecs: ['[0.9, 0.1]', '[0.1, 0.8]'],
    concl: '벡터가 달라져 뜻이 갈립니다',
    conclColor: 'var(--vok)',
    both: true,
  },
];

function Tok({x, y, text, hi, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={TOK_W} height={TOK_H} rx={6} fill={hi ? tint('var(--va)', 22) : SURF} stroke={hi ? 'var(--va)' : LINE} strokeWidth={hi ? 2.2 : 1.3} pointerEvents="all" />
      <text x={x + TOK_W / 2} y={y + 18} textAnchor="middle" className={s.ts} style={{fontWeight: hi ? 700 : 400, fill: 'var(--ifm-font-color-base)'}}>
        {text}
      </text>
      {tip ? <TipMark x={x + TOK_W / 2} y={y + 18} text={text} size={11.5} bold={hi} /> : null}
    </g>
  );
}

export default function BankMeaning() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="같은 '은행'인데 뜻이 다른 두 문장"
      caption="token을 쪼갠 모양과 벡터의 숫자(둘)는 설명용입니다. 실제 벡터는 수백 개의 숫자이고, 첫 자리 token은 앞에 읽을 것이 없다는 점이 핵심입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="은행에서 돈을 찾았다와 은행이 노랗게 물들었다 두 문장의 첫 token은 똑같이 은행이다. 위 그림은 앞만 읽는 모델이라 은행 자리가 읽을 token이 없어 두 문장에서 벡터가 0.4, 0.3으로 같고 어느 은행인지 구별하지 못한다는 것을 보여 준다. 아래 그림은 앞뒤를 모두 읽는 모델이라 은행이 뒤의 token까지 읽어 첫 문장에서는 0.9, 0.1 금융 기관, 둘째 문장에서는 0.1, 0.8 은행나무로 벡터가 달라진다는 것을 보여 준다."
        >
          <defs>
            <marker id="bmArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill="var(--va)" />
            </marker>
            <marker id="bmArrowGray" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {PANELS.map((pn, pi) => {
            const {P} = pn;
            const tokY = P + 90;
            return (
              <g key={pn.title}>
                <text x={CX} y={P + 16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                  {pn.title}
                </text>
                <text x={CX} y={P + 32} textAnchor="middle" className={s.ts}>
                  {pn.sub}
                </text>

                {SENTS.map((st, si) => {
                  const x0 = COL_X[si];
                  const tx = (k) => x0 + k * TOK_PITCH;
                  const cx = (k) => tx(k) + TOK_W / 2;
                  return (
                    <g key={st.name}>
                      <g {...tipProps(si === 0 ? '"은행"으로 시작하지만 돈을 맡기는 은행을 말하는 문장입니다.' : '"은행"으로 시작하지만 은행나무를 말하는 문장입니다.')}>
                        <text x={x0} y={P + 52} className={s.ts} style={{fontWeight: 700}}>
                          {st.name}
                        </text>
                        <TipMark x={x0} y={P + 52} text={st.name} size={11.5} bold anchor="start" />
                      </g>

                      {/* 은행 자리가 읽는 token: 위 패널은 막힘(점선), 아래 패널은 읽음(실선) */}
                      {[1, 2, 3].map((k) => {
                        const ex = cx(0) + (k - 2) * 14;
                        const ctrlY = tokY - 2 - 2 * (8 + 6 * k);
                        const d = `M ${cx(k)} ${tokY - 2} Q ${ex + (cx(k) - ex) * 0.35} ${ctrlY} ${ex} ${tokY - 3}`;
                        return (
                          <g key={`arc-${k}`} {...tipProps(
                            pn.both
                              ? `${st.toks[k]}의 정보가 은행 자리로 들어옵니다. 뒤 token까지 읽어서 은행의 뜻이 정해집니다.`
                              : `${st.toks[k]}는 은행의 뒤에 있어서 앞만 읽는 모델은 읽을 수 없습니다.`
                          )}>
                            <path
                              d={d}
                              fill="none"
                              stroke={pn.both ? 'var(--va)' : MUTED}
                              strokeWidth={pn.both ? 2 : 1.4}
                              strokeDasharray={pn.both ? undefined : '4 3'}
                              markerEnd={pn.both ? 'url(#bmArrow)' : undefined}
                              opacity={pn.both ? 1 : 0.6}
                            />
                            <path d={d} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
                          </g>
                        );
                      })}

                      {st.toks.map((t, k) => (
                        <Tok
                          key={`${t}-${k}`}
                          x={tx(k)}
                          y={tokY}
                          text={t}
                          hi={k === 0}
                          tip={tipProps(
                            k === 0
                              ? '두 문장 모두 첫 token이 똑같은 "은행"입니다. 이 자리의 벡터를 어떻게 만드는지가 두 모델의 차이입니다.'
                              : 'token은 모델이 글을 쪼개 읽는 단위입니다. 이 예는 조사까지 따로 나눈 설명용 모양입니다.'
                          )}
                        />
                      ))}

                      <line x1={cx(0)} y1={tokY + TOK_H + 1} x2={cx(0)} y2={P + 130} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#bmArrowGray)" />
                      <g {...tipProps(
                        pn.both
                          ? `은행 자리의 벡터입니다. 뒤의 token까지 읽은 결과라 이 문장에서는 ${st.sense} 쪽 값(${pn.vecs[si]})이 됩니다. 값은 설명용입니다.`
                          : '은행 자리의 벡터입니다. 벡터는 token의 뜻을 숫자 묶음으로 나타낸 것입니다. 앞에 읽을 것이 없어 두 문장에서 같은 값(0.4, 0.3)이 됩니다. 값은 설명용입니다.'
                      )}>
                        <rect x={x0} y={P + 132} width={118} height={34} rx={7} fill={tint(pn.conclColor, 10)} stroke={pn.conclColor} strokeWidth={1.8} pointerEvents="all" />
                        <text x={x0 + 59} y={P + 147} textAnchor="middle" className={s.ts}>
                          은행의 벡터
                        </text>
                        <TipMark x={x0 + 59} y={P + 147} text="은행의 벡터" size={11.5} />
                        <text x={x0 + 59} y={P + 161} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
                          {pn.vecs[si]}
                        </text>
                      </g>
                      <g {...tipProps(
                        pn.both
                          ? `이 벡터가 가리키는 뜻입니다. 문장 ${si === 0 ? '①' : '②'}에서는 ${st.sense}입니다.`
                          : '두 문장의 벡터가 같으므로 뒤에 오는 말이 달라도 은행의 뜻을 가르지 못합니다.'
                      )}>
                        <text x={x0 + 126} y={P + 153} className={s.ts} style={{fontWeight: 700, fill: pn.conclColor}}>
                          {pn.both ? `→ ${st.sense}` : '→ 같은 값'}
                        </text>
                        <TipMark x={x0 + 126} y={P + 153} text={pn.both ? `→ ${st.sense}` : '→ 같은 값'} size={11.5} bold anchor="start" />
                      </g>
                    </g>
                  );
                })}

                <g {...tipProps(
                  pn.both
                    ? '양쪽을 읽으면 같은 token이어도 문맥에 따라 벡터가 달라집니다. 읽는 일에는 이런 벡터가 필요합니다.'
                    : '워드투벡터처럼 단어마다 벡터를 하나만 두는 방식도 같은 문제가 있습니다.'
                )}>
                  <text x={CX} y={P + 190} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: pn.conclColor}}>
                    {pn.concl}
                  </text>
                  <TipMark x={CX} y={P + 190} text={pn.concl} bold />
                </g>
                {pi === 0 ? <line x1={16} y1={201} x2={W - 16} y2={201} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" /> : null}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
