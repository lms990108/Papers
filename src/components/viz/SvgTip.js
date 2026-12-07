import React, {useCallback, useLayoutEffect, useEffect, useRef, useState} from 'react';
import s from './viz.module.css';

// SVG 그림에 즉시 뜨는 hover 툴팁을 붙이는 도구 (마우스 전용).
//
// 쓰는 법
//   const {tipProps, tipLayer} = useSvgTip();
//   <div className={s.tipWrap}>          // position: relative 인 바깥 상자
//     <svg ...>
//       <g {...tipProps('설명 문장')}>    // 상자라면 rect와 text를 한 g에 묶어서 g에 붙인다
//         <rect .../>
//         <text x={cx} y={y}>라벨</text>
//         <TipMark x={cx} y={y} text="라벨" />   // 라벨 밑에 점선: 설명이 있다는 표시
//       </g>
//     </svg>
//     {tipLayer}                          // svg 바로 뒤에 둔다
//   </div>
// 얇은 선에 붙일 때는 같은 위치에 굵은 투명 선(stroke="transparent", pointerEvents="stroke")을 겹쳐 그리고 거기에 tipProps를 붙인다.
// 선이 아니라 fill="none" 인 상자에는 rect에 pointerEvents="all"을 줘야 안쪽에서도 반응한다.
// 바깥 상자에 overflow가 걸려 있으면(Viz가 가로로 넓은 그림에 overflow-x: auto를 건다) 툴팁이 잘린다.

const GAP_ABOVE = 14; // 포인터 위로 띄우는 거리
const GAP_BELOW = 20; // 위에 자리가 없을 때 포인터 아래로 내리는 거리

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function useSvgTip() {
  const tipRef = useRef(null);
  const pos = useRef(null); // 포인터 위치(바깥 상자 기준)
  const [text, setText] = useState(null);

  const place = useCallback(() => {
    const el = tipRef.current;
    const p = pos.current;
    if (!el || !p) return;
    const wrap = el.offsetParent;
    if (!wrap) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.max(0, Math.min(p.x - w / 2, wrap.clientWidth - w));
    let top = p.y - h - GAP_ABOVE;
    if (top < 0) top = p.y + GAP_BELOW;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, []);

  const track = useCallback((e) => {
    const el = tipRef.current;
    const wrap = el && el.offsetParent;
    if (!wrap) return false;
    const r = wrap.getBoundingClientRect();
    pos.current = {x: e.clientX - r.left, y: e.clientY - r.top};
    return true;
  }, []);

  useIsoLayoutEffect(() => {
    if (text != null) place();
  }, [text, place]);

  const tipProps = useCallback(
    (t) => ({
      onMouseEnter: (e) => {
        if (track(e)) setText(t);
      },
      onMouseMove: (e) => {
        e.stopPropagation(); // 겹친 요소에서는 가장 안쪽 설명만 보인다
        if (!track(e)) return;
        setText(t);
        place();
      },
      onMouseLeave: () => setText(null),
      style: {cursor: 'help'},
    }),
    [track, place]
  );

  const tipLayer = (
    <div
      ref={tipRef}
      role="tooltip"
      aria-hidden="true"
      className={text == null ? s.tip : `${s.tip} ${s.tipOn}`}
    >
      {text}
    </div>
  );

  return {tipProps, tipLayer};
}

// 글자 폭 어림값(px). 한글은 한 글자가 글자 크기만큼, 라틴 글자와 숫자는 0.5~0.6배 정도로 센다.
export function textWidth(str, size = 13, bold = false) {
  let w = 0;
  for (const ch of String(str)) {
    const c = ch.codePointAt(0);
    if (c >= 0x1100) w += size * 0.98;
    else if (ch === ' ') w += size * 0.3;
    else if ('iIl.,:;|!\''.includes(ch)) w += size * 0.3;
    else if ('()[]'.includes(ch)) w += size * 0.36;
    else if (c >= 48 && c <= 57) w += size * 0.58;
    else w += size * 0.56;
  }
  return w * (bold ? 1.06 : 1);
}

// 설명이 달린 라벨 밑에 긋는 짧은 점선.
// x, y는 라벨 글자와 같은 값(x는 textAnchor 기준점, y는 글자 baseline)을 주면 된다.
// 폭은 w로 직접 주거나 text, size, bold로 어림한다. anchor는 라벨의 textAnchor와 맞춘다('start' | 'middle' | 'end').
export function TipMark({x, y, w, text, size = 13, bold = false, anchor = 'middle', dy = 3.5}) {
  const width = w != null ? w : textWidth(text, size, bold);
  const x1 = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  return (
    <line
      x1={x1}
      y1={y + dy}
      x2={x1 + width}
      y2={y + dy}
      stroke="var(--ifm-color-emphasis-500)"
      strokeWidth={1}
      strokeDasharray="2 2"
      pointerEvents="none"
    />
  );
}
