import React, {useEffect, useRef, useState} from 'react';
import s from './viz.module.css';

export const cx = (...a) => a.filter(Boolean).join(' ');

export const fmt = (x, n = 2) => {
  const v = Math.round(x * 10 ** n) / 10 ** n;
  return (Object.is(v, -0) ? 0 : v).toFixed(n);
};

// 가로가 넓은 SVG(viewBox 폭 560 이상)는 좁은 화면에서 글자가 너무 작아진다.
// 이런 그림에만 최소 폭을 주고 바로 바깥 상자에서 가로로 밀어 볼 수 있게 한다.
const WIDE_VIEWBOX = 470;
const WIDE_KEEP = 0.85;

export function Viz({title, caption, children}) {
  const ref = useRef(null);
  const [scrollable, setScrollable] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const apply = () => {
      el.querySelectorAll('svg[viewBox]').forEach((sv) => {
        // 수식(KaTeX)의 제곱근 기호 등은 viewBox가 매우 넓은 작은 SVG라 그림으로 치지 않는다.
        if (sv.closest('.katex')) return;
        const vb = sv.viewBox && sv.viewBox.baseVal;
        if (!vb) return;
        if (vb.width >= WIDE_VIEWBOX) {
          if (!sv.style.minWidth || sv.dataset.autoMin) {
            sv.style.minWidth = `${Math.round(vb.width * WIDE_KEEP)}px`;
            sv.dataset.autoMin = '1';
          }
          if (sv.parentElement) sv.parentElement.style.overflowX = 'auto';
        } else if (sv.dataset.autoMin) {
          // 그림이 화면 폭에 따라 viewBox를 바꾸면(좁은 배치) 자동으로 준 최소 폭을 걷는다.
          sv.style.minWidth = '';
          delete sv.dataset.autoMin;
        }
      });
      // 옆으로 밀어야 전체가 보이는 상자가 있으면 안내를 띄운다.
      let over = false;
      el.querySelectorAll('[style*="overflow-x"]').forEach((n) => {
        if (n.scrollWidth > n.clientWidth + 2) over = true;
      });
      if (el.style.overflowX && el.scrollWidth > el.clientWidth + 2) over = true;
      setScrollable(over);
    };
    apply();
    let mo = null;
    try {
      mo = new MutationObserver(apply);
      mo.observe(el, {childList: true, subtree: true});
    } catch (e) {
      mo = null;
    }
    window.addEventListener('resize', apply);
    return () => {
      if (mo) mo.disconnect();
      window.removeEventListener('resize', apply);
    };
  }, []);
  return (
    <figure className={s.frame} ref={ref}>
      {title ? <div className={s.title}>{title}</div> : null}
      {children}
      {scrollable ? <div className={s.scrollHint}>옆으로 밀어서 전체를 볼 수 있습니다</div> : null}
      {caption ? <figcaption className={s.caption}>{caption}</figcaption> : null}
    </figure>
  );
}

export function Controls({children}) {
  return <div className={s.controls}>{children}</div>;
}

export function Slider({label, min, max, step = 1, value, onChange, format}) {
  return (
    <label className={s.ctl}>
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <b>{format ? format(value) : value}</b>
    </label>
  );
}

export function Btn({on, onClick, children}) {
  return (
    <button type="button" className={cx(s.btn, on && s.btnOn)} onClick={onClick}>
      {children}
    </button>
  );
}

export function Stats({children}) {
  return <div className={s.stats}>{children}</div>;
}

export function Stat({label, value, tone}) {
  return (
    <div className={s.stat}>
      <span>{label}</span>
      <b className={tone ? s[tone] : undefined}>{value}</b>
    </div>
  );
}

export function Note({children}) {
  return <p className={s.note}>{children}</p>;
}

export function Bar({label, value, max, color, text}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={s.barRow}>
      <span>{label}</span>
      <div className={s.barTrack}>
        <div className={s.barFill} style={{width: `${pct}%`, background: color}} />
      </div>
      <b>{text ?? fmt(value)}</b>
    </div>
  );
}

export function useDrag(svgRef, vw, vh, onMove) {
  const [drag, setDrag] = useState(null);
  const toSvg = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * vw, ((e.clientY - r.top) / r.height) * vh];
  };
  const start = (id) => (e) => {
    e.preventDefault();
    if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
    setDrag(id);
  };
  const move = (e) => {
    if (drag == null) return;
    onMove(drag, toSvg(e));
  };
  const end = () => setDrag(null);
  return {
    dragging: drag,
    start,
    svgProps: {onPointerMove: move, onPointerUp: end, onPointerCancel: end, 'data-drag': 'true'},
  };
}

export {s as styles};
