import React, {useCallback, useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import s from './Term.module.css';
import glossary from './glossary';

// 본문 안 용어에 마우스를 올리거나 포커스하면 짧은 설명 상자를 띄운다.
// 사용법: <Term>ReLU</Term> (용어집 src/components/glossary에서 글자 그대로 찾음),
// <Term k="ReLU">렐루</Term> (표시 글자와 키가 다를 때), <Term tip="설명 문장">ReLU</Term> (직접 지정).
// 상자는 트리거 span 안의 span(position: absolute)이라 p 안에 써도 유효한 HTML이다.
// 모양은 viz/viz.module.css의 .tip(그림 안 hover 설명)과 같다.

const GAP = 8; // 글자와 상자 사이 간격
const MARGIN = 8; // 화면 가장자리 여백

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export default function Term({tip: tipProp, k, children}) {
  const key = k ?? (typeof children === 'string' ? children : undefined);
  const tip = tipProp ?? glossary[key];
  const id = useId();
  const triggerRef = useRef(null);
  const tipRef = useRef(null);
  const [open, setOpen] = useState(false);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const box = tipRef.current;
    if (!trigger || !box) return;
    const r = trigger.getBoundingClientRect();
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const vw = document.documentElement.clientWidth;
    // 화면 기준으로 글자 가운데에 맞추고 가장자리에서 잘리지 않게 보정한 뒤, 트리거 기준 좌표로 바꾼다.
    const viewLeft = Math.max(MARGIN, Math.min(r.left + r.width / 2 - w / 2, vw - w - MARGIN));
    const above = r.top - h - GAP >= 0;
    box.style.left = `${viewLeft - r.left}px`;
    box.style.top = above ? `${-h - GAP}px` : `${r.height + GAP}px`;
  }, []);

  useIsoLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  const show = useCallback(() => setOpen(true), []);
  const hide = useCallback(() => setOpen(false), []);

  if (!tip) return <>{children}</>;

  return (
    <span
      ref={triggerRef}
      className={s.term}
      tabIndex={0}
      aria-describedby={id}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(e) => {
        if (e.key === 'Escape') hide();
      }}
    >
      {children}
      <span
        ref={tipRef}
        id={id}
        role="tooltip"
        className={open ? `${s.tip} ${s.tipOn}` : s.tip}
      >
        {tip}
      </span>
    </span>
  );
}
