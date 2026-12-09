// inference 분야 문서가 가르치는 용어. 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  // prefill-decode.md
  'prefill': 'prefill(프리필): prompt의 token을 모델이 한꺼번에 읽는 구간입니다. 이 구간이 끝나야 첫 token이 나옵니다.',
  'decode': 'decode(디코드): prefill 다음에 token을 하나씩 이어 쓰는 구간입니다. token 하나를 만들 때마다 가중치 전체를 메모리에서 읽습니다.',
  'TTFT': 'TTFT(티티에프티, time to first token): 요청을 보낸 뒤 첫 token이 나올 때까지의 시간입니다. prefill 말고도 네트워크 왕복과 서버 대기열 시간이 들어 있습니다.',
  'TPOT': 'TPOT(티피오티, time per output token): 첫 token 뒤에 출력 token 하나가 나올 때마다 걸리는 시간입니다. 25ms이면 출력 80 token에 2초입니다.',
  'compute-bound': 'compute-bound(컴퓨트 바운드): 계산 속도가 시간을 정하는 상태입니다. prefill은 token 여러 개가 가중치를 한 번 읽는 동안 함께 곱해져서 계산이 빽빽합니다.',
  'memory-bound': 'memory-bound(메모리 바운드): 메모리에서 읽는 속도가 시간을 정하는 상태입니다. decode가 그렇습니다. 14GB 가중치를 초당 2TB로 읽으면 읽기만 7ms입니다.',
  'KV recomputation': 'KV recomputation(케이브이 리컴퓨테이션): 캐시가 모자라 KV cache를 지운 뒤, 필요해지면 prefill을 처음부터 다시 해서 만드는 일입니다.',

  // serving.md
  'batch': 'batch(배치): 여러 입력(문장이나 요청)을 묶어 한 번에 계산하는 묶음입니다. 같은 가중치를 한 번 읽어 요청 8개의 token을 함께 곱하면 읽기 한 번에 token 8개를 얻습니다.',
  'continuous batching': 'continuous batching(컨티뉴어스 배칭): 모델을 한 번 통과하는 회전마다 끝난 요청을 빼고 그 자리에 새 요청을 넣는 서빙 방식입니다. 출력이 짧은 요청 때문에 자리가 비는 낭비가 없어집니다.',
  'chunked prefill': 'chunked prefill(청크드 프리필): 긴 prompt를 잘라 여러 회전에 나눠 넣는 방식입니다. 긴 prompt 하나 때문에 다른 요청의 decode가 한 회전 내내 기다리는 일을 막습니다.',
  'PagedAttention': 'PagedAttention(페이지드 어텐션): KV cache를 최대 길이만큼 미리 잡지 않고 4 token 같은 작은 page 단위로 필요할 때 붙이는 방식입니다. 낭비가 마지막 page의 남은 칸으로 줄어듭니다.',
  'prefix cache': 'prefix cache(프리픽스 캐시): 요청들의 prompt 앞부분이 같으면 그 구간의 key와 value를 한 번만 두고 다시 계산하지 않는 서빙 엔진 기능입니다. 시스템 prompt와 도구 정의가 매번 앞에 붙는 에이전트에 효과가 큽니다.',
  'preemption': 'preemption(프리엠션): KV cache 메모리가 모자랄 때 진행 중인 요청을 멈추고 그 캐시를 반납시키는 일입니다. 멈춘 요청은 나중에 prefill부터 다시 해서 첫 token 시간이 늘어납니다.',
  'radix cache': 'radix cache(래딕스 캐시): 처리한 prompt들을 token 열의 나무에 저장해 두고 앞부분이 같은 구간을 찾아 재사용하는 구현입니다. SGLang이 씁니다.',
  'vLLM': 'vLLM(브이엘엘엠): LLM 서빙 엔진입니다. continuous batching과 PagedAttention을 쓰고, 동시 요청 수와 GPU 메모리 비율 같은 옵션으로 이 문서의 계산을 설정합니다.',
  'SGLang': 'SGLang(에스지랭): vLLM과 같은 LLM 서빙 엔진입니다. prompt 앞부분이 같은 구간을 radix tree로 찾아 재사용합니다.',
  '처리량': '처리량(throughput): 서버가 단위 시간에 처리하는 양입니다. batch를 키우면 오르지만 요청 하나의 속도는 그대로이거나 느려질 수 있어서, 둘은 다른 값입니다.',

  // kv-cache.md
  'KV cache': 'KV cache(케이브이 캐시): 앞 token의 key와 value를 GPU 메모리에 저장해 두고 다시 계산하지 않게 하는 저장 공간입니다. 계산을 아끼는 대신 요청마다, token마다 메모리가 쌓입니다.',
  'MHA': 'MHA(엠에이치에이, multi-head attention): 헤드(어텐션을 여러 갈래로 나눠 계산하는 단위)마다 key와 value를 따로 저장하는 원래 방식입니다. KV cache가 가장 큽니다.',
  'MQA': 'MQA(엠큐에이, multi-query attention): 모든 query 헤드가 key와 value 한 벌만 나눠 쓰는 극단적인 방식입니다. KV cache가 가장 작지만 품질이 떨어질 수 있습니다.',
  'GQA': 'GQA(지큐에이, grouped-query attention): query 헤드 여러 개가 key와 value 한 벌을 나눠 쓰는 MHA와 MQA의 중간 방식입니다. KV 헤드를 32개에서 8개로 줄이면 KV cache가 4분의 1입니다.',
  'MLA': 'MLA(엠엘에이, multi-head latent attention): key와 value 대신 훨씬 작은 latent 벡터 하나를 저장하고 어텐션을 계산할 때 복원하는 구조입니다. DeepSeek 모델이 써서 KV cache를 크게 줄입니다.',
  'full attention': 'full attention(풀 어텐션): 각 token이 앞의 모든 token을 읽는 기본 어텐션입니다. 밀집(dense) 어텐션이라고도 합니다.',
  'sliding window': 'sliding window(슬라이딩 윈도): 최근 W개 token의 key와 value만 두고 읽는 방식입니다. 캐시가 W개 길이로 묶이지만 window 밖의 정보는 그 층에서 읽지 못합니다.',
  'attention sink': 'attention sink(어텐션 싱크): 모델이 맨 앞 몇 token에 어텐션을 몰아 주는 성질입니다. 최근 window만 두면 품질이 무너지는데, 맨 앞 몇 token을 함께 남기면 크게 회복됩니다(StreamingLLM).',
  'H2O': 'H2O(에이치투오): 어텐션 점수가 큰 소수의 token(heavy hitter)과 최근 token만 KV cache에 남기는 방법입니다. 지금 버린 token이 나중 질문에서 중요해질 수 있습니다.',
  '선형 어텐션': '선형 어텐션(linear attention): 과거 token을 전부 저장하는 대신 token이 늘어도 크기가 변하지 않는 고정 상태로 요약해 두는 어텐션입니다. 특정 내용을 정확히 찾아 읽는 힘이 약해서 일부 층은 full attention으로 두는 하이브리드도 나와 있습니다.',
  'bfloat16': 'bfloat16(비플로트16): 수 하나를 2바이트로 저장하는 숫자 형식입니다. 파라미터 70억 개 모델의 가중치가 14GB입니다.',
  'fp16': 'fp16(에프피16): 수 하나를 16비트(2바이트)로 저장하는 실수 형식입니다. 파라미터 700억 개 모델의 가중치가 140GB입니다.',
  'fp8': 'fp8(에프피에이트): 수 하나를 1바이트로 저장하는 실수 형식입니다. KV cache를 bfloat16 대신 fp8로 두면 크기가 절반이라 같은 메모리에 두 배의 요청이 들어갑니다. 대가는 정확도입니다.',

  // prompt-caching.md
  'prompt caching': 'prompt caching(프롬프트 캐싱): 요청 사이에서 prompt 앞부분의 KV cache를 다시 쓰는 기능입니다. 앞부분이 token 단위로 완전히 같으면 그 구간의 prefill을 건너뛰어 입력 단가와 첫 응답 지연이 줄어듭니다.',
  'prefix': 'prefix(프리픽스): prompt의 처음부터 이어서 똑같은 token 구간입니다. 캐시로 재사용할 수 있는 것은 이 구간 하나뿐이고 가운데만 같은 구간은 쓰지 못합니다.',
  'hit': 'hit(히트): 요청의 prompt 앞부분이 저장된 캐시와 맞아 재사용되는 구간입니다. 앞에서부터 이어서 같은 곳까지만 hit이고 처음 다른 곳부터는 miss라서 다시 계산합니다.',
  'TTL': 'TTL(티티엘, 수명): 캐시가 남아 있는 시간입니다. Anthropic은 기본 5분이고 읽을 때마다 갱신됩니다. 만료되면 다음 호출은 앞부분을 전부 새로 씁니다.',
  'breakpoint': 'breakpoint(브레이크포인트): Anthropic API에서 cache_control로 표시하는 캐시할 끝 지점입니다. 표시한 곳까지를 저장하고 읽습니다.',
  'cached input': 'cached input(캐시드 인풋): 가격표에서 prompt caching이 적용된 입력 token의 단가입니다. 캐시에서 읽은 입력은 보통 일반 입력보다 쌉니다.',
  '시맨틱 캐시': '시맨틱 캐시(semantic cache): 질문의 임베딩이 비슷하면 이전 답을 그대로 돌려줘서 모델 호출 자체를 건너뜁니다. prompt caching은 모델을 매번 돌리고 앞부분 계산만 재사용하므로 답이 요청마다 새로 만들어집니다.',

  // kv-cache-offload.md
  'offloading': 'offloading(오프로딩): GPU 메모리에 담기지 않는 KV cache를 CPU 메모리나 디스크 같은 GPU 밖에 두었다가 다시 올려 쓰는 기법입니다. 다시 계산하는 것보다 가져오는 쪽이 빠르면 이득이고, 재사용이 적으면 이득이 없거나 손해입니다.',
  '분리 서빙': '분리 서빙(disaggregated serving): prefill 전용 서버가 KV cache를 만들어 decode 전용 서버로 보내는 구조입니다. TTFT와 token 간격을 따로 조정할 수 있지만 KV 전송 비용이 요청마다 붙고 처리량은 올리지 못합니다.',
  'LMCache': 'LMCache(엘엠캐시): KV cache를 CPU 메모리, 디스크, 원격 저장소까지 내려 두는 도구입니다. 엔진과 따로 돌아서 엔진이 다시 시작돼도 캐시가 남습니다.',
  'LRU': 'LRU(엘알유): 가장 오래 안 쓴 것부터 지우는 제거 방식입니다. 지금 쓰는 중인 block은 지우지 않고, 쉬고 있는 에이전트 세션의 캐시가 먼저 밀립니다.',
  'HBM': 'HBM(에이치비엠): GPU 안에 있는 고속 메모리입니다. 가장 빠르지만 작고 가중치와 KV cache가 나눠 씁니다.',
  '세션 고정': '세션 고정(sticky routing): 세션 ID나 사용자 ID를 해시해서 같은 세션의 요청을 항상 같은 서버로 보내는 방식입니다. 서버가 여러 대여도 prefix cache hit가 깨지지 않지만 긴 세션이 몰린 서버는 과부하가 됩니다.',
  'cache-aware routing': 'cache-aware routing(캐시 어웨어 라우팅): 요청을 그 prefix의 캐시를 가진 서버로 보내되 서버의 부하도 같이 보는 방식입니다.',

  // efficient-inference.md
  'quantization': 'quantization(퀀타이제이션, 양자화): 값을 더 적은 비트로 저장해 메모리와 읽는 양을 줄이는 기법입니다. FP32를 int8로 바꾸면 크기가 1/4이 되지만, 값을 눈금에 맞춰 반올림하므로 작은 오차가 생깁니다.',
  'int8': 'int8(인트에이트): 수를 8비트 정수(−128부터 127까지)로 저장하는 형식입니다. 파라미터 70B 모델의 가중치가 70GB가 됩니다.',
  'int4': 'int4(인트포): 수를 4비트 정수로 저장하는 형식입니다. 파라미터당 0.5바이트라 70B 모델의 가중치가 35GB가 됩니다.',
  'PTQ': 'PTQ(피티큐, post-training quantization): 학습이 끝난 모델을 그대로 낮은 비트로 변환하는 양자화입니다. 모델 파일로 받아 쓰는 양자화는 대부분 이것입니다.',
  'QAT': 'QAT(큐에이티, quantization-aware training): 양자화를 염두에 두고 처음부터 학습하는 방식입니다.',
  'distillation': 'distillation(디스틸레이션, 증류): 큰 모델(teacher)의 출력으로 작은 모델(student)을 가르치는 기법입니다. 처음부터 읽을 가중치가 줄지만 데이터 생성과 학습 비용이 들고 teacher가 못 하는 일은 배우지 못합니다.',
  'speculative decoding': 'speculative decoding(스페큘레이티브 디코딩, 추측 디코딩): 작은 모델이 token 몇 개를 먼저 제안하고 큰 모델이 한꺼번에 검증해서, 큰 모델이 한 번 읽을 때 여러 token을 얻는 방법입니다. 큰 모델만 쓸 때와 같은 출력이 나오도록 설계되어 답은 그대로이고 속도만 달라집니다.',
  'draft 모델': 'draft 모델(드래프트 모델): speculative decoding에서 token을 먼저 제안하는 작은 모델입니다. 제안이 자주 받아들여져야 이득이고, draft가 느리거나 거절이 많으면 이득이 사라집니다.',
  '모델 라우팅': '모델 라우팅(model routing): 쉬운 요청은 작고 싼 모델로, 어려운 요청만 큰 모델로 보내 평균 비용을 낮추는 방식입니다. 80%가 단가 1/10인 모델로 가면 평균 비용은 큰 모델만 쓸 때의 28%입니다.',

  // parallel.md
  'data parallelism': 'data parallelism(데이터 패럴렐리즘): GPU마다 모델 전체를 한 벌씩 두고 서로 다른 batch를 처리한 뒤, 각자 구한 기울기를 all-reduce로 모아 평균 내서 모두 같은 값으로 갱신하는 방식입니다.',
  'tensor parallelism': 'tensor parallelism(텐서 패럴렐리즘): 큰 행렬 하나를 쪼개 GPU 여러 장이 나눠 계산하고 부분 결과를 all-reduce로 더하는 방식입니다. 장당 가중치 메모리가 줄지만 층마다 통신이 생깁니다. vLLM의 --tensor-parallel-size가 이것입니다.',
  'pipeline parallelism': 'pipeline parallelism(파이프라인 패럴렐리즘): 층을 순서대로 다른 GPU에 두고 microbatch를 차례로 흘려 보내는 방식입니다. 장이 쉬는 칸(bubble)이 생겨서 장을 늘린 만큼 빨라지지는 않습니다.',
  'expert parallelism': 'expert parallelism(엑스퍼트 패럴렐리즘): MoE의 expert를 GPU 여러 장에 나눠 두는 방식입니다. token이 자기 expert가 있는 장으로 갔다가 돌아와서 층마다 all-to-all 통신이 두 번 생깁니다.',
  'context parallelism': 'context parallelism(컨텍스트 패럴렐리즘): 긴 context를 token 축으로 나눠 GPU 여러 장에 두는 방식입니다. 어텐션이 다른 장의 key와 value를 필요로 해서 이것을 장 사이로 한 칸씩 넘깁니다(ring attention).',
  'all-reduce': 'all-reduce(올 리듀스): 모든 GPU가 가진 값을 칸마다 더해서 그 합을 모두에게 보내는 통신입니다. 두 장이 [1, 3]과 [2, 4]를 가졌다면 둘 다 [3, 7]을 갖게 됩니다.',
  'all-gather': 'all-gather(올 개더): 장마다 가진 조각을 모아서 모두에게 완성본을 주는 통신입니다.',
  'reduce-scatter': 'reduce-scatter(리듀스 스캐터): 값을 더한 뒤 각 장에 합의 조각만 남기는 통신입니다.',
  'all-to-all': 'all-to-all(올 투 올): 모든 GPU가 서로에게 각자 다른 token을 보내는 통신입니다. expert parallelism에서 층마다 두 번 생깁니다.',
  'microbatch': 'microbatch(마이크로배치): batch를 잘게 쪼갠 조각입니다. pipeline parallelism에서 이것을 차례로 흘려 보내며, 많을수록 쉬는 칸의 비율이 줄어듭니다.',
  'bubble': 'bubble(버블): pipeline parallelism에서 장이 쉬는 칸입니다. 층 2개, 장 2개, microbatch 4개이면 10칸 중 2칸이 쉬어서 비율은 0.2입니다.',
  'FSDP': 'FSDP(에프에스디피): 가중치와 기울기 같은 학습 값을 GPU마다 조각으로 나눠 갖고, 층을 계산하기 직전에만 all-gather로 모아 쓰는 학습 방식입니다.',
  'ZeRO': 'ZeRO(제로): GPU들이 학습 값을 단계별로 나눠 갖는 방식입니다. 1단계는 학습 보조 값(optimizer state)만, 2단계는 기울기까지, 3단계는 가중치까지 나눕니다.',
  'MFU': 'MFU(엠에프유): 기계가 낼 수 있는 연산 중 가중치에 실제로 곱한 연산의 비율입니다. 1초에 100번 연산할 수 있는 기계에서 40번을 곱했다면 0.4입니다.',
  'FlashAttention': 'FlashAttention(플래시 어텐션): 어텐션 점수 표를 메모리에 통째로 만들지 않고 작은 타일로 나눠, 타일 안에서 소프트맥스와 값의 곱까지 끝내는 구현입니다. 표를 쓰고 읽는 시간이 줄어듭니다.',

  // moe.md
  'MoE': 'MoE(엠오이, mixture of experts): Transformer block의 FFN을 여러 벌의 expert로 바꾸고, router가 token마다 점수가 높은 k개만 계산하는 구조입니다. 전체 파라미터는 큰데 token 하나가 쓰는 것은 일부입니다.',
  'expert': 'expert(엑스퍼트): MoE에서 FFN 한 벌입니다. token마다 몇 벌만 계산하고 나머지는 이번 token에서 쓰지 않지만 메모리에는 올려 둡니다. "수학 담당"처럼 분야가 정해지는 것이 아니라 학습 중에 정해집니다.',
  'router (MoE)': 'router(라우터): MoE에서 token마다 expert 점수를 매겨 상위 k개를 고르는 작은 층입니다. 고른 점수만 softmax에 넣어 비율을 만들고 expert 출력을 그 비율대로 더합니다.',
  'dense': 'dense(덴스): expert를 나누지 않고 token마다 모든 파라미터를 쓰는 일반 구조입니다. 파라미터를 늘리면 token당 계산도 같이 늘어납니다.',
  'active': 'active(액티브): MoE에서 token 하나가 계산에 쓰는 파라미터입니다. 전체 파라미터(total)와 달라서 메모리는 total을, 계산량은 active를 따릅니다. 235B-A22B는 total 235B에 active 22B입니다.',
  'load-balancing loss': 'load-balancing loss(로드 밸런싱 로스): router가 몇 expert만 고르지 않게 학습 오차에 더하는 보조 손실입니다. token이 한쪽으로 쏠릴수록 커집니다.',
  'capacity factor': 'capacity factor(캐퍼시티 팩터): 학습 때 expert 하나가 받을 token 수의 상한입니다. 상한을 넘은 token은 그 expert를 건너뜁니다.',
  'shared expert': 'shared expert(셰어드 엑스퍼트): 모든 token이 항상 쓰는 expert입니다. DeepSeek-V3는 shared expert 1개와 256개 중 8개를 고르는 expert를 함께 씁니다.',

  // reasoning-models.md
  '추론 모델': '추론 모델(reasoning model): 최종 답을 내기 전에 긴 생각 token을 먼저 만들도록 학습한 LLM입니다. 모델을 키우는 대신 답할 때 쓰는 계산량을 늘려서, 비용과 시간이 생각 token 수만큼 늘어납니다.',
  'reasoning token': 'reasoning token(리즈닝 토큰, thinking token): 모델이 답을 내기 전에 풀이를 글로 적어 둔 token입니다. 화면에 보이지 않아도 출력 token으로 과금되고 시간을 씁니다.',
  'test-time compute': 'test-time compute(테스트 타임 컴퓨트): 학습이 아니라 답할 때 쓰는 계산량입니다. 모델을 키우는 대신 이것을 늘려 어려운 문제의 정확도를 높입니다.',
  'chain-of-thought': 'chain-of-thought(체인 오브 쏘트): "단계별로 풀어 주세요"처럼 prompt로 풀이를 쓰게 유도하는 방법입니다. 풀이는 쓰게 되지만 모델이 풀이를 길게 쓰고 되짚도록 학습된 것은 아닙니다.',
  'hybrid reasoning': 'hybrid reasoning(하이브리드 리즈닝): 한 모델이 일반 응답과 긴 생각을 모두 하는 방식입니다. 생각의 길이는 effort나 budget으로 조절합니다.',
  'effort': 'effort(에포트): 모델이 생각을 얼마나 하게 할지의 수준입니다.',
  'budget': 'budget(버짓): 생각 token의 상한입니다. 낮게 두고 올려 가며 점수를 비교합니다.',
  'interleaved thinking': 'interleaved thinking(인터리브드 씽킹): 도구 결과를 받을 때마다 다시 생각하고 다음 행동을 정하게 하는 방식입니다. 계획을 고치기 쉽지만 단계마다 생각 token이 붙어 루프 전체 비용이 커집니다.',
  'self-consistency': 'self-consistency(셀프 컨시스턴시): 같은 질문에 답을 여러 번 뽑아 가장 많이 나온 답을 고르는 방법입니다. 한 번에 맞힐 확률이 0.6이면 세 번 다수결의 정확도는 0.648이고 token은 세 배입니다.',
  'overthinking': 'overthinking(오버씽킹): 쉬운 문제에서 생각이 불필요하게 길어지는 현상입니다. 그래서 생각 길이의 상한이 필요합니다.',

  // sparse-attention.md
  '희소 어텐션': '희소 어텐션(sparse attention): 각 token이 과거 token을 전부 읽지 않고 일부만 골라 읽는 어텐션입니다. 128,000 token에서 token당 점수 칸이 128,000개에서 2,048개로 줄 수 있습니다. 읽기는 줄어도 KV cache 저장은 그대로입니다.',
  'DSA': 'DSA(디에스에이, DeepSeek Sparse Attention): 가벼운 계산(indexer)이 읽을 token을 고르고 본 어텐션은 고른 k개에만 하는 희소 어텐션입니다. 본 어텐션 비용은 줄지만 indexer가 모든 과거 token을 훑는 비용은 남습니다.',
  'indexer': 'indexer(인덱서): DSA에서 지금 token이 과거 token마다 점수를 매겨 읽을 후보의 순위를 정하는 가벼운 부품입니다. 순위용이라 점수가 본 어텐션의 비율로 쓰이지 않고, 길이가 길어질수록 남은 비용의 대부분을 차지합니다.',
  'top-k': 'top-k(탑 케이): 점수가 높은 순서로 k개만 남기는 방식입니다. 생성에서는 비율이 큰 token k개 안에서만 뽑고, 검색에서는 점수가 높은 청크 k개만 prompt에 넣습니다.',

  // speculative-drafters.md
  'drafter': 'drafter(드래프터): speculative decoding에서 token을 먼저 제안하는 쪽입니다. 그 token을 검증하는 큰 모델은 target이라 부릅니다. 별도의 작은 모델일 수도, target의 중간 계산을 받는 가벼운 모듈일 수도 있습니다.',
  'acceptance': 'acceptance(억셉턴스): speculative decoding에서 큰 모델이 제안된 token 하나를 받아들일 확률입니다(α로 씁니다). 낮으면 제안이 금방 거절되어 이득이 사라집니다.',
  '수용 길이': '수용 길이(τ): 검증 step 한 번에서 얻는 token 수의 평균입니다. 받아들여진 제안에, 거절된 자리에서 큰 모델이 뽑은 token(전부 통과하면 덧붙이는 보너스 token)을 더해 세므로 1 이상 제안 개수+1 이하입니다.',
  'EAGLE': 'EAGLE(이글): target의 마지막에서 두 번째 층 출력과 한 칸 앞선 token의 embedding을 입력으로 받는 가벼운 drafter입니다. FC 층 하나와 decoder 층 하나만 있고 제안은 여전히 하나씩 이어서 만듭니다.',
  'MTP': 'MTP(엠티피, multi-token prediction): 학습 때 다음 token뿐 아니라 그 뒤 token도 예측하는 모듈을 본체에 붙이는 방법입니다. 추론 때는 버리거나 speculative decoding의 drafter로 재사용합니다.',
  'block-parallel': 'block-parallel drafter(블록 패럴렐 드래프터): 모델을 한 번 돌려 제안 k칸을 동시에 채우는 drafter입니다. draft 시간이 짧아지지만 뒤 칸은 앞 칸의 결과를 보지 못한 채 맞혀야 합니다.',
  'KV injection': 'KV injection(케이브이 인젝션): target의 중간 계산 결과를 변환해 drafter 모든 층의 key와 value로 넣고 drafter의 cache에 쌓는 방식입니다. drafter에도 token마다 cache가 생겨서 동시에 받을 수 있는 요청이 줄어듭니다.',

  // pytorch-new-concepts.md
  'kernel (GPU)': 'kernel(커널): GPU에서 도는 함수 하나입니다. 입력을 GPU 메모리에서 읽고 결과를 메모리에 씁니다. 연산마다 따로 돌면 중간 결과가 메모리를 오가는 낭비가 생깁니다.',
  'torch.compile': 'torch.compile(토치 컴파일): 파이썬 코드에서 PyTorch 연산을 잡아 이어진 연산을 kernel 하나로 묶는 기능입니다. 중간 결과를 메모리에 썼다가 다시 읽는 왕복이 사라지고 계산 횟수는 그대로입니다.',
  'graph break': 'graph break(그래프 브레이크): torch.compile이 지원하지 않는 파이썬 코드를 만나 연산 묶기가 거기서 끊기는 일입니다.',
  'Triton': 'Triton(트리톤): GPU kernel을 파이썬으로 쓰는 언어입니다. torch.compile은 GPU용으로 Triton 코드를 만듭니다.',
  'FlexAttention': 'FlexAttention(플렉스 어텐션): 어텐션에서 가릴 칸의 규칙을 파이썬 함수로 쓰면 torch.compile이 그 규칙이 들어간 어텐션 kernel을 만들어 주는 PyTorch 기능입니다. 통째로 빈 block은 건너뜁니다.',
  'Helion': 'Helion(헬리온): PyTorch 연산을 tile(작은 조각) 단위로 쓰면 컴파일러가 Triton 코드로 바꿔 주는 파이썬 내장 언어입니다. 조각 크기 같은 설정은 첫 실행 때 후보를 돌려 보고 가장 빠른 것을 고릅니다.',
  'float8': 'float8(플로트에이트): 수 하나를 1바이트로 저장하는 형식입니다. bfloat16의 절반이라 8B 모델의 가중치가 16GB에서 8GB가 됩니다. 값의 범위가 좁아 텐서마다 눈금(scale)을 하나 둡니다.',
  'nn.LinearCrossEntropyLoss': 'nn.LinearCrossEntropyLoss: vocabulary 전체의 점수(logits)를 만드는 단계와 손실 계산을 한 모듈로 합치고, vocabulary 축을 조각으로 나눠 처리합니다. 학습에서 GPU 메모리 최대치가 최대 약 4배 줄며, 추론에는 해당하지 않습니다.',
  'FSDP2': 'FSDP2(에프에스디피투): 파라미터마다 첫 번째 차원을 따라 GPU들이 조각으로 나눠 갖는 PyTorch의 FSDP입니다. 층을 계산하기 직전에 all-gather로 그 층만 모았다가 쓰고 버립니다.',
  'DTensor': 'DTensor(디텐서): 어떻게 나뉘었는지를 아는 텐서입니다. FSDP2에서 GPU들에 나뉜 조각이 이것입니다.',
  'Monarch': 'Monarch(모나크): 스크립트 하나가 전체 GPU를 mesh(GPU와 프로세스를 배열처럼 묶은 것)로 다루게 하는 PyTorch의 분산 도구입니다. 생성, 보상 계산, 학습이 얽힌 RL 후처리 학습 같은 작업을 짜기 위해 나왔습니다.',
};
