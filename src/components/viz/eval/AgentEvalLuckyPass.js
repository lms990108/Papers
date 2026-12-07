import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';
import {BASE, SURF, LINE, MUTED, tint, Lab, Panel, ArrowDef} from './llmJudgeKit';

// 같은 "테스트 고치기" 작업에서 경로가 전혀 다른 두 실행이 마지막 테스트 통과만 보면 똑같이 통과로 채점되고(위),
// 틀렸을 때는 최종 답만으로 20단계 중 원인 단계를 알 수 없다는 점(아래)을 보여 주는 정적 상황 그림.
// 좌표: viewBox 460 x 446. 위 패널 y 10~330, 구분선 y 344, 아래 패널 y 360~436.

const W = 460;
const H = 446;
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CK = 'var(--vok)';
const CBAD = 'var(--vbad)';

const COL_X = [14, 236];
const COL_W = 210;
const HEAD_Y = 34;
const HEAD_H = 26;
const CHIP_X = 14; // 열 안쪽 여백
const CHIP_W = 182;
const CHIP_H = 26;
const CHIP_Y0 = 70;
const CHIP_STEP = 34;
const RES_Y = 262;
const RES_H = 34;

// kind: ok 정상, redo 되돌리기, bad 확인 없이 종료
const RUNS = [
  {
    head: '첫 번째 실행',
    headTip: '같은 작업을 처음 돌린 실행입니다. 파일을 열고 한 줄을 고친 뒤 테스트를 돌렸습니다.',
    chips: [
      {t: '파일 열기', kind: 'ok', tip: '고칠 파일을 엽니다.'},
      {t: '한 줄 고치기', kind: 'ok', tip: '실패 원인이 된 한 줄만 고칩니다.'},
      {t: '테스트 실행', kind: 'ok', tip: '고친 뒤 테스트를 돌려 통과하는지 확인합니다.'},
      {t: '종료', kind: 'ok', tip: '확인을 마치고 끝냅니다.'},
    ],
  },
  {
    head: '두 번째 실행',
    headTip: '같은 작업을 다시 돌린 실행입니다. 같은 수정을 여섯 번 되돌렸다 다시 하고 확인 없이 끝냈습니다.',
    chips: [
      {t: '수정', kind: 'ok', tip: '코드를 고칩니다.'},
      {t: '되돌리기', kind: 'redo', tip: '방금 한 수정을 되돌립니다.'},
      {t: '다시 수정', kind: 'ok', tip: '되돌린 수정을 똑같이 다시 합니다.'},
      {t: '되돌리기 반복 (여섯 번)', kind: 'redo', tip: '같은 수정을 여섯 번 되돌렸다 다시 했습니다. 이유 없이 되돌리기를 반복한 통과는 운이 좋았을 뿐일 수 있습니다.'},
      {t: '확인 없이 종료', kind: 'bad', tip: '테스트를 돌려 보지 않고 끝냈습니다. 검증 없이 끝난 통과입니다.'},
    ],
  },
];

const TIP_RES = '채점이 마지막에 테스트가 통과했는지만 봐서 두 실행 모두 통과로 기록됩니다. 경로는 점수에 들어가지 않습니다.';
const TIP_EQ = '두 실행의 점수가 같습니다. 하지만 믿을 수 있는 정도는 다릅니다.';
const TIP_LUCKY = '결과는 맞아도 경로가 나쁜 통과를 lucky pass라고 부릅니다. 두 번째 실행이 그런 경우이고 다음에는 실패할 수 있습니다.';

// 아래: 20단계
const N_STEP = 20;
const SQ = 14;
const SQ_GAP = 3;
const SQ_X0 = 18;
const SQ_Y = 380;
const SQ_END = SQ_X0 + N_STEP * SQ + (N_STEP - 1) * SQ_GAP;
const TIP_SQ = '에이전트가 거친 20단계입니다. 최종 답만 남기면 이 중 어느 단계가 틀렸는지, 앞 단계의 작은 오류가 뒤로 번졌는지 알 수 없습니다.';
const TIP_WRONG = '틀린 최종 답입니다. 이 답만 보고는 어느 단계가 원인인지 알 수 없습니다.';

const chipStyle = (kind) => {
  if (kind === 'redo') return {fill: tint(CB, 16), stroke: CB};
  if (kind === 'bad') return {fill: tint(CBAD, 12), stroke: CBAD};
  return {fill: tint(CK, 10), stroke: CK};
};

export default function AgentEvalLuckyPass() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="결과만 채점하면 구분되지 않는 두 실행"
      caption="위: 같은 작업을 두 번 돌렸더니 둘 다 마지막 테스트를 통과했지만, 두 번째는 같은 수정을 되돌렸다 다시 하다가 확인 없이 끝났습니다. 아래: 에이전트가 틀렸을 때 최종 답만 남기면 20단계 중 어느 단계가 원인인지 알 수 없습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 실패하는 테스트를 고치는 같은 작업의 두 실행이다. 첫 번째 실행은 파일 열기, 한 줄 고치기, 테스트 실행, 종료 순서로 진행했다. 두 번째 실행은 수정, 되돌리기, 다시 수정, 되돌리기를 여섯 번 반복, 확인 없이 종료 순서로 진행했다. 채점은 마지막에 테스트가 통과했는지만 봐서 둘 다 통과이고 점수가 같다. 아래쪽은 20단계 중 어느 단계가 틀렸는지 최종 오답만으로는 알 수 없음을 보여 준다."
        >
          <defs>
            <ArrowDef id="lpArrow" />
          </defs>

          <Lab x={W / 2} y={22} text="마지막에 테스트가 통과했는지만 채점할 때" bold />

          {RUNS.map((run, r) => {
            const cx = COL_X[r];
            const lastY = CHIP_Y0 + (run.chips.length - 1) * CHIP_STEP + CHIP_H;
            return (
              <g key={run.head}>
                <Panel x={cx} y={HEAD_Y} w={COL_W} h={HEAD_H} rx={6} fill="var(--ifm-color-emphasis-100)" stroke={LINE} sw={1} tip={tipProps(run.headTip)}>
                  <Lab x={cx + COL_W / 2} y={HEAD_Y + 18} text={run.head} bold tip={tipProps(run.headTip)} />
                </Panel>
                {run.chips.slice(1).map((c, i) => (
                  <line key={`cn-${i}`} x1={cx + CHIP_X + CHIP_W / 2} y1={CHIP_Y0 + i * CHIP_STEP + CHIP_H} x2={cx + CHIP_X + CHIP_W / 2} y2={CHIP_Y0 + (i + 1) * CHIP_STEP} stroke={MUTED} strokeWidth={1.5} />
                ))}
                {run.chips.map((c, i) => {
                  const st = chipStyle(c.kind);
                  const y = CHIP_Y0 + i * CHIP_STEP;
                  return (
                    <Panel key={`${r}-${i}`} x={cx + CHIP_X} y={y} w={CHIP_W} h={CHIP_H} rx={6} fill={st.fill} stroke={st.stroke} sw={c.kind === 'ok' ? 1 : 1.5} tip={tipProps(c.tip)}>
                      <Lab x={cx + CHIP_X + CHIP_W / 2} y={y + 18} text={c.t} />
                    </Panel>
                  );
                })}
                <line x1={cx + CHIP_X + CHIP_W / 2} y1={lastY + 1} x2={cx + CHIP_X + CHIP_W / 2} y2={RES_Y - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#lpArrow)" />
                <Panel x={cx + CHIP_X} y={RES_Y} w={CHIP_W} h={RES_H} rx={6} fill={tint(CK, 22)} stroke={CK} sw={2} tip={tipProps(TIP_RES)}>
                  <Lab x={cx + CHIP_X + CHIP_W / 2} y={RES_Y + 22} text="채점: 통과" bold />
                </Panel>
              </g>
            );
          })}

          <g {...tipProps(TIP_EQ)}>
            <rect x={COL_X[0] + COL_W} y={RES_Y} width={COL_X[1] - COL_X[0] - COL_W} height={RES_H} fill="transparent" pointerEvents="all" />
            <text x={W / 2} y={RES_Y + 23} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              =
            </text>
          </g>
          <Lab x={W / 2} y={RES_Y + RES_H + 28} text="점수는 같지만 두 번째는 운이 좋았을 수 있습니다 (lucky pass)" small tip={tipProps(TIP_LUCKY)} />

          <line x1={16} y1={344} x2={W - 16} y2={344} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 틀렸을 때 최종 답만 남기면 ---------- */}
          <Lab x={W / 2} y={366} text="틀렸을 때 최종 답만 남기면 (20단계)" bold />
          <g {...tipProps(TIP_SQ)}>
            {Array.from({length: N_STEP}).map((_, i) => (
              <rect key={`sq-${i}`} x={SQ_X0 + i * (SQ + SQ_GAP)} y={SQ_Y} width={SQ} height={22} rx={3} fill="var(--ifm-color-emphasis-100)" stroke={MUTED} strokeWidth={1} strokeDasharray="3 2" pointerEvents="all" />
            ))}
          </g>
          <line x1={SQ_END + 3} y1={SQ_Y + 11} x2={SQ_END + 17} y2={SQ_Y + 11} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#lpArrow)" />
          <Panel x={SQ_END + 20} y={SQ_Y} w={W - 12 - SQ_END - 20} h={22} rx={5} fill={tint(CBAD, 14)} stroke={CBAD} sw={2} tip={tipProps(TIP_WRONG)}>
            <Lab x={SQ_END + 20 + (W - 12 - SQ_END - 20) / 2} y={SQ_Y + 16} text="오답" bold />
          </Panel>
          <Lab x={SQ_X0} y={SQ_Y + 40} text="1단계" small anchor="start" />
          <Lab x={SQ_END} y={SQ_Y + 40} text="20단계" small anchor="end" />
          <Lab x={(SQ_X0 + SQ_END) / 2} y={SQ_Y + 40} text="원인은 어디? 알 수 없음" small fill={CB} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
