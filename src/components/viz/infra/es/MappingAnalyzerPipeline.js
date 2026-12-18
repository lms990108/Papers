import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// ko_index 분석기가 "<p>연차휴가의 사용 기한</p>"을 처리하는 단계.
// html_strip → nori_tokenizer(연차 휴가 의 사용 기한, 위치 0~4) → nori_part_of_speech(조사 의 제거) → lowercase.
// 최종 token: 연차(0) 휴가(1) 사용(3) 기한(4). 위치 2는 비어 있음.
// 색: char filter 회색, tokenizer 파랑(--va), token filter 보라(--vc), 버려진 token 빨강 점선(--vbad), 최종 초록(--vok).
// 좌표: viewBox 460 x 380.

const W = 460;
const H = 380;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const STAGE_X = 10;
const STAGE_W = 132;
const OUT_X = 160;
const ROW_H = 62;
const ROW0 = 34;

const TOKENS = [
  {t: '연차', pos: 'NNG', i: 0},
  {t: '휴가', pos: 'NNG', i: 1},
  {t: '의', pos: 'JKG', i: 2, drop: true},
  {t: '사용', pos: 'NNG', i: 3},
  {t: '기한', pos: 'NNG', i: 4},
];
const TOK_W = 50;
const TOK_GAP = 8;

const STAGES = [
  {kind: '입력', name: 'body 원문', color: MUTED, tip: 'indexer가 보낸 body 값입니다. 게시판 글이라 HTML 태그가 섞여 있습니다.'},
  {kind: 'char filter', name: 'html_strip', color: MUTED, tip: 'char filter html_strip: 자르기 전에 HTML 태그를 지웁니다. 글자 단위로 고치는 단계라 아직 token이 없습니다.'},
  {kind: 'tokenizer', name: 'nori_tokenizer', color: 'var(--va)', tip: 'tokenizer nori_tokenizer: mecab-ko-dic 사전으로 형태소를 나누고 token마다 위치 번호와 품사를 붙입니다. 붙여 쓴 "연차휴가"도 연차와 휴가로 나뉩니다.'},
  {kind: 'token filter', name: 'nori_part_of_speech', color: 'var(--vc)', tip: 'token filter nori_part_of_speech: stoptags에 든 품사의 token을 버립니다. 조사 "의"(JKG)가 빠지고, 그 위치 번호 2는 빈 채로 남습니다.'},
  {kind: 'token filter', name: 'lowercase', color: 'var(--vc)', tip: 'token filter lowercase: 영문을 소문자로 바꿉니다. 한글에는 영향이 없고 HR 같은 약어를 hr로 맞춥니다. 이 결과가 역색인에 들어갑니다.'},
];

function Tok({x, y, tok, state}) {
  const color = state === 'drop' ? 'var(--vbad)' : state === 'final' ? 'var(--vok)' : 'var(--va)';
  return (
    <g opacity={state === 'drop' ? 0.85 : 1}>
      <rect x={x} y={y - 16} width={TOK_W} height={24} rx={5} fill={tint(color, state === 'drop' ? 5 : 16)} stroke={color} strokeWidth={1.2} strokeDasharray={state === 'drop' ? '4 3' : undefined} />
      <text x={x + TOK_W / 2} y={y} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontSize: 12, textDecoration: state === 'drop' ? 'line-through' : undefined}}>
        {tok.t}
      </text>
      <text x={x + TOK_W / 2} y={y + 21} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
        {state === 'tagged' || state === 'drop' ? `${tok.i} · ${tok.pos}` : tok.i}
      </text>
    </g>
  );
}

export default function MappingAnalyzerPipeline() {
  const {tipProps, tipLayer} = useSvgTip();
  const rowY = (k) => ROW0 + k * ROW_H;
  const tokX = (j) => OUT_X + j * (TOK_W + TOK_GAP);

  return (
    <Viz
      title="ko_index 분석기가 본문 하나를 자르는 과정"
      caption="위에서 아래로 한 단계씩 지납니다. 왼쪽은 단계 이름, 오른쪽은 그 단계를 지난 결과입니다. token 아래 숫자는 위치 번호이고, tokenizer 단계에서는 품사도 함께 적었습니다. 조사 '의'가 빠진 뒤에도 '사용'의 위치는 3 그대로입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="다섯 줄. 입력은 p 태그로 감싼 연차휴가의 사용 기한. html_strip 뒤에는 태그가 사라진 글자. nori_tokenizer 뒤에는 연차 0 NNG, 휴가 1 NNG, 의 2 JKG, 사용 3 NNG, 기한 4 NNG. nori_part_of_speech 뒤에는 의가 지워진다. lowercase 뒤 최종 token은 연차 0, 휴가 1, 사용 3, 기한 4."
        >
          <defs>
            <marker id="es-pipe-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={MUTED} />
            </marker>
          </defs>

          {STAGES.map((st, k) => {
            const y = rowY(k);
            return (
              <g key={st.name}>
                <g {...tipProps(st.tip)}>
                  <rect x={STAGE_X} y={y - 22} width={STAGE_W} height={42} rx={6} fill={tint(st.color, 10)} stroke={st.color} strokeWidth={1.2} />
                  <text x={STAGE_X + STAGE_W / 2} y={y - 6} textAnchor="middle" className={s.ts}>
                    {st.kind}
                  </text>
                  <text x={STAGE_X + STAGE_W / 2} y={y + 11} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                    {st.name}
                  </text>
                  <TipMark x={STAGE_X + STAGE_W / 2} y={y + 11} text={st.name} size={12.5} bold />
                </g>
                {k > 0 ? (
                  <line x1={STAGE_X + STAGE_W / 2} y1={rowY(k - 1) + 21} x2={STAGE_X + STAGE_W / 2} y2={y - 23} stroke={MUTED} strokeWidth={1.3} markerEnd="url(#es-pipe-arrow)" />
                ) : null}
                <line x1={STAGE_X + STAGE_W + 2} y1={y} x2={OUT_X - 6} y2={y} stroke={LINE} strokeWidth={1} strokeDasharray="3 3" />
              </g>
            );
          })}

          {/* 0: 입력 */}
          <text x={OUT_X} y={rowY(0) + 4} className={s.t} style={{fontFamily: 'var(--ifm-font-family-monospace)', fontSize: 12.5}}>
            {'<p>연차휴가의 사용 기한</p>'}
          </text>
          {/* 1: html_strip */}
          <text x={OUT_X} y={rowY(1) + 4} className={s.t} style={{fontSize: 13}}>
            연차휴가의 사용 기한
          </text>
          <text x={OUT_X + 150} y={rowY(1) + 4} className={s.ts}>
            태그만 지움
          </text>
          {/* 2: tokenizer */}
          {TOKENS.map((tok, j) => (
            <Tok key={`t-${tok.t}`} x={tokX(j)} y={rowY(2)} tok={tok} state="tagged" />
          ))}
          {/* 3: pos filter */}
          {TOKENS.map((tok, j) => (
            <Tok key={`p-${tok.t}`} x={tokX(j)} y={rowY(3)} tok={tok} state={tok.drop ? 'drop' : 'plain'} />
          ))}
          {/* 4: lowercase, 최종 */}
          {TOKENS.filter((t) => !t.drop).map((tok) => (
            <Tok key={`f-${tok.t}`} x={tokX(tok.i)} y={rowY(4)} tok={tok} state="final" />
          ))}
          <g {...tipProps('위치 2가 비어 있습니다. 조사를 버려도 남은 token의 위치는 그대로라서, "연차 휴가"를 찾는 구문 검색은 위치 0과 1이 붙어 있는지로 판단합니다.')}>
            <rect x={tokX(2)} y={rowY(4) - 16} width={TOK_W} height={24} rx={5} fill="none" stroke={LINE} strokeWidth={1} strokeDasharray="2 3" pointerEvents="all" />
            <text x={tokX(2) + TOK_W / 2} y={rowY(4)} textAnchor="middle" className={s.ts}>
              빈 자리
            </text>
            <TipMark x={tokX(2) + TOK_W / 2} y={rowY(4)} text="빈 자리" size={11} />
          </g>

          {/* 범례 */}
          <line x1={0} y1={344} x2={W} y2={344} stroke={LINE} strokeWidth={0.6} />
          <rect x={14} y={356} width={14} height={11} rx={2} fill={tint('var(--va)', 16)} stroke="var(--va)" />
          <text x={34} y={366} className={s.ts}>자른 token</text>
          <rect x={112} y={356} width={14} height={11} rx={2} fill="none" stroke="var(--vbad)" strokeDasharray="3 2" />
          <text x={132} y={366} className={s.ts}>버려진 token</text>
          <rect x={222} y={356} width={14} height={11} rx={2} fill={tint('var(--vok)', 16)} stroke="var(--vok)" />
          <text x={242} y={366} className={s.ts}>역색인에 들어가는 token</text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
