# 방문자 카운터

사이트 오른쪽 아래의 누적 / 오늘 방문자 수를 세는 Cloudflare Worker와 D1 데이터베이스다.
사이트 배포(GitHub Actions)와 별개라 이 폴더를 고치면 직접 올려야 한다.

```bash
npx wrangler deploy
```

날짜별 방문자 수는 이렇게 본다.

```bash
npx wrangler d1 execute papers-visitors --remote --command "SELECT day, COUNT(*) AS n FROM visits GROUP BY day ORDER BY day DESC LIMIT 30"
```

- 누적: 지금까지 온 브라우저 수. 같은 브라우저는 다시 와도 한 번만 센다.
- 오늘: 한국 시간 기준 오늘 온 브라우저 수.
- 접속 주소는 `SALT`(Worker secret)를 섞은 해시로만 저장하고 매일 지난 것을 지운다.
