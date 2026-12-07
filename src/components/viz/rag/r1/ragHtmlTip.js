import React, {useState} from 'react';
import {styles as s} from '../../Viz';

// HTML(비 SVG) 그림의 이름표에 붙이는 hover 풀이. SvgTip과 같은 상자 모양(s.tip)을 쓴다.
// 설명이 있는 글자는 점선 밑줄로 표시한다(plain이면 밑줄 없이, 버튼처럼 이미 눌러 보이는 것에 쓴다). align="right"이면 상자가 이름표의 오른쪽 끝에 맞춰 왼쪽으로 펼쳐진다.
export function Tip({text, children, align = 'left', block = false, plain = false}) {
  const [on, setOn] = useState(false);
  return (
    <span
      className={s.tipWrap}
      style={{display: block ? 'block' : 'inline-block', cursor: 'help'}}
      onMouseEnter={() => setOn(true)}
      onMouseLeave={() => setOn(false)}
    >
      <span style={plain ? undefined : {borderBottom: '1px dashed var(--ifm-color-emphasis-500)'}}>{children}</span>
      <span
        role="tooltip"
        aria-hidden="true"
        className={on ? `${s.tip} ${s.tipOn}` : s.tip}
        style={{width: 'max-content', maxWidth: 260, top: 'calc(100% + 6px)', left: align === 'right' ? 'auto' : 0, right: align === 'right' ? 0 : 'auto', fontWeight: 400, textAlign: 'left'}}
      >
        {text}
      </span>
    </span>
  );
}
