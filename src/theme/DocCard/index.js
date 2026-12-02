import React from 'react';
import DocCard from '@theme-original/DocCard';

// 논문 카드에는 발행 연도를 설명 맨 앞에 붙인다. 연도는 문서 front matter의
// sidebar_custom_props.year에서 오고, 다른 카드(Study 인덱스 등)는 그대로 둔다.
export default function DocCardWrapper(props) {
  const {item} = props;
  const year = item.customProps?.year;
  if (!year) {
    return <DocCard {...props} />;
  }
  const summary = item.customProps?.summary;
  const description = summary ? `${year}년, ${summary}` : `${year}년`;
  return <DocCard {...props} item={{...item, description}} />;
}
