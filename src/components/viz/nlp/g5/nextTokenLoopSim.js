// 다음 token 반복 루프용 장난감 모델. 사전은 5칸이고 점수는 round마다 고정이다(설명용).
// round 1: 입력 "오늘", round 2: 입력 "오늘 날씨"(본문의 날씨 자리 점수), round 3: 입력 "오늘 날씨 좋다".
export const VOCAB = ['오늘', '날씨', '좋다', '나쁘다', '<끝>'];
export const ROUNDS = [
  {scores: [0, 1, 0, 0, -10], u: 0.4},
  {scores: [0, 0, 2, 0, -10], u: 0.55},
  {scores: [0, 0, 0, 0, 3], u: 0.62},
];
export const PROMPT = '오늘';
export const TEMPS = [0.5, 1, 2];

export function softmax(scores, T) {
  const e = scores.map((v) => Math.exp(v / T));
  const z = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / z);
}

// 누적 비율 구간에서 u가 걸치는 칸을 고른다.
export function pickIndex(p, u) {
  let acc = 0;
  for (let i = 0; i < p.length; i += 1) {
    acc += p[i];
    if (u < acc) return i;
  }
  return p.length - 1;
}

export function simulate(T) {
  return ROUNDS.map((r) => {
    const p = softmax(r.scores, T);
    return {p, pick: pickIndex(p, r.u)};
  });
}
