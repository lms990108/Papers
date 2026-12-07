import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';
import {BASE, SURF, LINE, MUTED, tint, Lab, Panel} from './llmJudgeKit';

// 5번 중 4번 성공한 기록에서 3번을 고르는 10가지를 모두 늘어놓고, 하나라도 성공(pass@3 = 1.0)과 모두 성공(pass^3 = 0.4)을 세는 정적 그림.
// 좌표: viewBox 460 x 454. 실행 5개 y 10~90, 조합 카드 y 128~216, 요약 y 232~296, k 표 y 326~436.

const W = 460;
const H = 454;
const CB = 'var(--vb)';
const CK = 'var(--vok)';
const CBAD = 'var(--vbad)';

const OK = [true, true, true, true, false]; // 실행 1~5의 성공 여부

// 위: 실행 5개
const RUN_CY = 56;
const RUN_R = 15;
const RUN_CX = OK.map((_, i) => 230 + (i - 2) * 58);

// 조합 카드: 성공만으로 이루어진 4가지를 먼저 놓는다
const COMBOS = [
  [1, 2, 3], [1, 2, 4], [1, 3, 4], [2, 3, 4], [1, 2, 5],
  [1, 3, 5], [1, 4, 5], [2, 3, 5], [2, 4, 5], [3, 4, 5],
];
const CARD_W = 76;
const CARD_H = 40;
const CARD_GAP = 8;
const CARD_X0 = (W - (5 * CARD_W + 4 * CARD_GAP)) / 2;
const CARD_Y = [128, 176];
const DOT_R = 9;

// 요약
const SUM_Y = 232;
const SUM_H = 66;
const SUM_W = 212;

// k 표
const TB_HEAD_Y = 336;
const TB_HEAD_H = 24;
const TB_ROW_Y0 = 364;
const TB_ROW_H = 26;
const TB_COL_X = [76, 160, 274];
const TB_COL_W = [80, 110, 110];
const TB_ROWS = [
  {k: '1', at: '0.8', hat: '0.8', tipAt: '1번만 고르면 성공이 4/5이므로 0.8입니다.', tipHat: '1번만 고르면 모두 성공은 한 번 성공과 같아서 0.8입니다.'},
  {k: '3', at: '1.0', hat: '0.4', tipAt: '3번을 어떻게 골라도 성공이 하나는 들어 있어 1.0입니다.', tipHat: '10가지 중 성공만으로 이루어진 4가지이므로 0.4입니다.'},
  {k: '5', at: '1.0', hat: '0', tipAt: '5번을 모두 고르면 성공 4번이 들어 있어 1.0입니다.', tipHat: '5번을 모두 고르면 실패 1번이 반드시 들어가 0입니다.'},
];

const TIP_RUN_OK = '성공한 실행입니다. 5번 중 4번이 성공했습니다(c = 4).';
const TIP_RUN_FAIL = '실패한 실행입니다. 5번 중 1번뿐입니다.';
const TIP_HEAD_RUN = '같은 작업을 5번 돌린 기록입니다. n은 돌린 횟수(5), c는 성공한 횟수(4)입니다.';
const TIP_HEAD_COMBO = '5번 중 3번을 고르는 경우의 수는 10가지입니다. 각 카드가 한 가지 경우이고 안의 숫자는 몇 번째 실행인지입니다.';
const TIP_CARD_ALL = '고른 3번이 모두 성공입니다. 이런 경우가 4가지입니다.';
const TIP_CARD_MIX = '고른 3번 중 5번째 실패가 섞여 있습니다. 성공이 하나는 있지만 모두 성공은 아닙니다.';
const TIP_AT = 'pass@3입니다. 고른 3번 중 하나라도 성공이면 센다는 뜻입니다. 10가지 모두 성공이 하나 이상 들어 있어 10/10 = 1.0입니다.';
const TIP_HAT = 'pass^3입니다. 고른 3번이 모두 성공일 때만 센다는 뜻입니다. 초록 테두리 4가지뿐이라 4/10 = 0.4입니다.';
const TIP_TBL_HEAD_K = 'k는 한 번에 고르는 횟수입니다. 고객 응대처럼 매번 맞아야 하는 서비스는 k번 연속 성공해야 하므로 pass^k를 봅니다.';
const TIP_TBL_HEAD_AT = 'k번 중 하나라도 성공할 확률입니다. k가 커질수록 오릅니다.';
const TIP_TBL_HEAD_HAT = 'k번이 모두 성공할 확률입니다. k가 커질수록 내려갑니다.';

export default function AgentEvalPassHatK() {
  const {tipProps, tipLayer} = useSvgTip();
  const comboRow = (i) => (i < 5 ? 0 : 1);
  const comboCol = (i) => i % 5;

  return (
    <Viz
      title="5번 중 4번 성공한 기록에서 pass@3과 pass^3 세기"
      caption="위: 같은 작업을 5번 돌려 4번 성공한 기록입니다. 가운데: 이 중 3번을 고르는 10가지이고, 초록 테두리는 고른 3번이 모두 성공인 경우입니다. 아래: 하나라도 성공(pass@k)과 모두 성공(pass^k)을 k를 바꿔 가며 센 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="같은 작업을 5번 돌려 1번부터 4번까지 성공하고 5번은 실패한 기록이다. 5번 중 3번을 고르는 10가지 경우를 보면 성공만으로 이루어진 경우가 4가지, 실패가 하나 섞인 경우가 6가지다. 하나라도 성공하는 경우는 10가지 모두라 pass@3은 1.0이고, 모두 성공하는 경우는 4가지라 pass^3은 0.4다. k가 1이면 두 값 모두 0.8, k가 3이면 1.0과 0.4, k가 5이면 1.0과 0이다."
        >
          <Lab x={W / 2} y={22} text="같은 작업을 5번 돌린 기록 (n = 5, 성공 c = 4)" bold tip={tipProps(TIP_HEAD_RUN)} />
          {OK.map((ok, i) => (
            <g key={`run-${i}`} {...tipProps(ok ? TIP_RUN_OK : TIP_RUN_FAIL)}>
              <circle cx={RUN_CX[i]} cy={RUN_CY} r={RUN_R} fill={tint(ok ? CK : CBAD, 22)} stroke={ok ? CK : CBAD} strokeWidth={2} />
              <text x={RUN_CX[i]} y={RUN_CY + 5} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {ok ? '✓' : '✗'}
              </text>
            </g>
          ))}
          {OK.map((ok, i) => (
            <Lab key={`rl-${i}`} x={RUN_CX[i]} y={RUN_CY + 32} text={`${i + 1}번째`} small />
          ))}

          <Lab x={W / 2} y={116} text="5번 중 3번을 고르는 10가지 (k = 3)" bold tip={tipProps(TIP_HEAD_COMBO)} />
          {COMBOS.map((c, i) => {
            const all = c.every((n) => OK[n - 1]);
            const x = CARD_X0 + comboCol(i) * (CARD_W + CARD_GAP);
            const y = CARD_Y[comboRow(i)];
            return (
              <Panel key={`cb-${i}`} x={x} y={y} w={CARD_W} h={CARD_H} rx={7} fill={all ? tint(CK, 12) : SURF} stroke={all ? CK : LINE} sw={all ? 2.5 : 1} tip={tipProps(all ? TIP_CARD_ALL : TIP_CARD_MIX)}>
                {c.map((n, j) => {
                  const cx = x + 15 + j * 23;
                  const ok = OK[n - 1];
                  return (
                    <g key={`dot-${n}`}>
                      <circle cx={cx} cy={y + CARD_H / 2} r={DOT_R} fill={ok ? CK : CBAD} />
                      <text x={cx} y={y + CARD_H / 2 + 4} textAnchor="middle" style={{fontSize: 11, fontWeight: 700, fill: '#fff'}}>
                        {n}
                      </text>
                    </g>
                  );
                })}
              </Panel>
            );
          })}

          {/* 요약 */}
          <Panel x={14} y={SUM_Y} w={SUM_W} h={SUM_H} rx={8} fill={SURF} stroke={LINE} sw={1.5} tip={tipProps(TIP_AT)}>
            <Lab x={14 + SUM_W / 2} y={SUM_Y + 22} text="하나라도 성공 (pass@3)" bold />
            <Lab x={14 + SUM_W / 2} y={SUM_Y + 42} text="10가지 모두 해당" small />
            <Lab x={14 + SUM_W / 2} y={SUM_Y + 58} text="10 ÷ 10 = 1.0" bold fill={CK} />
          </Panel>
          <Panel x={W - 14 - SUM_W} y={SUM_Y} w={SUM_W} h={SUM_H} rx={8} fill={SURF} stroke={CB} sw={2} tip={tipProps(TIP_HAT)}>
            <Lab x={W - 14 - SUM_W / 2} y={SUM_Y + 22} text="모두 성공 (pass^3)" bold />
            <Lab x={W - 14 - SUM_W / 2} y={SUM_Y + 42} text="초록 테두리 4가지만 해당" small />
            <Lab x={W - 14 - SUM_W / 2} y={SUM_Y + 58} text="4 ÷ 10 = 0.4" bold fill={CB} />
          </Panel>

          {/* k 표 */}
          <Lab x={W / 2} y={TB_HEAD_Y - 10} text="k를 바꾸면" bold />
          {[
            {t: 'k', tip: TIP_TBL_HEAD_K},
            {t: 'pass@k', tip: TIP_TBL_HEAD_AT},
            {t: 'pass^k', tip: TIP_TBL_HEAD_HAT},
          ].map((h, j) => (
            <Panel key={`th-${j}`} x={TB_COL_X[j]} y={TB_HEAD_Y} w={TB_COL_W[j] - 2} h={TB_HEAD_H} rx={5} fill="var(--ifm-color-emphasis-100)" stroke={LINE} sw={1} tip={tipProps(h.tip)}>
              <Lab x={TB_COL_X[j] + (TB_COL_W[j] - 2) / 2} y={TB_HEAD_Y + 17} text={h.t} bold tip={tipProps(h.tip)} />
            </Panel>
          ))}
          {TB_ROWS.map((r, i) => {
            const y = TB_ROW_Y0 + i * TB_ROW_H;
            const cells = [
              {t: r.k, tip: null},
              {t: r.at, tip: r.tipAt},
              {t: r.hat, tip: r.tipHat},
            ];
            return cells.map((c, j) => (
              <Panel key={`tc-${i}-${j}`} x={TB_COL_X[j]} y={y} w={TB_COL_W[j] - 2} h={TB_ROW_H - 2} rx={5} fill={j === 2 ? tint(CB, 8) : 'none'} stroke={LINE} sw={1} tip={c.tip ? tipProps(c.tip) : undefined}>
                <Lab x={TB_COL_X[j] + (TB_COL_W[j] - 2) / 2} y={y + 17} text={c.t} bold={j > 0 && r.k === '3'} />
              </Panel>
            ));
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
