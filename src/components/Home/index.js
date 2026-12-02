import React from 'react';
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
  const areas = findCategory(sidebar, '/learn/ai/')?.items.filter((i) => i.type === 'category') ?? [];
  const papers = findCategory(sidebar, '/paper')?.items.filter((i) => i.type === 'link') ?? [];
  return {areas, papers: [...papers].reverse()};
}

function Mark({children}) {
  return <span className={styles.mark}>{children}</span>;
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
          <Link to="/learn" className={styles.entry}><Mark>Study</Mark></Link>
          <Link to="/paper" className={styles.entry}><Mark>Papers</Mark></Link>
          <Link to="/work" className={styles.entry}><Mark>Career</Mark></Link>
        </nav>
      </header>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>Study</h2>
          <Link to="/learn" className={styles.more}>전체 보기</Link>
        </div>
        <div className={styles.areas}>
          {areas.map((area) => (
            <div key={area.href} className={styles.area}>
              <Link to={area.href} className={styles.areaTitle}>
                <Mark>{area.label}</Mark>
              </Link>
              <ul className={styles.topics}>
                {area.items.map((item) => (
                  <li key={item.href}>
                    <Link to={item.href} className={styles.topic}>{short(item.label)}</Link>
                  </li>
                ))}
              </ul>
            </div>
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
              <Link to={p.href} className={styles.paper}><Mark>{p.label}</Mark></Link>
            </li>
          ))}
        </ul>
      </section>

      <p className={styles.foot}>
        오른쪽 아래 질문 창은 회사 안의 모델로 질문을 보내서, 공개 주소에서는 동작하지 않습니다.
      </p>
    </div>
  );
}
