import React, {useEffect, useRef, useState} from 'react';

const EMAIL = 'lms990108@gmail.com';

const LINKS = [
  {
    label: 'GitHub',
    href: 'https://github.com/lms990108',
    icon: <path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />,
  },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/lms990108/',
    icon: <path fill="currentColor" fillRule="evenodd" d="M2 .5h12A1.5 1.5 0 0 1 15.5 2v12a1.5 1.5 0 0 1-1.5 1.5H2A1.5 1.5 0 0 1 .5 14V2A1.5 1.5 0 0 1 2 .5zM2.9 6.2v6.7h2.2V6.2zM4 2.9a1.27 1.27 0 1 0 0 2.54A1.27 1.27 0 0 0 4 2.9zM6.5 6.2v6.7h2.2V9.4c0-1 .4-1.6 1.3-1.6s1.2.7 1.2 1.7v3.4h2.2V9c0-1.9-1-2.95-2.6-2.95-1.1 0-1.75.55-2.1 1.15V6.2z" />,
  },
];

function Icon({children}) {
  return <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">{children}</svg>;
}

// 메일 앱을 바로 열지 않고 주소를 먼저 보여 준다
function Mail() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setCopied(false);
    const onDown = (e) => {
      if (!box.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
    } catch {} // 복사가 막힌 브라우저에서는 주소를 직접 골라 복사한다
  }

  return (
    <div className="contact-mail" ref={box}>
      <button
        ref={button}
        type="button"
        className="contact"
        aria-label="메일 주소 보기"
        title="메일"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon>
          <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <rect x="1" y="2.75" width="14" height="10.5" rx="1.75" />
            <path d="M1.5 4.25 8 9l6.5-4.75" />
          </g>
        </Icon>
      </button>
      {open ? (
        <div className="contact-mail__pop" role="dialog" aria-label="메일 주소">
          <span className="contact-mail__address">{EMAIL}</span>
          <button type="button" className="contact-mail__copy" onClick={copy} aria-live="polite">
            {copied ? '복사됨' : '복사'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function Contacts() {
  return (
    <div className="contacts">
      {LINKS.map(({label, href, icon}) => (
        <a key={label} className="contact" href={href} target="_blank" rel="noopener noreferrer me" aria-label={label} title={label}>
          <Icon>{icon}</Icon>
        </a>
      ))}
      <Mail />
    </div>
  );
}
