---
title: 매니페스트 읽는 법 (YAML, manifest)
sidebar_position: 5
sidebar_custom_props:
  short: 매니페스트 읽는 법
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

매니페스트는 클러스터에 무엇을 띄울지 적은 파일이고 YAML이라는 형식으로 씁니다. YAML은 들여쓰기로 포함 관계를 나타내는 글 형식입니다. 이 페이지에서는 YAML의 규칙 몇 가지를 익힌 뒤 <Term>Deployment</Term> 매니페스트 하나를 위에서 아래로 읽습니다.

이런 상황에서 쓰입니다.

- **남이 쓴 매니페스트를 고칠 때**: 어느 줄이 이미지이고 어느 줄이 파드 개수인지 찾아야 합니다.
- **`kubectl apply`가 오류를 낼 때**: 대부분 들여쓰기나 칸 이름 문제라 메시지를 읽을 줄 알면 금방 고칩니다.
- **필요한 칸을 찾을 때**: 문서를 뒤지지 않고 터미널에서 바로 찾는 방법이 있습니다.

## 문제점

환경 변수를 하나 더하려고 매니페스트를 고쳤습니다.

```yaml
spec:
  containers:
    - name: ingest-api
      image: registry.example.com/ingest-api:1.0
    env:                       # image와 줄을 맞춰야 하는데 두 칸 앞에 있음
      - name: API_TIMEOUT
        value: 1200            # 숫자를 그대로 적음
```

이 파일은 적용되지 않습니다. `env`가 두 칸 앞으로 나와 있어 컨테이너에 속하지 않고, 그 자리는 목록이 이어질 자리라 문법에도 맞지 않습니다. 줄을 맞춰도 또 막힙니다. `value`에는 문자열만 올 수 있는데 `1200`은 숫자이기 때문입니다. 눈으로는 멀쩡해 보여서 규칙을 모르면 어디가 틀렸는지 찾기 어렵습니다.

## YAML 규칙

알아야 할 규칙은 많지 않습니다.

**1. `이름: 값`이 기본입니다.** 콜론 뒤에는 한 칸을 띄웁니다. `#` 뒤는 설명이라 무시됩니다.

```yaml
name: ingest-api      # 이름은 name, 값은 ingest-api
```

**2. 들여쓴 줄은 윗줄에 속합니다.** 보통 두 칸씩 들여씁니다. 탭 문자는 쓸 수 없고 스페이스만 씁니다.

```yaml
metadata:
  name: ingest-api    # metadata 안의 name
  namespace: rag      # metadata 안의 namespace. name과 줄이 맞아야 한다
```

**3. `-`는 목록의 항목 하나입니다.** 항목에 칸이 여럿이면 `-` 뒤의 첫 글자에 맞춰 이어 적습니다.

```yaml
containers:
  - name: ingest-api          # 첫 번째 컨테이너
    image: ingest-api:1.0     # name과 줄이 맞으면 같은 컨테이너의 칸
  - name: log-agent           # 두 번째 컨테이너
    image: log-agent:2.3
```

**4. 숫자나 true로 보이는 글자는 따옴표로 감쌉니다.** `1200`은 숫자, `"1200"`은 문자열입니다. 환경 변수와 ConfigMap의 값은 문자열이어야 합니다.

```yaml
value: "1200"
```

**5. `|`는 여러 줄을 그대로 담습니다.** 설정 파일을 통째로 넣을 때 씁니다.

```yaml
config.yaml: |
  server:
    port: 8080
```

**6. `---`는 파일 하나에 여러 매니페스트를 나눠 담는 구분선입니다.**

**7. 중괄호와 대괄호로 한 줄에 줄여 쓸 수 있습니다.** 아래 두 가지는 같은 뜻입니다.

```yaml
labels: {app: ingest-api, tier: backend}
```

```yaml
labels:
  app: ingest-api
  tier: backend
```

## Deployment 한 장 읽기

이제 실제 매니페스트를 읽습니다. `ingest-api`를 두 개 띄우는 Deployment입니다.

```yaml
apiVersion: apps/v1              # ①
kind: Deployment                 # ①
metadata:                        # ②
  name: ingest-api
  namespace: rag
spec:                            # ③ Deployment에 바라는 것
  replicas: 2
  selector:
    matchLabels:
      app: ingest-api
  template:                      # ④ 찍어 낼 파드의 모양
    metadata:
      labels:
        app: ingest-api
    spec:                        # ⑤ 파드에 바라는 것
      containers:
        - name: ingest-api
          image: registry.example.com/ingest-api:1.0
          ports:
            - containerPort: 18083
          env:
            - name: API_TIMEOUT
              value: "1200"
```

- **① 무엇을 만드나**: `kind`가 종류이고 `apiVersion`은 그 종류가 속한 버전입니다. 둘은 짝이라 외우지 않고 예시에서 복사합니다.
- **② 이름표**: 이름과 <Term>namespace</Term>입니다. 이름이 같은 것이 이미 있으면 새로 만들지 않고 고칩니다.
- **③ 바라는 상태**: 파드를 2개 유지하고, `app: ingest-api`가 붙은 파드를 자기 것으로 셉니다.
- **④ 파드 틀**: `template` 아래는 파드 매니페스트 하나가 통째로 들어간 것입니다. 여기 붙인 label은 ③의 `matchLabels`와 같아야 합니다.
- **⑤ 파드의 내용**: 어떤 이미지를 어떤 환경 변수로 띄울지입니다.

`metadata`와 `spec`이 두 번씩 나와서 헷갈리기 쉽습니다. 바깥 것은 Deployment의 것이고 `template` 안의 것은 파드의 것입니다. 파드 개수는 바깥 `spec`에, 이미지와 환경 변수는 안쪽 `spec`에 있습니다.

위치를 말로 전할 때는 점으로 이어 적습니다. 이미지는 `spec.template.spec.containers[0].image`입니다. `[0]`은 목록의 첫 번째라는 뜻입니다. 오류 메시지도 이 방식으로 위치를 알려 줍니다.

나머지 종류도 `apiVersion`, `kind`, `metadata`까지는 같고 그 아래만 다릅니다. 자주 쓰는 종류의 YAML은 [매니페스트 모음](../practice/kubernetes/manifest.md)에서 복사해 쓸 수 있습니다.

## 오류 메시지 읽기

자주 나오는 메시지와 고치는 법입니다. 문구는 버전에 따라 조금씩 다릅니다.

| 메시지에 보이는 말 | 원인 | 고치는 법 |
| --- | --- | --- |
| `found character that cannot start any token` | 탭 문자가 섞임 | 스페이스로 바꿈 |
| `did not find expected key`, `did not find expected '-' indicator` | 들여쓰기가 어긋남 | 알려 준 줄과 그 윗줄의 간격을 맞춤 |
| `unknown field "spec.replica"` | 칸 이름 오타이거나 엉뚱한 자리에 적음 | `replicas`처럼 바른 이름과 자리로 |
| `cannot unmarshal number into Go struct field EnvVar...value of type string` | 문자열 자리에 숫자를 적음 | 따옴표로 감쌈 |
| `selector does not match template labels` | ③의 `matchLabels`와 ④의 label이 다름 | 두 곳을 같게 |
| `field is immutable` | 만든 뒤에 못 바꾸는 칸을 고침 | 지우고 다시 만들거나 값을 되돌림 |

줄 번호가 함께 나오면 그 줄뿐 아니라 바로 위쪽도 봅니다. 앞줄의 들여쓰기가 틀려도 오류는 다음 줄에서 나는 경우가 많습니다.

## 적용하기 전에 확인하기

```bash
# 저장하지 않고 서버에 검사만 맡기기
kubectl apply -f ingest-api.yaml --dry-run=server

# 지금 떠 있는 것과 무엇이 달라지는지 보기
kubectl diff -f ingest-api.yaml
```

어떤 칸이 있는지 모를 때는 `kubectl explain`에 위치를 적습니다. 그 칸의 설명과 아래에 올 수 있는 칸이 나옵니다.

```bash
kubectl explain deployment.spec.template.spec.containers
kubectl explain pod.spec.containers.env
```

처음부터 손으로 쓰기 어려우면 명령으로 뼈대를 뽑아 고칩니다.

```bash
kubectl create deployment web --image=nginx:1.27 --dry-run=client -o yaml > web.yaml
```

## 정리

1. YAML은 들여쓰기로 포함 관계를 나타냄
   - 스페이스만 쓰고, 같은 단계는 줄을 맞춤
   - `-`는 목록의 항목, 문자열이어야 하는 숫자는 따옴표
2. 매니페스트는 `apiVersion`, `kind`, `metadata`로 시작하고 종류별 내용이 이어짐
   - Deployment의 `template` 아래는 파드 매니페스트
   - 파드 개수는 바깥 `spec`, 이미지와 환경 변수는 안쪽 `spec`
3. 적용하기 전에 `--dry-run=server`와 `diff`로 확인하고, 모르는 칸은 `explain`으로 찾음

## 퀴즈

<Quiz items={[
  {ask: 'Deployment의 이미지 tag를 바꾸려고 합니다. 어느 위치를 고칩니까?', opts: ['metadata.image', 'spec.image', 'spec.template.spec.containers[0].image'], ans: 2, why: '이미지는 파드 안의 컨테이너에 속합니다. Deployment의 spec 아래 template이 파드의 틀이고, 그 안의 spec에 containers 목록이 있습니다.'},
  {ask: '환경 변수에 value: true라고 적었더니 적용되지 않습니다. 어떻게 고칩니까?', opts: ['value: "true"로 감싼다', 'value: True로 쓴다', '들여쓰기를 두 칸 늘린다'], ans: 0, why: '환경 변수의 값은 문자열이어야 합니다. 따옴표가 없으면 YAML이 true를 참/거짓 값으로 읽습니다. 숫자도 마찬가지입니다.'},
  {ask: 'containers 아래에 - name: a, 그 아래 줄에 - image: a:1 이라고 적었습니다. 어떻게 읽힙니까?', opts: ['이름과 이미지를 가진 컨테이너 하나', '이름만 있는 항목과 이미지만 있는 항목, 컨테이너 둘', '이미지만 무시된다'], ans: 1, why: '-가 나올 때마다 새 항목이 시작됩니다. 두 번째 줄에서 -를 빼고 name과 줄을 맞춰야 한 컨테이너의 칸이 됩니다.'},
]} />

## 영상으로 보기

- [XML, JSON, YAML이 뭔가요?](https://www.youtube.com/watch?v=55FrHTNjTCc): 얄팍한 코딩사전, 약 8분
- [Kubernetes YAML File Explained - Deployment and Service](https://www.youtube.com/watch?v=qmDzcu5uY1I): TechWorld with Nana, 약 15분, 영어

<details>
<summary>더 깊이: JSON과의 관계, 적지 않은 칸, 참고한 공식 문서</summary>

**kubectl은 YAML을 JSON으로 바꿔 보냅니다.** 그래서 오류 메시지에 `error converting YAML to JSON`이라는 말이 나옵니다. YAML 문법이 틀리면 서버에 가기 전에 이 단계에서 멈추고, 문법은 맞는데 칸 이름이 틀리면 서버의 검사에서 걸립니다.

**적지 않은 칸은 기본값으로 채워집니다.** `kubectl get deploy ingest-api -o yaml`로 받아 보면 적은 적 없는 칸이 잔뜩 붙어 있습니다. 서버가 채운 기본값과 현재 상태(`status`)입니다. 이 출력을 그대로 매니페스트로 쓰지 말고 필요한 칸만 남깁니다.

참고한 공식 문서(2026년 12월 기준)

- 오브젝트와 매니페스트: https://kubernetes.io/docs/concepts/overview/working-with-objects/
- 설정 작성 요령: https://kubernetes.io/docs/concepts/configuration/overview/
- kubectl explain: https://kubernetes.io/docs/reference/kubectl/generated/kubectl_explain/

</details>
