---
title: 네트워크
sidebar_position: 0
---

서비스끼리 서로를 찾아 요청을 주고받고, 그 내용을 지키는 방법입니다. "접속이 안 된다"는 문제를 어디부터 볼지 정하는 데 바로 쓰입니다.

네트워크 계층에서 전체 길을 보고 IP와 포트, TCP, DNS, HTTP 순서로 따라갑니다. 공개 키는 TLS보다 먼저 읽습니다.

| 개념 | 쉽게 말하면 | 이 지식이 쓰이는 글 |
| --- | --- | --- |
| [네트워크 계층](./network-layers.md) | 통신을 역할별로 나눈 층입니다. L4, L7이라는 말이 여기서 나옵니다. | [Ingress와 Gateway](../../infra/cluster/ingress-gateway.md) |
| [IP와 포트](./ip-port.md) | IP는 서버의 주소이고, 포트는 그 서버에서 어느 프로그램으로 갈지 가리키는 번호입니다. `10.244.0.0/16`처럼 주소의 범위를 적는 방법이 CIDR입니다. | [서비스](../../infra/kubernetes/service.md), [클러스터 네트워킹](../../infra/cluster/cluster-networking.md) |
| [TCP와 UDP](./tcp-udp.md) | TCP는 데이터를 빠짐없이 순서대로 나르고, UDP는 확인 없이 보내는 대신 가볍습니다. 연결 거부와 시간 초과는 원인이 다릅니다. | [네트워크 정책](../../infra/cluster/network-policy.md) |
| [DNS](./dns.md) | `example.com` 같은 이름을 IP로 바꿔 줍니다. | [서비스](../../infra/kubernetes/service.md) |
| [HTTP](./http.md) | 웹에서 요청과 응답을 적는 형식입니다. 상태 코드는 200번대가 성공, 400번대가 요청 잘못, 500번대가 서버 잘못입니다. | [MCP](../../ai/agent/mcp.md), [Ingress와 Gateway](../../infra/cluster/ingress-gateway.md) |
| [공개 키 암호화](./public-key.md) | 짝을 이루는 두 열쇠입니다. 공개 키로 잠근 것은 개인 키로만 열리고, 개인 키로 한 서명은 공개 키로 확인합니다. | [비밀값 관리](../../infra/ecosystem/secrets-management.md) |
| [TLS와 인증서](./tls.md) | TLS는 통신 내용을 암호화하는 약속으로, HTTPS의 S가 이것입니다. 인증서는 접속한 서버가 진짜인지 보증하는 파일입니다. | [cert-manager](../../infra/ecosystem/cert-manager.md) |
| [프록시와 로드밸런서](./proxy-load-balancer.md) | 프록시는 요청을 대신 받아 뒤로 넘기는 중계 프로그램입니다. 로드밸런서는 여러 서버에 요청을 나눠 줍니다. | [Ingress와 Gateway](../../infra/cluster/ingress-gateway.md), [Istio](../../infra/ecosystem/istio.md) |
| [인증과 인가](./auth.md) | 인증은 누구인지 확인하는 일이고, 인가는 그 사람이 무엇을 해도 되는지 정하는 일입니다. | [RBAC](../../infra/cluster/rbac.md), [MCP](../../ai/agent/mcp.md) |
| [실시간 통신](./realtime.md) | 서버가 답을 조금씩 흘려 보내는 방법입니다. 챗봇의 답이 한 글자씩 나오는 화면이 이렇게 만들어집니다. | [MCP](../../ai/agent/mcp.md), [서빙](../../ai/inference/serving.md) |
