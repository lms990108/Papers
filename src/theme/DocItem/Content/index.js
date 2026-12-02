import React from 'react';
import clsx from 'clsx';
import {ThemeClassNames} from '@docusaurus/theme-common';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {usePluginData} from '@docusaurus/useGlobalData';
import Heading from '@theme/Heading';
import MDXContent from '@theme/MDXContent';

/**
 * 기본 DocItem/Content를 꺼내 와서 제목 바로 아래에 읽는 시간을 더했다.
 * 제목은 front matter로만 정하므로 Docusaurus가 만든 H1(synthetic title) 밑에 둔다.
 * 홈과 Career(/work) 문서에는 읽는 시간을 보이지 않는다.
 */
function useSyntheticTitle() {
  const {metadata, frontMatter, contentTitle} = useDoc();
  const shouldRender =
    !frontMatter.hide_title && typeof contentTitle === 'undefined';
  if (!shouldRender) {
    return null;
  }
  return metadata.title;
}

function useReadingMinutes() {
  const {metadata} = useDoc();
  const {siteConfig} = useDocusaurusContext();
  const {minutes} = usePluginData('papers-search');
  const path = '/' + metadata.permalink.slice(siteConfig.baseUrl.length).replace(/\/$/, '');
  if (path === '/' || path === '/work' || path.startsWith('/work/')) {
    return null;
  }
  return minutes[metadata.permalink] ?? null;
}

export default function DocItemContent({children}) {
  const syntheticTitle = useSyntheticTitle();
  const minutes = useReadingMinutes();
  return (
    <div className={clsx(ThemeClassNames.docs.docMarkdown, 'markdown')}>
      {syntheticTitle && (
        <header>
          <Heading as="h1">{syntheticTitle}</Heading>
          {minutes ? <p className="read-time">약 {minutes}분</p> : null}
        </header>
      )}
      <MDXContent>{children}</MDXContent>
    </div>
  );
}
