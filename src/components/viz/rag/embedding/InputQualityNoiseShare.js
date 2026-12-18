import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 게시판 글을 그대로 500 token씩 자른 청크(위)와 잡음을 걷고 제목 경로를 붙인 청크(아래)의 구성을 막대로 비교하는 정적 그림.
// 숫자는 설명용: 위 머리말 40, HTML 태그 110, base64 이미지 170, 본문 150, 꼬리말 30 / 아래 제목 경로 20, 본문 480.
// 색: 본문 파랑(--va), 제목 경로 보라(--vc), 잡음은 회색 계열과 주황(base64).
// 좌표: viewBox 460 x 250. 막대는 x 30~430(500 token = 400px).

const W = 460;
const H = 250;
const X0 = 30;
const BAR_W = 400;
const BAR_H = 34;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const px = (tok) => (tok / 500) * BAR_W;

const RAW = [
  {name: '머리말', tok: 40, fill: tint(MUTED, 35), tip: '머리말 40 token: "[사내 공지] 본 문서는 대외비이며…" 같은 안내문입니다. 모든 공지에 똑같이 붙어서 청크 수만 개가 이 문장을 공유합니다.'},
  {name: 'HTML 태그', tok: 110, fill: tint(MUTED, 22), tip: 'HTML 태그와 속성 110 token: <div class="...">, <span style="...">처럼 편집기가 넣은 표시입니다. 화면에는 안 보이지만 모델은 글자로 읽습니다.'},
  {name: 'base64 이미지', tok: 170, fill: tint('var(--vb)', 35), tip: 'base64 이미지 170 token: 본문에 붙여 넣은 캡처 이미지가 data:image/png;base64,... 문자열로 들어 있습니다. 뜻이 없는 글자들이 token을 가장 많이 차지합니다.'},
  {name: '본문', tok: 150, fill: tint('var(--va)', 45), tip: '본문 150 token: 글쓴이가 실제로 쓴 내용입니다. 청크 500 token의 30%뿐이라 벡터에서 본문의 뜻이 묽어집니다.'},
  {name: '꼬리말', tok: 30, fill: tint(MUTED, 35), tip: '꼬리말 30 token: "문의: 인사팀 내선 1234" 같은 연락처입니다. 머리말처럼 모든 글에 반복됩니다.'},
];

const CLEAN = [
  {name: '제목 경로', tok: 20, fill: tint('var(--vc)', 40), tip: '제목 경로 20 token: "문서: 휴가 사용 안내 > 신청 방법"처럼 문서 제목과 절 제목을 붙인 줄입니다. 청크가 어디서 왔는지 알려 줍니다.'},
  {name: '본문', tok: 480, fill: tint('var(--va)', 45), tip: '본문 480 token: 잡음을 걷어 내자 같은 500 token에 본문이 위의 세 배 넘게 들어갑니다. 같은 글이 더 적은 청크로 나뉩니다.'},
];

function Row({y, label, sub, parts, tipProps, share}) {
  let x = X0;
  return (
    <g>
      <text x={X0} y={y - 10} className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <text x={X0 + BAR_W} y={y - 10} textAnchor="end" className={s.ts}>
        {sub}
      </text>
      {parts.map((p) => {
        const w = px(p.tok);
        const x0 = x;
        x += w;
        const cxm = x0 + w / 2;
        const wide = w >= 52;
        return (
          <g key={p.name} {...tipProps(p.tip)}>
            <rect x={x0} y={y} width={w} height={BAR_H} fill={p.fill} stroke={SURF} strokeWidth={1.5} />
            {wide ? (
              <>
                <text x={cxm} y={y + 15} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                  {p.name}
                </text>
                <TipMark x={cxm} y={y + 15} text={p.name} size={11.5} bold />
                <text x={cxm} y={y + 28} textAnchor="middle" className={s.ts}>
                  {p.tok}
                </text>
              </>
            ) : (
              <>
                <text x={cxm} y={y + 22} textAnchor="middle" className={s.ts}>
                  {p.tok}
                </text>
                <text x={cxm} y={y + BAR_H + 14} textAnchor="middle" className={s.ts}>
                  {p.name}
                </text>
              </>
            )}
          </g>
        );
      })}
      <text x={X0 + BAR_W} y={y + BAR_H + 30} textAnchor="end" className={s.t} style={{fill: 'var(--va)', fontWeight: 700}}>
        {share}
      </text>
    </g>
  );
}

export default function InputQualityNoiseShare() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="같은 500 token 청크에 본문이 얼마나 들어가는가"
      caption="위는 게시판 글 HTML을 그대로 500 token씩 자른 첫 청크, 아래는 잡음을 걷고 제목 경로를 붙인 청크입니다. 칸의 숫자가 token 수이고 모두 설명용 값입니다. 파랑이 글쓴이가 쓴 본문입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 막대는 그대로 자른 청크 500 token으로 머리말 40, HTML 태그 110, base64 이미지 170, 본문 150, 꼬리말 30이다. 본문은 30퍼센트다. 아래 막대는 다듬은 청크로 제목 경로 20, 본문 480이고 본문은 96퍼센트다."
        >
          <Row y={34} label="그대로 자른 청크" sub="500 token" parts={RAW} tipProps={tipProps} share="본문 150 / 500 = 30%" />
          <Row y={160} label="잡음을 걷고 제목을 붙인 청크" sub="500 token" parts={CLEAN} tipProps={tipProps} share="본문 480 / 500 = 96%" />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
