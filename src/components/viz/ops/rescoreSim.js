import {makePoints, mulberry32, d2} from '../annSim';

// rescoring 그림의 계산부. 점과 점마다의 양자화 오차는 고정 시드라 매번 같다.
// 양자화 거리 = 원래 거리 + 점마다 고정된 오차(-1~1) × 거칠기 값. 거칠기 값은 설명용이다.

export const N = 110;
export const K = 10;
export const NOISE = {8: 0.03, 4: 0.09, 1: 0.2};
const SEED = 8;

export const POINTS = makePoints(N, SEED);
export const QUERY = [0.5, 0.5];
const rng = mulberry32(SEED + 1000);
const UNIT_NOISE = POINTS.map(() => rng() * 2 - 1);
const DIST = POINTS.map((p) => Math.sqrt(d2(p, QUERY)));

const byDist = (arr) => (a, b) => arr[a] - arr[b];
const ALL = POINTS.map((_, i) => i);

// 정확한 거리 기준 상위 K개(정답)
export const TRUTH = ALL.slice().sort(byDist(DIST)).slice(0, K);
export const TRUTH_RADIUS = DIST[TRUTH[K - 1]];

export function simulate(bits, oversample, rescore) {
  const sigma = NOISE[bits];
  const noisy = DIST.map((d, i) => d + sigma * UNIT_NOISE[i]);
  const C = K * oversample;
  const order = ALL.slice().sort(byDist(noisy));
  const cand = order.slice(0, C);
  const candSet = new Set(cand);
  // rescoring을 켜면 후보를 원본 거리로 다시 정렬해 앞 K개, 끄면 양자화 순서의 앞 K개
  const returned = rescore ? cand.slice().sort(byDist(DIST)).slice(0, K) : cand.slice(0, K);
  const retSet = new Set(returned);
  const truthSet = new Set(TRUTH);
  const found = TRUTH.filter((i) => retSet.has(i));
  const lost = TRUTH.filter((i) => !candSet.has(i)); // 후보 밖
  const slipped = TRUTH.filter((i) => candSet.has(i) && !retSet.has(i)); // 후보 안인데 못 돌아옴
  return {C, candSet, retSet, truthSet, found, lost, slipped};
}
