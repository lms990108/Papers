// 2단계(본문 감싸기) 중 inference 묶음이 새로 더한 용어. 나중에 분야 파일로 합친다.
export default {
  'logits': 'logits(로짓): 모델이 마지막에 내는, 아직 확률이 아닌 점수입니다. 다음 token을 고를 때는 vocabulary의 token마다 하나씩 나오고, 음수도 있으며 소프트맥스를 거쳐야 합이 1인 확률이 됩니다.',
  'system prompt': 'system prompt(시스템 프롬프트): 대화 맨 앞에 고정으로 붙는 지시문입니다. 요청마다 똑같아서 prompt caching으로 재사용하기 좋은 구간입니다.',
  'forward': 'forward(포워드): 입력을 모델에 넣어 출력까지 한 번 계산하는 일입니다. 제안 token 5개를 하나씩 만들면 forward가 5번 듭니다.',
  'PCIe': 'PCIe(피씨아이이): CPU와 GPU 같은 장치를 잇는 범용 연결 통로입니다. GPU끼리 잇는 NVLink보다 느립니다.',
  'NVLink': 'NVLink(엔브이링크): GPU끼리 데이터를 주고받는 NVIDIA의 전용 고속 연결입니다. PCIe보다 훨씬 빠릅니다.',
  '로드밸런서': '로드밸런서(load balancer): 들어오는 요청을 여러 서버에 나눠 보내는 장치입니다.',
  '라운드로빈': '라운드로빈(round-robin): 요청을 1번 서버, 2번 서버, 3번 서버 순서로 돌아가며 보내는 분배 방식입니다. 같은 세션의 요청도 서버를 옮겨 다니게 됩니다.',
};
