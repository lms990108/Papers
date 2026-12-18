import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// OpenAI GPT-4o 발표 글의 언어별 token 수 비교 중 한국어와 영어 예문을 가로 막대로 옮긴 정적 그림.
// 값(발표 글 그대로): 한국어 cl100k_base 45, o200k_base 27 / 영어 cl100k_base 27, o200k_base 24.
// 글자 수와 UTF-8 바이트 수는 예문을 직접 세었다: 한국어 55글자 125바이트, 영어 82글자 82바이트.
// 색: cl100k_base 주황(--vb), o200k_base 파랑(--va).
// 좌표: viewBox 460 x 250. 막대는 x 150부터, 50 token = 260px.

const W = 460;
const H = 250;
const BX = 150;
const SCALE = 260 / 50;
const BAR_H = 22;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-400)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const GROUPS = [
  {
    lang: '한국어 예문',
    sub: '55글자 · 125바이트',
    y: 40,
    tip: '한국어 예문 "안녕하세요, 제 이름은 GPT-4o입니다. …"는 55글자입니다. 한글 음절이 UTF-8로 3바이트씩이라 125바이트입니다.',
    bars: [
      {enc: 'cl100k_base', n: 45, color: 'var(--vb)', tip: 'cl100k_base로 45 token입니다. OpenAI text-embedding-3-small이 쓰는 tokenizer입니다. 같은 뜻의 영어 예문(27 token)의 약 1.7배입니다.'},
      {enc: 'o200k_base', n: 27, color: 'var(--va)', tip: 'o200k_base(GPT-4o)로 27 token입니다. 어휘를 늘리며 한국어 조각이 더 들어가 45에서 27로 줄었습니다.'},
    ],
  },
  {
    lang: '영어 예문',
    sub: '82글자 · 82바이트',
    y: 140,
    tip: '영어 예문 "Hello, my name is GPT-4o. …"는 82글자이고 알파벳이 1바이트씩이라 82바이트입니다.',
    bars: [
      {enc: 'cl100k_base', n: 27, color: 'var(--vb)', tip: 'cl100k_base로 27 token입니다. 영어는 원래 이 tokenizer가 잘 다루던 언어라 줄어들 여지가 적습니다.'},
      {enc: 'o200k_base', n: 24, color: 'var(--va)', tip: 'o200k_base로 24 token입니다. 27에서 24로 조금 줄었습니다.'},
    ],
  },
];

export default function KoreanEmbeddingTokenCount() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="같은 뜻의 한국어·영어 예문을 두 tokenizer로 센 token 수"
      caption="OpenAI가 GPT-4o를 발표하며 공개한 언어별 비교에서 한국어와 영어 예문만 옮겼습니다. 주황이 이전 tokenizer cl100k_base(text-embedding-3-small이 씀), 파랑이 새 tokenizer o200k_base입니다. 글자 수와 바이트 수는 예문을 직접 센 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="한국어 예문은 cl100k_base로 45 token, o200k_base로 27 token이다. 영어 예문은 cl100k_base로 27 token, o200k_base로 24 token이다."
        >
          {[0, 10, 20, 30, 40, 50].map((v) => (
            <g key={v}>
              <line x1={BX + v * SCALE} y1={30} x2={BX + v * SCALE} y2={H - 26} stroke={LINE} strokeOpacity={0.5} strokeDasharray="2 3" />
              <text x={BX + v * SCALE} y={H - 10} textAnchor="middle" className={s.ts}>
                {v}
              </text>
            </g>
          ))}
          <text x={BX + 25 * SCALE} y={18} textAnchor="middle" className={s.ts}>
            token 수
          </text>
          {GROUPS.map((g) => (
            <g key={g.lang}>
              <g {...tipProps(g.tip)}>
                <rect x={8} y={g.y} width={BX - 16} height={BAR_H * 2 + 8} fill="none" pointerEvents="all" />
                <text x={10} y={g.y + 20} className={s.t} style={{fontWeight: 700}}>
                  {g.lang}
                </text>
                <TipMark x={10} y={g.y + 20} anchor="start" text={g.lang} bold />
                <text x={10} y={g.y + 38} className={s.ts}>
                  {g.sub}
                </text>
              </g>
              {g.bars.map((b, i) => {
                const y = g.y + i * (BAR_H + 8);
                const w = b.n * SCALE;
                return (
                  <g key={b.enc} {...tipProps(b.tip)}>
                    <rect x={BX} y={y} width={w} height={BAR_H} rx={3} fill={tint(b.color, 55)} stroke={b.color} strokeWidth={1.2} />
                    <text x={BX + 6} y={y + 15} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                      {b.enc}
                    </text>
                    <text x={BX + w + 6} y={y + 15} className={s.t} style={{fontWeight: 700}}>
                      {b.n}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
