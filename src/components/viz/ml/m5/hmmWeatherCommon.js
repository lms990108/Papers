// HMM, 비터비, 전방 알고리즘 문서가 같은 날씨 예를 쓰므로 새 그림들이 함께 쓰는 색과 작은 도구.
// 상태 색: 맑음은 금색, 비는 파랑(--va). 선택 규칙의 색은 그림마다 따로 정한다.

export const SUN = '#d9a400';
export const RAIN = 'var(--va)';
export const BASE = 'var(--ifm-font-color-base)';
export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const MUTED = 'var(--ifm-color-emphasis-600)';

// 확률의 종류별 색: 시작 회색, 전이 보라, 방출 주황.
export const C_INIT = MUTED;
export const C_TRANS = 'var(--vc)';
export const C_EMIT = 'var(--vb)';

export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
export const stateColor = (st) => (st === 0 ? SUN : RAIN);
export const fp = (x) => String(+x.toPrecision(4));

// 조사: 마지막 글자의 받침으로 정한다(상태 이름은 모두 한글).
const hasFinal = (w) => {
  const c = w.charCodeAt(w.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
};
export const iga = (w) => (hasFinal(w) ? '이' : '가');
export const eul = (w) => (hasFinal(w) ? '을' : '를');
export const euro = (w) => {
  const c = w.charCodeAt(w.length - 1);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return '로';
  const f = (c - 0xac00) % 28;
  return f === 0 || f === 8 ? '로' : '으로';
};
