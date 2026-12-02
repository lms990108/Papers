// ContextBudget 그림의 계산. 문서 "계산" 절의 표와 같은 값을 낸다(모두 설명용 가정).
//   시스템 prompt와 도구 정의 6,000 / 단계마다 모델 출력 500 + 도구 결과 3,000 / 한계 40,000
//   도구 결과 정리: 최근 3개만 원문, 나머지는 자리표시자 20 token
//   compaction: context가 30,000 이상이 되면 시스템 부분을 뺀 기록 전체를 요약 1,500 token으로 교체
//   누적 입력 token: 모델을 부를 때마다 그 시점의 context 전체를 다시 보낸 양(compaction 호출 포함)

export const SYS = 6000;
export const OUT = 500;
export const RES = 3000;
export const PH = 20;
export const SUMM = 1500;
export const LIMIT = 40000;
export const TRIG = 30000;
export const KEEP = 3;
export const STEPS = 12;

export const STEP_TEXT = [
  '테스트를 실행해 실패 로그를 읽습니다',
  '실패한 소스 파일을 엽니다',
  "설정 파일을 읽습니다. 결과에 '마이그레이션 파일은 수정하지 말 것'이라는 제약 문구가 있습니다(설명용 사례)",
  '관련 함수를 검색합니다',
  '다른 파일을 엽니다',
  '첫 수정을 적용합니다',
  '테스트를 다시 실행합니다',
  '새 실패 로그를 읽습니다',
  '파일을 다시 엽니다',
  '두 번째 수정을 적용합니다',
  '테스트를 다시 실행합니다',
  '최종 확인을 하고 끝냅니다',
];

const sum = (segs) => segs.reduce((a, x) => a + x.tokens, 0);
const num = (n) => n.toLocaleString('en-US');

// 기록(history)은 단계별 조각의 배열이다. 조각 kind: sys, chat, res, clr(자리표시자), old(요약 대상), sum(요약)
function stepSegs(k) {
  return [
    {kind: 'chat', tokens: OUT, step: k},
    {kind: 'res', tokens: RES, step: k},
  ];
}

export function buildFrames(mode) {
  const frames = [];
  let hist = [{kind: 'sys', tokens: SYS}];
  let cum = 0;
  let compacted = false;
  const push = (f) => frames.push({...f, segs: f.segs.map((x) => ({...x})), ctx: sum(f.segs), cum});
  push({label: '0', step: 0, segs: hist, over: false, note: `작업을 시작합니다. context는 시스템 prompt와 도구 정의 ${num(SYS)} token뿐입니다. 한계는 ${num(LIMIT)}입니다(설명용 값).`, lost: null});

  for (let k = 1; k <= STEPS; k += 1) {
    cum += sum(hist); // k번째 호출의 입력
    hist = hist.concat(stepSegs(k));
    if (mode === 'clear') {
      hist = hist.map((x) => (x.kind === 'res' && x.step <= k - KEEP ? {kind: 'clr', tokens: PH, step: x.step} : x));
    }
    const ctx = sum(hist);
    let note = `${k}단계: ${STEP_TEXT[k - 1]}. 모델 출력 ${OUT}과 도구 결과 ${num(RES)}가 붙어 context가 ${num(ctx)}입니다.`;
    let lost = null;

    if (mode === 'clear') {
      note = `${k}단계: ${STEP_TEXT[k - 1]}. 도구 결과 ${num(RES)}가 붙고 최근 ${KEEP}개를 뺀 이전 결과는 자리표시자(${PH} token)로 바뀌어 context가 ${num(ctx)}입니다.`;
      if (k >= 4) {
        lost = `단계 1~${k - KEEP}의 도구 결과 원문이 지워졌습니다. 필요하면 도구를 다시 불러 읽어야 합니다. 모델이 쓴 글(${OUT} token씩)은 남아 있습니다.`;
      }
      if (k === 6) {
        note += " 단계 3의 결과가 이번에 자리표시자로 바뀌어 '수정하지 말 것' 문구의 원문이 context에서 사라졌습니다.";
      }
      if (k === STEPS) {
        note = `${k}단계: ${STEP_TEXT[k - 1]}. 12단계를 마쳤고 context는 ${num(ctx)}로 한계 ${num(LIMIT)} 안에 있습니다. 누적 입력은 ${num(cum)} token입니다.`;
      }
    }

    if (mode === 'none') {
      if (ctx > LIMIT) {
        note = `${k}단계: ${STEP_TEXT[k - 1]}. context가 ${num(ctx)}가 되어 한계 ${num(LIMIT)}를 넘었습니다. 다음 호출은 입력이 한계보다 커서 보낼 수 없고 작업이 여기서 멈춥니다. 12단계 중 ${k}단계에서 끝입니다.`;
        lost = '잃은 내용은 없지만 작업이 끝나지 못했습니다.';
      }
    }

    if (mode === 'compact') {
      if (compacted) {
        lost = `단계 1~7의 기록 24,500 token이 요약 ${num(SUMM)}으로 바뀌었습니다. 설명용 사례로 요약문이 "설정 파일 확인, 테스트 2개 실패"까지만 적고 단계 3의 '마이그레이션 파일 수정 금지' 제약을 빠뜨렸다고 합시다. 이후 단계의 모델은 이 제약을 알 방법이 없습니다.`;
      }
      if (k === STEPS) {
        note = `${k}단계: ${STEP_TEXT[k - 1]}. 12단계를 마쳤고 context는 ${num(ctx)}입니다. 누적 입력은 요약 호출의 입력 ${num(30500)}을 포함해 ${num(cum)} token입니다.`;
      }
    }

    if (mode === 'compact' && !compacted && ctx >= TRIG) {
      // 요약 직전 장면: 시스템 부분을 뺀 기록 전체가 요약 대상(회색)이 된다.
      const pre = hist.map((x) => (x.kind === 'sys' ? x : {...x, kind: 'old'}));
      push({
        label: `${k}`,
        step: k,
        segs: pre,
        over: false,
        note: `${k}단계: ${STEP_TEXT[k - 1]}. context가 ${num(ctx)}가 되어 trigger ${num(TRIG)}를 넘었습니다. 시스템 부분을 뺀 기록 ${num(ctx - SYS)} token(점선 조각)을 요약하기로 합니다. 이 요약 호출의 입력도 ${num(ctx)} token입니다.`,
        lost: null,
      });
      cum += ctx; // 요약 호출의 입력
      hist = [{kind: 'sys', tokens: SYS}, {kind: 'sum', tokens: SUMM, step: 0}];
      compacted = true;
      lost = `단계 1~${k}의 기록 ${num(ctx - SYS)} token이 요약 ${num(SUMM)}으로 바뀌었습니다. 설명용 사례로 요약문이 "설정 파일 확인, 테스트 2개 실패"까지만 적고 단계 3의 '마이그레이션 파일 수정 금지' 제약을 빠뜨렸다고 합시다. 이후 단계의 모델은 이 제약을 알 방법이 없습니다.`;
      push({
        label: '요약',
        step: k,
        segs: hist,
        over: false,
        note: `요약 완료: 점선 조각이던 ${num(ctx - SYS)} token이 초록 ${num(SUMM)} token으로 바뀌어 context가 ${num(sum(hist))}입니다. 다음 호출부터 이 크기로 보냅니다.`,
        lost,
      });
      continue;
    }

    push({label: `${k}`, step: k, segs: hist, over: ctx > LIMIT, note, lost});
    if (mode === 'none' && ctx > LIMIT) break;
  }
  return frames;
}
