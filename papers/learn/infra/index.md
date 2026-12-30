---
title: Infra
---

에이전트와 데이터 연동 서비스를 만든 뒤, 그 서비스를 서버에 띄우고 운영할 때 필요한 지식을 모았습니다. AI 섹션이 모델과 검색을 다룬다면 이 섹션은 그 코드가 돌아가는 바닥을 다룹니다. 도커로 컨테이너를 띄우는 것부터 시작해 쿠버네티스 기초, CKA·CKAD 자격증 수준과 실무 생태계 도구까지 이어지고, RAG 데이터 파이프라인에 자주 붙는 Elasticsearch, 벡터 DB, Kafka 운영, 데이터를 파일로 보관하는 Parquet도 다룹니다.

## 구성

### 도커

- [도커](./docker/): 컨테이너 실행, Dockerfile, 빌드 캐시, 볼륨, 네트워크, Compose, 서버 운영, 쿠버네티스로 옮기는 기준입니다. 컨테이너가 처음이면 여기서 시작합니다.

### 쿠버네티스

- [기초](./kubernetes/): 컨테이너 이미지, 노드, 파드, 매니페스트 읽는 법, 서비스, 설정, 볼륨, 상태 검사, 장애 확인입니다. 내 PC에서 직접 띄워 보는 실습과 데이터 수신 API 하나를 배포하는 예제를 따라갑니다.
- [워크로드](./workloads/): Job, StatefulSet, 멀티 컨테이너 파드, 리소스, 오토스케일링, 스케줄링, 배포 전략, CRD입니다. CKAD의 중심 범위입니다.
- [클러스터 운영](./cluster/): 컨트롤 플레인 구조, kubeadm 설치와 업그레이드, etcd 백업, RBAC, 파드 보안, 네트워킹, Gateway API, 스토리지, 클러스터 장애입니다. CKA의 중심 범위입니다.
- [생태계 도구](./ecosystem/): Helm, Kustomize, Argo CD, Argo Rollouts, Istio, Prometheus, 로그, OpenTelemetry, cert-manager, 비밀값 관리, 정책 엔진, Velero, KEDA·Karpenter, 매니지드 쿠버네티스입니다. 실무에서 쿠버네티스 위에 올려 쓰는 도구입니다.
- [자격증](./certification/): CKA·CKAD 범위를 이 사이트 페이지에 대응시킨 지도와 kubectl을 빠르게 쓰는 법입니다.

### 데이터 인프라

- [Elasticsearch](./elasticsearch/): 역색인과 BM25, segment, 매핑과 nori 분석기, Query DSL, 랭킹 튜닝, 클러스터 구조, 색인·샤드 운영, ILM과 스냅샷, ECK, 장애 대응입니다.
- [벡터 DB](./vector-db/): pgvector, Qdrant, Milvus를 띄우고 넣고 찾고 운영하는 법과 고르는 기준입니다.
- [Apache Kafka](./kafka/): 토픽·파티션·컨슈머 그룹, 전달 보장, 복제와 KRaft, 토픽 설계, Kafka Connect와 CDC, Strimzi, 장애 대응입니다.
- [Apache Parquet](./parquet.md): 표 데이터를 작게 저장하고 필요한 열만 읽는 파일 형식입니다. CSV와의 차이, 파일 구조, Python과 SQL로 다루는 법입니다.

### 실무

- [명령어와 시나리오](./practice/): 실무에서 자주 쓰는 Docker, Kubernetes, containerd, Elasticsearch, Linux, sh, vim 명령어와 Kubernetes 매니페스트, 배포와 트러블슈팅 시나리오입니다. 누르면 설명과 대표 옵션, 예시가 펼쳐집니다.

## 학습 pipeline

### 1단계: 컨테이너 다루기

- [도커 개요](./docker/docker-overview.md), [컨테이너 실행과 수명](./docker/container-run.md): 명령 한 줄이 컨테이너가 되기까지, 뜨고 멈추고 사라지는 과정
- [Dockerfile 작성](./docker/dockerfile.md), [레이어와 빌드 캐시](./docker/build-cache.md): 이미지를 만들고 빠르고 작게 다듬기
- [도커 볼륨](./docker/docker-volume.md), [도커 네트워크](./docker/docker-network.md): 데이터를 남기고 컨테이너끼리 잇기
- [Docker Compose](./docker/docker-compose.md), [서버에서 운영하기](./docker/docker-production.md): 여러 컨테이너를 한 번에 띄우고 서버에서 지키기
- [도커에서 쿠버네티스로](./docker/docker-to-kubernetes.md): 서버 한 대로 부족해지는 때

### 2단계: 쿠버네티스에 띄워 보기

- [컨테이너와 이미지](./kubernetes/container-image.md), [쿠버네티스 개요](./kubernetes/kubernetes-basics.md): 이미지와 클러스터, 원하는 상태를 맞추는 조정 루프
- [클러스터와 노드](./kubernetes/node.md), [파드](./kubernetes/pod.md): 서버와 파드의 관계, 상태 읽기
- [매니페스트 읽는 법](./kubernetes/read-manifest.md), [처음부터 띄워 보기](./kubernetes/first-deploy.md): YAML을 읽고 내 PC에서 직접 띄우기
- [파드와 디플로이먼트](./kubernetes/pod-deployment.md), [서비스](./kubernetes/service.md): 앱을 띄우고 이름으로 부르기
- [설정과 비밀값](./kubernetes/configmap-secret.md), [볼륨과 PVC](./kubernetes/volume-pvc.md): 설정을 밖으로 빼고 파일을 남기기
- [상태 검사](./kubernetes/probes.md), [장애 확인](./kubernetes/troubleshooting.md): 살아 있는지 보고, 안 될 때 원인 찾기

### 3단계: 워크로드 다루기 (CKAD)

- [kubectl 실전](./certification/kubectl-fluency.md): YAML을 손으로 다 쓰지 않고 뼈대를 만드는 법
- [Job과 CronJob](./workloads/jobs.md), [DaemonSet과 StatefulSet](./workloads/daemonset-statefulset.md): Deployment 말고 다른 실행 방식
- [멀티 컨테이너 파드](./workloads/multi-container.md): init container와 sidecar
- [리소스 요청과 제한](./workloads/resources.md), [오토스케일링](./workloads/autoscaling.md): 자원 계산과 자동 확장
- [스케줄링](./workloads/scheduling.md): 파드를 어느 노드에 둘지
- [배포 전략](./workloads/deployment-strategies.md), [API 버전과 CRD](./workloads/api-and-crd.md): blue-green·canary, 쿠버네티스를 넓히는 방식

### 4단계: 클러스터 운영 (CKA)

- [컨트롤 플레인 구조](./cluster/architecture.md): apply 한 번이 컨테이너가 되기까지
- [kubeadm 설치와 업그레이드](./cluster/kubeadm.md), [etcd 백업과 복구](./cluster/etcd-backup.md): 클러스터를 세우고 지키기
- [인증과 RBAC](./cluster/rbac.md), [파드 보안](./cluster/pod-security.md): 누가 무엇을 할 수 있는지, 컨테이너 권한 줄이기
- [클러스터 네트워킹](./cluster/cluster-networking.md), [NetworkPolicy](./cluster/network-policy.md), [Ingress와 Gateway API](./cluster/ingress-gateway.md): 패킷이 지나는 길과 막는 법, 밖에서 들어오는 길
- [스토리지 심화](./cluster/storage-deep.md), [클러스터 장애 확인](./cluster/cluster-troubleshooting.md): CSI와 스냅샷, 노드·컨트롤 플레인 장애

### 5단계: 배포 자동화

- [Helm](./ecosystem/helm.md), [Kustomize](./ecosystem/kustomize.md): 환경마다 다른 매니페스트를 한 벌로 관리
- [Argo CD와 GitOps](./ecosystem/argocd.md): git을 기준으로 클러스터를 맞추기
- [Argo Rollouts](./ecosystem/argo-rollouts.md): 지표를 보고 멈추는 canary

### 6단계: 관측과 트래픽

- [Prometheus와 Grafana](./ecosystem/prometheus.md), [로그 수집](./ecosystem/logging.md), [OpenTelemetry와 분산 추적](./ecosystem/opentelemetry.md): 지표, 로그, 추적
- [Istio와 서비스 메시](./ecosystem/istio.md): 재시도, mTLS, 트래픽 비율을 앱 밖에서
- [cert-manager](./ecosystem/cert-manager.md): 인증서 발급과 갱신 자동화

### 7단계: 보안과 운영 안정성

- [비밀값 관리](./ecosystem/secrets-management.md), [정책 엔진](./ecosystem/policy.md): git에 둘 수 없는 값, 리뷰 대신 규칙으로 막기
- [Velero 백업](./ecosystem/velero.md): namespace 단위 백업과 복원
- [KEDA와 Karpenter](./ecosystem/keda-karpenter.md), [매니지드 쿠버네티스](./ecosystem/managed-kubernetes.md): 이벤트와 노드 단위 확장, EKS·GKE·AKS 고르기

### 8단계: 자격증

- [CKA·CKAD 범위 지도](./certification/cka-ckad.md): 시험 도메인별로 읽을 페이지와 공부 순서

### 9단계: 검색 엔진

- [문서와 인덱스](./elasticsearch/documents.md), [역색인](./elasticsearch/inverted-index.md), [BM25 점수](./elasticsearch/bm25.md), [저장 구조](./elasticsearch/segments.md), [segment별 검색](./elasticsearch/segment-search.md), [refresh와 merge](./elasticsearch/refresh-merge.md): 글을 찾고 순서를 매기고 저장하는 원리
- [매핑과 분석기](./elasticsearch/mapping-analyzer.md), [검색 쿼리](./elasticsearch/query-dsl.md), [점수와 랭킹 튜닝](./elasticsearch/relevance-tuning.md): 한국어 형태소 분석, 쿼리를 짜고 순위를 재며 고치기
- [클러스터 구조](./elasticsearch/architecture.md), [색인 운영](./elasticsearch/indexing-ops.md), [샤드 설계와 클러스터 운영](./elasticsearch/shard-cluster-ops.md), [ILM과 스냅샷](./elasticsearch/lifecycle-snapshot.md): 노드·shard·요청 흐름, 무중단 재색인, shard 수 계산, 보관과 백업
- [쿠버네티스에서 운영하기](./elasticsearch/eck.md), [장애 대응](./elasticsearch/es-troubleshooting.md): ECK 오퍼레이터, red 클러스터와 느린 검색

### 10단계: 벡터 DB

- [벡터 DB](./vector-db/index.md): 무엇을 저장하고 어떤 제품을 고를지
- [pgvector](./vector-db/pgvector.md), [Qdrant](./vector-db/qdrant.md), [Milvus](./vector-db/milvus.md): 설치, 검색 코드, 인덱스, 백업과 인증

### 11단계: 메시지 파이프라인

- [Kafka 구조](./kafka/kafka-basics.md), [프로듀서](./kafka/producer.md), [컨슈머와 컨슈머 그룹](./kafka/consumer.md): 수신과 색인을 떼어 놓는 법
- [전달 보장](./kafka/delivery-semantics.md), [복제와 KRaft](./kafka/replication-kraft.md): 중복과 유실, 브로커 장애
- [토픽 설계와 스키마](./kafka/topic-design.md), [Kafka Connect와 CDC](./kafka/connect-cdc.md): 파티션·보관 계산, DB 변경을 이벤트로
- [쿠버네티스에서 운영하기](./kafka/strimzi.md), [모니터링과 장애 대응](./kafka/kafka-troubleshooting.md): Strimzi, lag과 재처리

### 12단계: 데이터 보관

- [Apache Parquet](./parquet.md): 쌓인 이력과 임베딩을 작게 보관하고 필요한 열만 읽기
