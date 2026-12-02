// 블록 해시 사슬의 prefix 조회를 계산하는 순수 함수. 그림(PrefixMatch.js)과 검산 스크립트가 같이 쓴다.
// block 하나 = 4 token(본문 예와 같음). hash는 앞 블록의 hash를 입력에 포함한다.

export const BLOCK = 4;
export const TAIL = 2; // 마지막의 덜 찬 블록: 2 token이라 캐시되지 않는다

// 이전 요청이 남겨 둔 블록(내용 id). 도구 3개, system 2개, 대화 4개.
export const BASE = ['T1', 'T2', 'T3', 'S1', 'S2', 'U1', 'A1', 'R1', 'U2'];

export const SCENARIOS = [
  {
    id: 'append',
    label: '다음 단계: 뒤에 이어 붙임',
    blocks: [...BASE, 'A2', 'R2'],
    why: '앞의 9블록은 그대로이고 뒤에 새 내용만 붙었습니다. 에이전트 루프의 정상 모습입니다.',
  },
  {
    id: 'question',
    label: '마지막 질문만 바꿈',
    blocks: BASE.map((b) => (b === 'U2' ? "U2'" : b)),
    why: '바뀐 곳이 맨 뒤라서 그 앞 8블록이 hit입니다.',
  },
  {
    id: 'time',
    label: '맨 앞에 시각 추가',
    blocks: ['D', ...BASE],
    why: '첫 블록이 달라지면 뒤의 내용이 그대로여도 hash가 모두 달라집니다. 점선은 같은 내용인데 hash만 달라진 블록입니다.',
  },
  {
    id: 'tools',
    label: '도구 T2와 T3의 순서를 바꿈',
    blocks: ['T1', 'T3', 'T2', ...BASE.slice(3)],
    why: '도구 정의의 내용은 같고 순서만 바뀌었는데 두 번째 블록부터 miss입니다. system과 대화가 그대로여도 앞이 달라서 모두 miss입니다.',
  },
  {
    id: 'middle',
    label: '중간 메시지 A1을 수정',
    blocks: BASE.map((b) => (b === 'A1' ? "A1'" : b)),
    why: '수정한 블록 앞의 6블록만 hit입니다. 그 뒤의 R1과 U2는 내용이 같아도 다시 계산합니다.',
  },
  {
    id: 'clear',
    label: '오래된 도구 결과 R1을 삭제',
    blocks: BASE.filter((b) => b !== 'R1'),
    why: 'R1을 지운 자리부터 miss입니다. 뒤의 U2는 같은 내용인데도 앞이 달라서 hit하지 못합니다.',
  },
];

// 32비트 FNV-1a. 설명용 hash이며 실제 엔진은 sha256 같은 hash를 쓴다.
function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export const hex4 = (n) => n.toString(16).padStart(8, '0').slice(0, 4);

// 앞 hash를 포함한 사슬: hash_i = H(hash_{i-1}, 내용_i)
export function chain(ids) {
  const out = [];
  let parent = 'root';
  ids.forEach((id) => {
    const h = hex4(fnv(`${parent}|${id}`));
    out.push(h);
    parent = h;
  });
  return out;
}

export const CACHED = chain(BASE);

// 새 요청을 앞에서부터 조회한다. 첫 miss 뒤로는 hit하지 않는다(사슬이 끊김).
export function lookup(ids) {
  const hashes = chain(ids);
  const set = new Set(CACHED);
  let alive = true;
  let first = -1;
  const rows = ids.map((id, i) => {
    const inSet = set.has(hashes[i]);
    const hit = alive && inSet;
    if (!hit && alive) {
      alive = false;
      first = i;
    }
    let kind;
    if (hit) kind = 'hit';
    else if (i === first && i < BASE.length) kind = 'changed';
    else if (BASE.includes(id)) kind = 'cascade';
    else kind = 'new';
    return {id, hash: hashes[i], kind, hit};
  });
  const hits = rows.filter((r) => r.hit).length;
  return {rows, hits, first};
}
