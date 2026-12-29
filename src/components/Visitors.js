import React, {useEffect, useState} from 'react';

// 방문자 수는 workers/visitors의 서버가 센다. 브라우저마다 만든 임의의 값으로 같은 방문자를 구분한다.
const API = 'https://papers-visitors.dev-study-papers.workers.dev';
const ID_KEY = 'visitor-id';

// 셀 수 없는 상황이면 null을 돌려주고 읽기만 한다
function visitorId() {
  if (/^(localhost|127\.|\[::1\])/.test(window.location.hostname) || navigator.webdriver) return null;
  try {
    const saved = localStorage.getItem(ID_KEY);
    if (saved) return saved;
    localStorage.setItem(ID_KEY, crypto.randomUUID());
    return localStorage.getItem(ID_KEY);
  } catch {
    return null; // 저장할 수 없으면 올 때마다 새 방문자가 되므로 세지 않는다
  }
}

// 거쳐 온 사이트의 도메인만 보낸다. 주소 전체에는 검색어 같은 내용이 섞일 수 있다.
function referrerHost() {
  try {
    const {hostname} = new URL(document.referrer);
    return hostname === window.location.hostname ? '' : hostname;
  } catch {
    return ''; // 직접 들어왔거나 알려 주지 않는 경우
  }
}

async function load() {
  const id = visitorId();
  const res = await fetch(API, id ? {method: 'POST', body: `${id} ${referrerHost()}`} : undefined);
  if (!res.ok) throw new Error(`방문자 수 조회 실패: ${res.status}`);
  return res.json();
}

export default function Visitors() {
  const [count, setCount] = useState(null);

  useEffect(() => {
    load().then(setCount).catch(() => {}); // 서버가 응답하지 않으면 표시하지 않는다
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
        <dd><span>{count.today.toLocaleString('ko-KR')}</span></dd>
      </div>
    </dl>
  );
}
