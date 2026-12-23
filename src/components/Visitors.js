import React, {useEffect, useState} from 'react';

// 방문자 수는 공개 카운터 Abacus(https://abacus.jasoncameron.dev)에 저장한다.
// 브라우저마다 하루에 한 번만 세고, 로컬 서버에서는 읽기만 한다.
const API = 'https://abacus.jasoncameron.dev';
const SPACE = 'dev-study-papers';
const SEEN_KEY = 'visitors-seen';

// 한국 시간 기준 날짜. 예: 2026-12-23
const today = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

async function ask(action, key) {
  const res = await fetch(`${API}/${action}/${SPACE}/${key}`);
  if (res.status === 404) return 0; // 아직 아무도 세지 않은 날
  if (!res.ok) throw new Error(`방문자 수 조회 실패: ${res.status}`);
  return (await res.json()).value;
}

function isNewToday(day) {
  if (/^(localhost|127\.|\[::1\])/.test(window.location.hostname)) return false;
  try {
    if (localStorage.getItem(SEEN_KEY) === day) return false;
    localStorage.setItem(SEEN_KEY, day);
    return true;
  } catch {
    return false; // 저장할 수 없으면 페이지마다 세게 되므로 세지 않는다
  }
}

export default function Visitors() {
  const [count, setCount] = useState(null);

  useEffect(() => {
    const day = today();
    const action = isNewToday(day) ? 'hit' : 'get';
    Promise.all([ask(action, `day-${day}`), ask(action, 'total')])
      .then(([now, total]) => setCount({now, total}))
      .catch(() => {}); // 카운터가 응답하지 않으면 표시하지 않는다
  }, []);

  if (!count) return null;
  return (
    <dl className="visitors" aria-label="방문자 수">
      <div>
        <dt>누적</dt>
        <dd>{count.total.toLocaleString('ko-KR')}</dd>
      </div>
      <div className="visitors__today">
        <dt>오늘</dt>
        <dd><span>{count.now.toLocaleString('ko-KR')}</span></dd>
      </div>
    </dl>
  );
}
