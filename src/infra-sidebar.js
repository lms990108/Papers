// Infra 목차를 같은 레벨끼리 묶는다. 폴더와 주소는 그대로 두고 사이드바만 바꾼다.
// 새 폴더나 문서를 learn/infra 아래에 만들면 아래 GROUPS에도 넣어야 한다(빠지면 빌드가 멈춘다).
const INFRA = 'learn/infra/index';
const ES = 'learn/infra/elasticsearch/index';
const GROUPS = [
  {ids: ['docker/index']},
  {label: '쿠버네티스', slug: '/learn/infra/k8s', description: '처음 배우는 기초부터 워크로드, 클러스터 운영, 생태계 도구, 자격증 순서로 이어집니다.', ids: ['kubernetes/index', 'workloads/index', 'cluster/index', 'ecosystem/index', 'certification/index']},
  {label: '데이터 인프라', slug: '/learn/infra/data', description: '데이터를 검색하고, 흘려보내고, 파일로 보관하는 도구입니다.', ids: ['elasticsearch/index', 'vector-db/index', 'kafka/index', 'parquet']},
  {ids: ['practice/index']},
];

// Elasticsearch 묶음은 문서가 많아 한 번 더 나눈다. 문서를 더하면 여기에도 넣는다(빠지면 빌드가 멈춘다).
const ES_GROUPS = [
  {label: '기초 개념', ids: ['documents', 'inverted-index', 'bm25', 'segments', 'segment-search', 'refresh-merge']},
  {label: '검색 만들기', ids: ['mapping-analyzer', 'query-dsl', 'relevance-tuning']},
  {label: '클러스터와 운영', ids: ['architecture', 'indexing-ops', 'shard-cluster-ops', 'lifecycle-snapshot']},
  {label: '배포와 장애', ids: ['eck', 'es-troubleshooting']},
];

const idOf = (item) => (item.type === 'category' ? item.link?.id : item.id);

function regroup(items, groups, prefix) {
  const byId = new Map(items.map((item) => [idOf(item), item]));
  const take = (id) => {
    const key = `${prefix}/${id}`;
    const item = byId.get(key);
    if (!item) throw new Error(`Infra 목차: ${key} 문서를 찾지 못했습니다. src/infra-sidebar.js를 확인하세요.`);
    byId.delete(key);
    return item;
  };
  const grouped = groups.flatMap(({label, slug, description, ids}) => {
    const children = ids.map(take);
    if (!label) return children;
    if (!slug) return [{type: 'category', label, collapsible: true, collapsed: false, items: children}];
    const link = {type: 'generated-index', title: label, slug, description};
    return [{type: 'category', label, collapsible: true, collapsed: true, link, items: children}];
  });
  if (byId.size) throw new Error(`Infra 목차에 빠진 문서: ${[...byId.keys()].join(', ')}. src/infra-sidebar.js에 넣으세요.`);
  return grouped;
}

const walk = (items) =>
  items.map((item) => {
    if (item.type !== 'category') return item;
    if (idOf(item) === INFRA) return {...item, items: regroup(walk(item.items), GROUPS, 'learn/infra')};
    if (idOf(item) === ES) return {...item, items: regroup(item.items, ES_GROUPS, 'learn/infra/elasticsearch')};
    return {...item, items: walk(item.items)};
  });

export default async function sidebarItemsGenerator({defaultSidebarItemsGenerator, ...args}) {
  return walk(await defaultSidebarItemsGenerator(args));
}
