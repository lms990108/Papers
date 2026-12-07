import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// "실패하는 테스트를 고쳐 줘"처럼 다음 행동이 앞 행동의 결과에 달린 일을 보여 주는 정적 상황 그림.
// 위: prompt에 자료를 미리 붙여 한 번만 부르면 어느 파일을 붙일지 몰라 막힌다. 아래: 결과를 보고 다음 행동을 고르는 흐름(에이전트).
// 색: 모델이 고른 행동은 파랑(--va), 도구가 돌려준 결과는 주황(--vb), 끝은 초록(--vok), 막힘은 빨강(--vbad).
// 좌표: viewBox 460 x 484. 위 패널 y 0~118, 구분선 y 134, 아래 패널 y 154부터(행 5개, 줄 간격 64).

const W = 460;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const MONO = {fontFamily: 'var(--ifm-font-family-monospace)'};

// 위 패널
const A_HEAD_Y = 16;
const A_Y = 30;
const A_H = 62;
const A_NOTE_Y = 110;

// 아래 패널
const DIV_Y = 134;
const B_HEAD_Y = 154;
const LEG_Y = 172;
const ROW0 = 188;
const ROW_H = 34;
const ROW_STEP = 64;
const ACT_X = 36;
const ACT_W = 176;
const RES_X = 232;
const RES_W = 214;
const RIGHT = 446;

const STEPS = [
  {
    act: 'run_tests()',
    res: '1개 실패, parser.py 42번째 줄',
    link: '어느 파일인지 이제 앎',
    tipAct: '테스트를 돌리는 도구를 부르는 행동입니다. 처음에는 어느 파일이 문제인지 모르니 이것부터 고릅니다.',
    tipRes: '테스트 결과입니다. 12개 중 1개가 실패했고 parser.py 42번째 줄에서 났다고 알려 줍니다. 이 결과를 봐야 어느 파일을 열지 정할 수 있습니다.',
    tipLink: '앞 결과에 파일 이름이 있어서 다음 행동(그 파일 열기)을 고를 수 있습니다.',
  },
  {
    act: 'read_file("parser.py")',
    res: 'parser.py 전체 내용',
    link: '어디를 고칠지 이제 앎',
    tipAct: '앞 결과가 알려 준 parser.py를 여는 행동입니다. 결과를 보기 전에는 이 파일 이름을 알 수 없었습니다.',
    tipRes: '파일 내용입니다. 이 코드를 읽어야 42번째 줄 근처에서 무엇을 고칠지 정할 수 있습니다.',
    tipLink: '파일 내용을 읽은 뒤에야 어디를 어떻게 고칠지 정할 수 있습니다.',
  },
  {
    act: 'edit_file("parser.py")',
    res: '수정 완료',
    link: '고쳤는지는 돌려 봐야 앎',
    tipAct: '읽은 코드를 바탕으로 파일을 고치는 행동입니다.',
    tipRes: '파일이 저장되었다는 결과입니다. 고친 내용이 맞는지는 아직 모릅니다.',
    tipLink: '수정이 끝났어도 맞게 고쳤는지는 테스트를 다시 돌려 봐야 압니다.',
  },
  {
    act: 'run_tests()',
    res: '12개 모두 통과',
    link: '통과했으니 더 할 일이 없음',
    tipAct: '고친 뒤 같은 도구를 한 번 더 부르는 행동입니다. 같은 행동이라도 결과에 따라 다시 고르는 것입니다.',
    tipRes: '12개 테스트가 모두 통과했다는 결과입니다. 이제 끝내도 됩니다.',
    tipLink: '모든 테스트가 통과했으니 더 부를 도구가 없다고 판단합니다.',
  },
];

const TIP_HEAD_A = '미리 붙여 둔 자료로 모델을 한 번만 부르는 방법입니다. 필요한 자료가 처음부터 정해져 있는 일에는 이것으로 충분합니다.';
const TIP_PROMPT = 'prompt는 모델에게 보내는 입력 글입니다. 요청 한 줄과 미리 붙여 둔 자료가 들어갑니다. 이 일은 어느 파일이 실패하는지 몰라서 붙일 자료를 정할 수 없습니다.';
const TIP_MODEL = 'LLM입니다. 받은 글을 읽고 답 글을 한 번 출력합니다.';
const TIP_ANSWER = '자료가 없어서 모델은 어느 파일이 문제인지 추측하거나, 파일을 알려 달라고 되묻는 것밖에 할 수 없습니다.';
const TIP_NOTE_A = '테스트를 실제로 돌려 봐야 실패한 파일을 알 수 있습니다. 그 결과가 있어야 붙일 자료가 정해지는데, 한 번만 부르는 방법에서는 그 결과를 볼 수 없습니다.';
const TIP_HEAD_B = '앞 행동의 결과를 보고 다음 행동을 고르는 일을 반복하는 방법입니다. 이 반복이 에이전트입니다.';
const TIP_LEG_ACT = '모델이 고른 행동입니다. 모델이 도구 이름과 인자를 글로 출력하면 실행은 코드가 합니다.';
const TIP_LEG_RES = '도구를 실행한 결과입니다. 다음 행동을 고를 근거가 됩니다.';
const TIP_LEG_END = '도구 호출 없이 답을 출력하면 반복이 끝납니다.';
const tipBadge = (n) => `${n}번째 행동입니다. 앞 단계의 결과를 본 뒤에야 이 행동을 정할 수 있었습니다.`;
const TIP_FINAL = '모델이 도구를 더 부르지 않고 사용자에게 답을 출력합니다. 도구 호출이 없으면 반복이 끝납니다.';

function Pill({x, y, w, h = ROW_H, fill, stroke, sw = 1.5, tip, children}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      {children}
    </g>
  );
}

export default function AgentsDependentSteps() {
  const {tipProps, tipLayer} = useSvgTip();
  const aMid = A_Y + A_H / 2;

  return (
    <Viz
      title="결과를 봐야 다음 행동이 정해지는 일"
      caption="위: 자료를 prompt에 미리 붙여 한 번만 부르면, 어느 파일을 붙일지 테스트를 돌려 보기 전에는 알 수 없어서 막힙니다. 아래: 행동을 하나 고르고, 그 결과를 보고 다음 행동을 고르는 일을 답이 나올 때까지 반복합니다. 도구 이름과 결과는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} 484`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 실패하는 테스트를 고쳐 줘라는 요청에 자료를 미리 붙여 모델을 한 번만 부르는 모습으로, 어느 파일이 실패하는지 몰라 붙일 자료를 정할 수 없고 모델은 추측하거나 되묻는 답만 낸다. 아래 그림은 테스트 실행, parser.py 열기, 수정, 테스트 재실행의 네 행동을 차례로 하는 모습으로, 각 행동의 결과를 보고 다음 행동을 고르며 12개가 모두 통과하면 답을 출력하고 끝난다."
        >
          <defs>
            <marker id="adsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 자료를 미리 붙이고 한 번만 부르기 ---------- */}
          <g {...tipProps(TIP_HEAD_A)}>
            <text x={14} y={A_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
              자료를 미리 붙이고 한 번만 부르기
            </text>
            <TipMark x={14} y={A_HEAD_Y} text="자료를 미리 붙이고 한 번만 부르기" bold anchor="start" />
          </g>

          <Pill x={14} y={A_Y} w={190} h={A_H} fill={SURF} stroke={LINE} tip={tipProps(TIP_PROMPT)}>
            <text x={24} y={A_Y + 18} className={s.ts} style={{fontWeight: 700}}>
              prompt
            </text>
            <TipMark x={24} y={A_Y + 18} text="prompt" size={11.5} bold anchor="start" />
            <text x={24} y={A_Y + 36} className={s.t} style={{fontSize: 12.5}}>
              실패하는 테스트를 고쳐 줘
            </text>
            <text x={24} y={A_Y + 53} className={s.ts}>
              + 미리 붙일 자료:
            </text>
            <text x={112} y={A_Y + 53} className={s.t} style={{fill: BAD, fontWeight: 700}}>
              ???
            </text>
          </Pill>

          <line x1={206} y1={aMid} x2={228} y2={aMid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#adsArrow)" />
          <Pill x={230} y={aMid - 17} w={56} h={34} fill={tint(CA, 14)} stroke={CA} tip={tipProps(TIP_MODEL)}>
            <text x={258} y={aMid + 5} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              모델
            </text>
            <TipMark x={258} y={aMid + 5} text="모델" bold />
          </Pill>
          <line x1={288} y1={aMid} x2={310} y2={aMid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#adsArrow)" />

          <Pill x={312} y={A_Y} w={134} h={A_H} fill={tint(BAD, 10)} stroke={BAD} tip={tipProps(TIP_ANSWER)}>
            <text x={322} y={A_Y + 18} className={s.ts} style={{fontWeight: 700, fill: BAD}}>
              답
            </text>
            <text x={322} y={A_Y + 37} className={s.ts}>
              고칠 파일을 몰라
            </text>
            <text x={322} y={A_Y + 52} className={s.ts}>
              추측하거나 되묻기
            </text>
            <TipMark x={322} y={A_Y + 52} text="추측하거나 되묻기" size={11.5} anchor="start" />
          </Pill>

          <g {...tipProps(TIP_NOTE_A)}>
            <rect x={14} y={A_NOTE_Y - 12} width={432} height={32} fill="none" pointerEvents="all" />
            <text x={W / 2} y={A_NOTE_Y} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 700}}>
              어느 파일을 붙일지는 테스트를 돌려 봐야 알 수 있습니다.
            </text>
            <text x={W / 2} y={A_NOTE_Y + 15} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 700}}>
              그래서 처음 prompt에는 자료를 정해 둘 수 없습니다.
            </text>
            <TipMark x={W / 2} y={A_NOTE_Y + 15} text="그래서 처음 prompt에는 자료를 정해 둘 수 없습니다." size={11.5} bold dy={2.5} />
          </g>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 결과를 보고 다음 행동 고르기 ---------- */}
          <g {...tipProps(TIP_HEAD_B)}>
            <text x={14} y={B_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
              결과를 보고 다음 행동 고르기 (에이전트)
            </text>
            <TipMark x={14} y={B_HEAD_Y} text="결과를 보고 다음 행동 고르기 (에이전트)" bold anchor="start" />
          </g>

          {/* 범례 */}
          <g {...tipProps(TIP_LEG_ACT)}>
            <rect x={14} y={LEG_Y} width={10} height={10} rx={2} fill={CA} />
            <text x={29} y={LEG_Y + 9} className={s.ts}>
              모델이 고른 행동
            </text>
            <TipMark x={29} y={LEG_Y + 9} text="모델이 고른 행동" size={11.5} anchor="start" dy={2.5} />
          </g>
          <g {...tipProps(TIP_LEG_RES)}>
            <rect x={148} y={LEG_Y} width={10} height={10} rx={2} fill={CB} />
            <text x={163} y={LEG_Y + 9} className={s.ts}>
              도구가 돌려준 결과
            </text>
            <TipMark x={163} y={LEG_Y + 9} text="도구가 돌려준 결과" size={11.5} anchor="start" dy={2.5} />
          </g>
          <g {...tipProps(TIP_LEG_END)}>
            <rect x={296} y={LEG_Y} width={10} height={10} rx={2} fill={OK} />
            <text x={311} y={LEG_Y + 9} className={s.ts}>
              끝 (도구 호출 없음)
            </text>
            <TipMark x={311} y={LEG_Y + 9} text="끝 (도구 호출 없음)" size={11.5} anchor="start" dy={2.5} />
          </g>

          {STEPS.map((st, i) => {
            const y = ROW0 + i * ROW_STEP;
            const mid = y + ROW_H / 2;
            const yb = y + ROW_H;
            return (
              <g key={`step-${i}`}>
                {/* 행동 번호 */}
                <g {...tipProps(tipBadge(i + 1))}>
                  <circle cx={22} cy={mid} r={9} fill={SURF} stroke={CA} strokeWidth={1.5} pointerEvents="all" />
                  <text x={22} y={mid + 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>
                    {i + 1}
                  </text>
                </g>
                <Pill x={ACT_X} y={y} w={ACT_W} fill={tint(CA, 14)} stroke={CA} tip={tipProps(st.tipAct)}>
                  <text x={ACT_X + 10} y={mid + 4.2} className={s.t} style={{...MONO, fontSize: 11.5}}>
                    {st.act}
                  </text>
                </Pill>
                <line x1={ACT_X + ACT_W + 2} y1={mid} x2={RES_X - 2} y2={mid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#adsArrow)" />
                <Pill x={RES_X} y={y} w={RES_W} fill={tint(CB, 14)} stroke={CB} tip={tipProps(st.tipRes)}>
                  <text x={RES_X + 10} y={mid + 4.2} className={s.t} style={{fontSize: 12}}>
                    {st.res}
                  </text>
                </Pill>

                {/* 이 결과를 보고 다음 행동을 고른다 */}
                <g {...tipProps(st.tipLink)}>
                  <path
                    d={`M${RES_X + RES_W / 2} ${yb + 1} L${RES_X + RES_W / 2} ${yb + 19} L${ACT_X + ACT_W / 2} ${yb + 19} L${ACT_X + ACT_W / 2} ${yb + 29}`}
                    fill="none"
                    stroke={MUTED}
                    strokeWidth={1.5}
                    strokeLinejoin="round"
                    markerEnd="url(#adsArrow)"
                  />
                  <rect x={ACT_X + ACT_W / 2} y={yb + 1} width={RES_W / 2 + ACT_W / 2 + 8} height={28} fill="none" pointerEvents="all" />
                  <text x={(ACT_X + ACT_W / 2 + RES_X + RES_W / 2) / 2} y={yb + 12} textAnchor="middle" className={s.ts}>
                    {st.link}
                  </text>
                  <TipMark x={(ACT_X + ACT_W / 2 + RES_X + RES_W / 2) / 2} y={yb + 12} text={st.link} size={11.5} dy={2.5} />
                </g>
              </g>
            );
          })}

          {/* 마지막: 도구 호출 없이 답 */}
          {(() => {
            const y = ROW0 + STEPS.length * ROW_STEP;
            const mid = y + ROW_H / 2;
            return (
              <Pill x={ACT_X} y={y} w={RIGHT - ACT_X} fill={tint(OK, 14)} stroke={OK} tip={tipProps(TIP_FINAL)}>
                <text x={ACT_X + 10} y={mid + 4.2} className={s.t} style={{fontSize: 12.5}}>
                  답: &quot;고쳤고 테스트가 통과합니다&quot;
                </text>
                <text x={RIGHT - 10} y={mid + 4} textAnchor="end" className={s.ts} style={{fill: OK, fontWeight: 700}}>
                  도구 호출 없음 = 끝
                </text>
              </Pill>
            );
          })()}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
