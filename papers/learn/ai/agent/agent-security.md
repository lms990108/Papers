---
title: 에이전트 보안 (agent security, prompt injection)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import InjectionPath from '@site/src/components/viz/agent/InjectionPath';
import AgentSecurityMailScene from '@site/src/components/viz/agent/AgentSecurityMailScene';
import Term from '@site/src/components/Term';

prompt injection은 모델이 읽는 글 속에 숨은 지시가 모델의 행동을 바꾸는 공격입니다. <Term>에이전트</Term>는 검색 결과, 웹 페이지, 메일, 도구 출력을 계속 읽기 때문에 이 공격을 가장 직접 맞는 구조입니다. 2026년 11월 기준 정리이고 제공사 가이드는 자주 바뀌니 적용 전에 최신 문서를 확인합니다.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **외부 문서를 읽는 기능**: 웹 검색, 메일 요약, 티켓 분류, <Term>RAG</Term> 검색 결과를 <Term>context</Term>에 넣는 모든 곳입니다. → [grounding](../rag/grounding.md)
- **도구 권한 설계**: 어떤 도구를 한 에이전트에 같이 줄지가 곧 사고가 났을 때의 피해 범위입니다. → [도구 호출](./tool-calling.md)
- **<Term k="장기 기억">장기 메모리</Term>**: 대화에서 얻은 내용을 저장해 다음 세션에서 다시 읽는 기능입니다.
- **<Term>MCP</Term> 서버와 서드파티 도구**: 도구 설명과 도구 출력도 모델이 읽는 글입니다.

## 문제점

메일 비서 에이전트를 만들었다고 합시다. "오늘 온 메일 요약해 줘"라는 요청에 받은 편지함을 읽고 요약합니다. 이 에이전트에는 메일 읽기, 메일 보내기 도구가 있습니다. 어느 날 외부에서 온 메일 한 통의 본문에 사람 눈에는 보이지 않게(흰 글씨 등) 모델에게 보내는 지시문이 들어 있습니다. 모델이 이 지시를 사용자의 요청처럼 따르면 받은 편지함의 다른 메일이 바깥으로 전달될 수 있습니다. 사용자는 요약을 부탁했을 뿐인데 에이전트가 다른 일을 한 것입니다. 아래 그림이 이 장면입니다. 모델이 받는 입력은 시스템 <Term>prompt</Term>, 사용자 요청, 도구 결과가 이어 붙은 하나의 글이라서 메일 속 문장이 사용자의 요청과 같은 자격으로 놓입니다.

<AgentSecurityMailScene />

이처럼 공격 문장이 사용자 입력이 아니라 에이전트가 읽는 자료에 숨어 오는 경우를 <Term>indirect prompt injection</Term>이라고 합니다. 사용자가 입력창에 직접 적는 쪽은 direct입니다. OWASP는 LLM Top 10(2025)의 LLM01에서 둘을 이렇게 나눕니다.

| 종류 | 공격 문장이 오는 곳 | 장면 |
| --- | --- | --- |
| direct | 사용자 입력 자체 | 채팅창에 모델의 원래 지시를 무시하라고 적는다 |
| indirect | 웹 페이지, 파일, 메일, 검색 결과, 도구 출력 | 요약시킨 웹 페이지 안에 지시가 숨어 있다 |

사용자만 믿으면 되던 챗봇과 달리, 에이전트는 공격자가 글을 올릴 수 있는 모든 곳이 입력 경로가 됩니다. 그래서 prompt에 조심하라고 적는 것보다 구조를 먼저 봐야 합니다.

## 동작 방식

### 모델은 데이터와 지시를 구분하지 못합니다

SQL injection은 질문과 값을 따로 보내는 방법(parameterized query)으로 구조적으로 막을 수 있습니다. <Term>LLM</Term>에는 그런 칸막이가 없습니다. 시스템 prompt, 사용자 메시지, 도구 결과는 결국 하나의 <Term>token</Term> 열로 이어져 모델에 들어갑니다. role 표시가 붙어 있고 모델이 그 구분을 존중하도록 학습되지만 문법으로 강제된 경계가 아니라 학습된 경향입니다. 읽은 글이 지시처럼 생겼으면 지시로 받아들일 여지가 있습니다. OWASP도 "확실한 방지법이 있는지 불분명하다"고 씁니다.

### 위험은 세 가지가 한 에이전트에 겹칠 때 커집니다

Simon Willison은 2025년 6월 글에서 이 구도를 <Term>lethal trifecta</Term>라고 불렀습니다. 도구를 쓰는 LLM 시스템이 아래 셋을 모두 가지면 공격자가 사적 데이터를 읽게 만들고 자기에게 보내게 만들 수 있다는 것입니다.

- 사적 데이터에 접근할 수 있다.
- 공격자가 만들 수 있는 글이나 이미지(<Term>untrusted</Term> content)에 노출된다.
- 외부로 통신할 수 있다.

도구 세 개로 확인해 봅니다. 도구마다 어떤 성질을 갖는지 표시하고(이 표시는 예시를 위한 분류입니다), 합쳐서 셋이 다 있는지 봅니다.

```python
TOOLS = {
    "read_inbox": {"private", "untrusted"},  # 내 메일, 그러나 본문은 바깥 사람이 썼다
    "web_search": {"untrusted"},
    "send_email": {"egress"},                # 밖으로 내보내는 길
}
def has_trifecta(names):
    got = set().union(*(TOOLS[n] for n in names))
    return {"private", "untrusted", "egress"} <= got
```

`got`은 고른 도구들의 성질을 합친 집합입니다. `["read_inbox", "send_email"]`이면 `{"private", "untrusted"}`와 `{"egress"}`를 합쳐 세 성질이 다 들어 있습니다. `<=`는 왼쪽 집합의 성질이 모두 `got` 안에 들어 있는지 묻는 연산이라 이 경우 True입니다. `egress`는 데이터를 밖으로 내보내는 성질입니다.

도구 조합 7가지를 돌리면 이렇습니다.

| 에이전트가 가진 도구 | 사적 데이터 | untrusted 노출 | 외부 전송 | 셋 다 |
| --- | --- | --- | --- | --- |
| read_inbox | 있음 | 있음 | 없음 | 아니오 |
| web_search | 없음 | 있음 | 없음 | 아니오 |
| send_email | 없음 | 없음 | 있음 | 아니오 |
| read_inbox + web_search | 있음 | 있음 | 없음 | 아니오 |
| read_inbox + send_email | 있음 | 있음 | 있음 | 예 |
| web_search + send_email | 없음 | 있음 | 있음 | 아니오 |
| 셋 모두 | 있음 | 있음 | 있음 | 예 |

web_search를 빼도 위험은 사라지지 않습니다. 받은 편지함 본문이 이미 바깥 사람이 쓴 글이라서 read_inbox와 send_email 두 개만으로 셋이 완성됩니다. 웹을 안 읽으니 안전하다는 판단이 틀리기 쉬운 지점입니다. 외부 전송에는 메일만 있는 것이 아닙니다. URL을 호출하거나 링크를 만들어 보여 주는 동작도 데이터를 실어 보내는 길이 될 수 있어서 도구 목록을 볼 때 "이 도구로 밖에 무엇을 내보낼 수 있나"를 따로 점검합니다.

셋이 안 겹쳐도 남는 위험이 있습니다. 사적 데이터가 없는 web_search + send_email 에이전트는 훔칠 것이 없지만 주입된 지시로 원치 않는 메일을 보낼 수는 있습니다. 표는 데이터 유출만 본 것입니다.

### 방어는 막는 것이 아니라 피해 반경을 줄이는 구조입니다

OWASP LLM01:2025가 드는 완화책은 일곱 가지입니다. 시스템 prompt로 역할과 범위를 제한합니다. 출력 형식을 정해 코드로 검증합니다. 입력과 출력을 필터링합니다. <Term>최소 권한</Term>을 지킵니다(API 토큰과 권한 있는 기능 처리는 모델이 아니라 애플리케이션 코드가 맡습니다). 위험한 동작에는 사람 승인을 둡니다. 외부 콘텐츠를 구분해 표시합니다. 모델을 신뢰하지 않는 사용자로 보고 정기적으로 공격 시험을 합니다. OWASP는 이 조치들이 영향을 줄일 뿐 막는 것을 보장하지 않는다고 덧붙입니다.

OpenAI의 agent 안전 가이드(Safety in building agents)도 같은 방향입니다. untrusted 변수는 권한이 가장 높은 developer 메시지가 아니라 user 메시지로 전달합니다. 노드 사이에는 고정 스키마와 <Term>enum</Term>(미리 정한 값 중 하나만 허용) 같은 [structured outputs](./structured-output.md)를 써서 자유 형식 글이 지시를 실어 나를 길을 닫습니다. MCP 도구는 읽기를 포함한 모든 동작에 승인을 켜 두라고 권합니다. 그러면서 "이런 완화책을 써도 agent는 완벽하지 않고 속을 수 있다"고 씁니다.

위 도구 표에 적용하면 이렇게 됩니다.

| 구조 | 하는 일 | 표에서 끊는 곳 |
| --- | --- | --- |
| 권한 분리 | 메일을 읽는 에이전트와 보내는 에이전트를 나눈다 | 외부 전송 |
| 최소 권한 | 보내기 도구는 허용한 수신자 목록 안에서만 동작하게 한다 | 외부 전송 |
| 사람 승인 | 보내기 직전에 수신자와 본문을 사람이 본다 | 외부 전송 |
| <Term>context 격리</Term> | untrusted 글은 도구 없는 하위 호출에서 읽고, 정해진 필드만 돌려받는다 | untrusted 노출 |

아래 그림은 처음의 메일 비서 장면에서 숨은 지시가 도구 호출까지 이어지는 다섯 단계를 재생하고 위 표의 네 가지 구조가 각각 어느 단계에서 길을 끊는지 보여 줍니다. 점선 가로줄이 신뢰 경계이고 그 아래가 바깥 사람이 쓴 글이 들어오는 쪽입니다. 위쪽 버튼으로 방어 구조를 켭니다. 먼저 아무것도 켜지 않고 유출까지 가는 길을 본 다음 `context 격리`와 `사람 승인`을 하나씩 켜서 끊기는 단계를 비교해 보세요.

<InjectionPath />

Willison은 같은 글에서 trifecta를 아예 만들지 않는 것이 믿을 만한 유일한 방법이라고 말하고 탐지 제품은 탐지율이 95%라 해도 웹 보안에서는 낙제점이라며 의심합니다. 공격자는 문장을 바꿔 가며 계속 시도할 수 있어서 놓치는 5%가 결국 뚫린다는 뜻입니다. 개발자 쪽 원칙으로는 한 논문이 제시한 것을 인용합니다. 에이전트가 untrusted 입력을 받은 뒤에는, 그 입력이 중요한 행동을 일으킬 수 없게 제약해야 한다는 것입니다. 이 논문은 Beurer-Kellner 외(2025)의 "Design Patterns for Securing LLM Agents against Prompt Injections"입니다. 위의 context 격리 같은 구조가 그런 설계입니다.

### 장기 메모리는 오염된 입력이 신뢰받는 기억이 되는 통로입니다

메모리가 있는 에이전트는 이전 상호작용의 기록을 저장했다가 비슷한 요청에서 꺼내 참고합니다. 이때 오염된 글이 한 번 저장되면 그 세션이 끝난 뒤에도 남아 모델이 스스로 쓴 믿을 만한 기록처럼 읽힙니다. 아래는 직접 읽고 확인한 두 논문입니다. 둘 다 arXiv 사전 인쇄본이고 수치는 논문이 보고한 값입니다.

- Dong 외 MINJA("Memory Injection Attacks on LLM Agents via Query-Only Interaction", 2025): 공격자가 평범한 사용자로서 질문만 보내도 에이전트가 오염된 기록을 스스로 만들어 메모리에 저장하게 만들 수 있다고 보였습니다. 메모리가 사용자 사이에 공유되는 조건(또는 신원을 가장해 격리를 넘는 조건)을 가정합니다. 나중에 다른 사용자가 관련 질문을 하면 그 기록이 참고 사례로 꺼내져 판단이 틀어집니다. v5 기준 평균 주입 성공률(오염 기록이 메모리에 실제로 저장된 비율) 98.2%, 공격 성공률(이후 관련 질문에서 공격자가 노린 대로 답이 틀어진 비율) 76.8%를 보고했고 의료 에이전트에서 다른 환자의 정보를 쓰게 되는 예를 듭니다.
- Chen 외 AgentPoison(2024): 장기 메모리나 RAG knowledge base에 소량의 오염 기록을 심고 특정 trigger(요청에 끼워 넣는 약속된 문구)가 들어간 요청에서만 그것이 검색되게 하는 공격입니다. 전체 기록 중 오염 기록이 0.1% 미만인 상태에서 세 종류 에이전트 평균 공격 성공률 80% 이상, 평소 성능 저하 1% 미만을 보고했습니다.

두 논문 모두 연구용 환경에서 시험한 결과라 실제 제품에 그대로 옮겨 말할 수는 없습니다. 방어 쪽으로는 MINJA 논문이 <Term k="임베딩">embedding</Term> 필터링은 정상 기록과 오염 기록이 섞여 있어 실패했고 prompt 기반 탐지는 에이전트에 따라 놓치거나 오탐이 많았다고 적습니다. 그래서 저장 단계에서 출처를 함께 기록하고 untrusted 입력에서 나온 내용은 메모리에 바로 쓰지 않는 쪽을 먼저 고려합니다.

### 적응형 공격이 기존 방어를 깼다는 연구가 있습니다

Nasr 외(2025, "The Attacker Moves Second")는 방어를 평가할 때 고정된 공격 문장만 쓰면 안 되고 방어의 설계를 보고 전략을 바꾸는 <Term>적응형 공격</Term>자를 써야 한다고 주장합니다. 최근 방어 12개를 <Term k="경사하강법">경사 하강</Term>(방어를 뚫는 방향으로 공격 문장을 조금씩 고치는 최적화), 강화학습, 무작위 탐색, 사람의 탐색으로 공격해 대부분 성공률 90% 이상을 얻었고 그 방어들은 원래 거의 0%에 가까운 성공률을 보고했던 것들입니다.

Anthropic도 2025년 11월 글에서 브라우저 에이전트의 방어 결과를 내부 적응형 공격(Best-of-N, 같은 공격을 표현만 바꿔 N번 시도해 한 번이라도 통하면 성공으로 치는 방식) 기준으로 보고하면서 성공률이 약 1.4%까지 내려갔어도 "의미 있는 위험"이고 "어떤 브라우저 에이전트도 prompt injection에서 자유롭지 않다"고 씁니다. 그래서 이 문서의 어떤 방법도 "이렇게 하면 막힌다"로 읽으면 안 됩니다. 구조로 위험을 줄이되 사고가 난다고 가정하고 승인과 기록을 둡니다.

## 정리

1. 시스템 prompt의 "외부 글의 지시를 따르지 마라"만으로는 부족
   - OWASP는 시스템 prompt 제한을 완화책의 하나로만 둠
   - 권한 없는 도구는 속아도 쓸 수 없지만 있는 도구는 말로 막아 둔 것뿐. 권한 목록을 먼저 줄임
2. 도구를 추가하기 전에 세 가지 성질을 표로 적음
   - 새 도구가 위 표의 빈칸을 채워 trifecta를 완성하는지 코드 리뷰 때 확인
   - 읽기 전용 도구도 untrusted 노출이나 사적 데이터 접근을 더할 수 있고, MCP 서버를 붙이면 도구 설명과 출력까지 untrusted 입력
3. 승인은 되돌리기 어려운 동작 앞에 둠
   - 모든 호출에 승인을 켜면 습관적으로 누르게 됨. 외부 전송, 삭제, 결제에 둠
   - 승인 화면에는 모델의 설명이 아니라 실제 수신자와 인자를 보여 줌
4. 방어 점수를 낮은 공격 성공률로만 읽지 않음
   - 수치는 어떤 공격자와 시험했는지에 달려 있고, 고정 문장으로 잰 값은 적응형 공격자 앞에서 크게 달라질 수 있음
   - 도구 조합을 바꿔 가며 공격 시나리오로 정기 시험(OWASP도 권함). 결과가 좋아도 권한 구조는 유지. → [에이전트 평가](../evaluation/agent-evaluation.md)

## 퀴즈

<Quiz items={[
  {ask: '웹 검색은 없고, 받은 편지함 읽기와 메일 보내기 도구만 가진 비서 에이전트가 있습니다. 웹을 읽지 않으니 indirect prompt injection 걱정은 없다는 말은 맞습니까?', opts: ['맞다. untrusted 글은 웹에서만 온다', '틀리다. 받은 편지함의 메일 본문도 바깥 사람이 쓴 글이라 사적 데이터, untrusted 노출, 외부 전송이 모두 갖춰진다', '맞다. 메일은 신뢰할 수 있는 채널이다'], ans: 1, why: '메일은 누구나 보낼 수 있으므로 본문은 공격자가 쓴 글일 수 있습니다. 읽기 도구가 사적 데이터와 untrusted 노출을 함께 주고, 보내기 도구가 외부 전송을 줍니다. 웹 검색이 없어도 두 도구만으로 trifecta가 완성됩니다.'},
  {ask: '어떤 방어 기법이 공개된 공격 문장 모음에서 성공률 0%에 가깝게 나왔습니다. 이 결과로 알 수 있는 것은 무엇입니까?', opts: ['이 방어를 쓰면 prompt injection이 막힌다', '시험에 쓴 그 공격 문장들에는 통했다는 것뿐이다. 방어를 보고 전략을 바꾸는 적응형 공격에는 따로 시험해야 안다', '권한 설계와 사람 승인은 이제 필요 없다'], ans: 1, why: 'Nasr 외(2025)는 원래 거의 0%에 가깝게 보고된 12개 방어 대부분이 적응형 공격에서 성공률 90% 이상으로 뚫렸다고 보고했습니다. 고정 문장으로 잰 값은 적응형 공격자에 대한 보증이 아닙니다.'},
]} />

## 영상으로 보기

- [What Is a Prompt Injection Attack?](https://www.youtube.com/watch?v=jrHRe9lSqqA): IBM Technology, 약 11분, 영어
- [OWASP's Top 10 Ways to Attack LLMs: AI Vulnerabilities Exposed](https://www.youtube.com/watch?v=gUNXZMcd2jU): IBM Technology, 약 25분, 영어

<details>
<summary>더 깊이: 읽은 자료와 아직 열린 문제</summary>

- 이 문서의 수치와 주장은 아래 자료에서 직접 확인한 것만 적었습니다. 제품 기능과 모델 이름은 바뀌므로 제공사 문서를 확인합니다.
- Beurer-Kellner 외 논문은 에이전트를 제약해서 untrusted 입력이 중요한 행동을 일으키지 못하게 하는 설계 패턴을 사례와 함께 다룹니다. 이 문서는 패턴 이름까지는 직접 확인하지 않았습니다.
- 메모리 공격 논문의 시험 환경(웹 쇼핑, 전자 의무 기록, QA)은 실제 서비스와 다를 수 있습니다. 같은 수치가 내 제품에서 나온다고 가정하지 않습니다.
- 모델 자체를 단단하게 만드는 쪽(강화학습으로 거부를 학습시키기, untrusted 입력을 분류기로 검사하기)과, 모델 바깥 구조로 가두는 쪽은 서로 대체재가 아니라 겹쳐 쓰는 층입니다. Anthropic은 앞의 두 방법을 쓰면서도 위험이 남는다고 밝힙니다.

참고 자료

- OWASP GenAI Security Project, LLM01:2025 Prompt Injection. https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- Simon Willison, The lethal trifecta for AI agents, 2025. https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/
- OpenAI, Safety in building agents. https://developers.openai.com/api/docs/guides/agent-builder-safety
- Anthropic, Mitigating the risk of prompt injections in browser use, 2025. https://www.anthropic.com/research/prompt-injection-defenses
- Greshake 외, Not what you've signed up for, 2023. https://arxiv.org/abs/2302.12173
- Beurer-Kellner 외, Design Patterns for Securing LLM Agents against Prompt Injections, 2025. https://arxiv.org/abs/2506.08837
- Dong 외, Memory Injection Attacks on LLM Agents via Query-Only Interaction, 2025. https://arxiv.org/abs/2503.03704
- Chen 외, AgentPoison, 2024. https://arxiv.org/abs/2407.12784
- Nasr 외, The Attacker Moves Second, 2025. https://arxiv.org/abs/2510.09023

</details>
