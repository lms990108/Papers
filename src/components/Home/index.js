import React, {useState} from 'react';
import Link from '@docusaurus/Link';
import {useDocsVersion} from '@docusaurus/plugin-content-docs/client';
import styles from './styles.module.css';

const RECENT_PAPERS = 5;

// 사이드바 라벨 "지도 학습 (supervised learning)"에서 괄호 속 영어를 떼어 짧게 보여 준다.
function short(label) {
  return label.replace(/\s*\([^)]*\)\s*$/, '') || label;
}

function findCategory(items, suffix) {
  for (const item of items) {
    if (item.type !== 'category') continue;
    if (item.href?.endsWith(suffix)) return item;
    const found = findCategory(item.items, suffix);
    if (found) return found;
  }
  return null;
}

function useSections() {
  const sidebar = useDocsVersion().docsSidebars.papers ?? [];
  const areasOf = (suffix) => findCategory(sidebar, suffix)?.items.filter((i) => i.type === 'category') ?? [];
  const areas = [...areasOf('/learn/ai/'), ...areasOf('/learn/infra/')];
  const papers = findCategory(sidebar, '/paper')?.items.filter((i) => i.type === 'link') ?? [];
  return {areas, papers: [...papers].reverse()};
}

// 좁은 화면에서는 영역을 한 줄로 접고, 개수 버튼을 눌러 글 목록을 편다.
// 넓은 화면에서는 CSS가 상태와 상관없이 목록을 항상 보이고 버튼을 숨긴다.
function Area({area}) {
  const [open, setOpen] = useState(false);
  const listId = `topics-${area.href.replace(/[^a-z0-9]+/gi, '-')}`;
  return (
    <div className={styles.area} data-open={open}>
      <div className={styles.areaHead}>
        <Link to={area.href} className={styles.areaTitle}>{area.label}</Link>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${area.label} 글 목록`}
          onClick={() => setOpen((value) => !value)}
        >
          <span>{area.items.length}개</span>
          <svg className={styles.chevron} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <ul className={styles.topics} id={listId}>
        {area.items.map((item) => (
          <li key={item.href}>
            <Link to={item.href} className={styles.topic}>{item.customProps?.short ?? short(item.label)}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Home() {
  const {areas, papers} = useSections();

  return (
    <div className={styles.home}>
      <header className={styles.hero}>
        <h1 className={styles.heroTitle}>
          <span className={styles.heroMark}>Dustin's Papers</span>
        </h1>
        <nav className={styles.entries} aria-label="섹션">
          <Link to="/learn" className={styles.entry}>Study</Link>
          <Link to="/paper" className={styles.entry}>Papers</Link>
          <Link to="/work" className={styles.entry}>Career</Link>
        </nav>
      </header>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>Study</h2>
          <Link to="/learn" className={styles.more}>전체 보기</Link>
        </div>
        <div className={styles.areas}>
          {areas.map((area) => (
            <Area key={area.href} area={area} />
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>Papers</h2>
          <Link to="/paper" className={styles.more}>전체 {papers.length}편</Link>
        </div>
        <ul className={styles.papers}>
          {papers.slice(0, RECENT_PAPERS).map((p) => (
            <li key={p.href}>
              <div>
                <Link to={p.href} className={styles.paper}>{p.label}</Link>
                {p.customProps?.summary ? <span className={styles.paperNote}>{p.customProps.summary}</span> : null}
              </div>
              {p.customProps?.year ? <span className={styles.paperYear}>{p.customProps.year}</span> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
