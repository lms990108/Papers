import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 모델에게 "JSON을 써 줘"라고 부탁하고 코드가 직접 파싱할 때(위)와, 같은 일을 API 규격이 맡을 때(아래)를 비교하는 정적 그림.
// 위: 같은 부탁에 모델이 쓴 글 세 가지와 파싱 결과. 아래: 직접 하면 생기는 문제 세 가지와 규격이 그것을 어떻게 옮겼는지.
// 색: 막힘은 빨강(--vbad), 해결은 초록(--vok). 특정 공급사의 필드 이름은 쓰지 않고 개념(도구 정의 칸, 호출 블록, 결과 블록)으로만 그린다.
// 좌표: viewBox 460 x 446. 위 패널 y 0~162, 구분선 y 176, 아래 패널 y 196부터(행 3개, 줄 간격 72).

const W = 460;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const MONO = {fontFamily: 'var(--ifm-font-family-monospace)'};

// 위 패널
const A_HEAD_Y = 16;
const A_SUB_Y = 33;
const A_ROW0 = 44;
const A_ROW_H = 32;
const A_ROW_STEP = 42;
const A_TXT_X = 14;
const A_TXT_W = 282;
const A_RES_X = 316;
const A_RES_W = 130;

// 아래 패널
const DIV_Y = 176;
const B_HEAD_Y = 198;
const B_COL_Y = 216;
const B_ROW0 = 226;
const B_ROW_H = 58;
const B_ROW_STEP = 72;
const L_X = 14;
const L_W = 196;
const R_X = 250;
const R_W = 196;

const SAMPLES = [
  {
    text: '{"user": "me"}',
    ok: true,
    verdict: '파싱 성공',
    tipText: '모델이 쓴 글이 JSON 모양 그대로 나온 경우입니다. 이 글은 코드가 바로 읽을 수 있습니다.',
    tipVerdict: '코드가 글을 JSON으로 읽는 데 성공했습니다. user가 me인 호출로 이어집니다.',
  },
  {
    text: '{"user": me}',
    ok: false,
    verdict: '따옴표가 빠져 실패',
    tipText: 'me에 따옴표가 빠진 글입니다. 사람 눈에는 뜻이 보이지만 JSON 규칙에는 어긋납니다.',
    tipVerdict: '글이 JSON 규칙에 맞지 않아 파싱 단계에서 예외가 납니다. 이 호출은 실행되지 않습니다.',
  },
  {
    text: '조회하겠습니다. {"user": "me"}',
    ok: false,
    verdict: '앞 문장이 붙어 실패',
    tipText: 'JSON 앞에 설명 문장이 붙은 글입니다. 글 전체를 JSON으로 읽으려 하면 첫 글자부터 막힙니다.',
    tipVerdict: '글 전체가 JSON이 아니라서 파싱 예외가 납니다. JSON 부분만 따로 찾아내는 코드를 직접 짜야 합니다.',
  },
];

const ROWS = [
  {
    lTitle: '① 형식이 가끔 어긋남',
    lLines: ['따옴표 누락, 앞 설명 문장을', '코드가 직접 걸러야 함'],
    rTitle: '응답의 호출 블록',
    rLines: ['도구 이름과 인자가 정해진', '칸에 나뉘어 담겨 옴'],
    tipL: '위 그림처럼 모델의 글이 JSON 규칙에서 가끔 벗어납니다. 벗어난 글을 가려내는 코드를 서비스마다 짜야 합니다.',
    tipR: '모델의 응답에 호출을 담는 블록이 따로 있습니다. 도구 이름과 JSON 인자가 글 속에서 찾아내는 것이 아니라 정해진 칸으로 옵니다.',
  },
  {
    lTitle: '② 모양을 서비스마다 정함',
    lLines: ['도구 목록을 prompt에 어떻게', '적고 결과를 어떻게 줄지'],
    rTitle: '도구 정의 칸, 결과 블록',
    rLines: ['도구 목록은 요청의 정해진 칸에', '결과는 결과 블록에 담아 돌려줌'],
    tipL: '도구 목록을 prompt에 어떤 문장으로 적을지, 결과를 어떤 모양으로 모델에게 돌려줄지를 서비스마다 새로 정해야 합니다.',
    tipR: '요청에는 도구 정의를 넣는 칸이 있고, 결과를 돌려줄 때 쓰는 블록도 규격에 있습니다. 서비스마다 새로 정하지 않아도 됩니다.',
  },
  {
    lTitle: '③ 호출과 결과의 짝',
    lLines: ['여러 개를 불렀을 때 어느 결과가', '어느 호출의 결과인지 맞춤'],
    rTitle: '호출 id로 짝을 맞춤',
    rLines: ['호출마다 id가 붙고 결과가', '같은 id를 달고 돌아옴'],
    tipL: '모델이 도구를 한 번에 여러 개 불렀을 때, 돌아온 결과가 어느 호출의 것인지 코드가 따로 기록하고 맞춰 봐야 합니다.',
    tipR: '호출 블록에 id가 붙고, 결과 블록이 같은 id를 달고 돌아옵니다. 어느 결과가 어느 호출의 것인지 id만 보면 압니다.',
  },
];

const TIP_HEAD_A = '모델에게 "조회가 필요하면 JSON을 써 줘"라고 부탁하고, 돌아온 글을 코드가 JSON으로 읽어 함수를 부르는 방법입니다.';
const TIP_SUB_A = '같은 부탁을 여러 번 하면 모델이 쓰는 글이 매번 똑같지는 않습니다. 아래 세 줄은 그 예입니다.';
const TIP_HEAD_B = '같은 일을 API 규격이 맡게 한 방법입니다. 요청과 응답에 정해진 칸과 블록이 있습니다.';
const TIP_COL_L = '모델에게 부탁하고 직접 파싱할 때 생기는 문제입니다.';
const TIP_COL_R = '같은 문제를 API 규격이 어떻게 옮겨 받는지입니다.';

function Card({x, y, w, h, fill, stroke, tip, children}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={1.5} pointerEvents="all" />
      {children}
    </g>
  );
}

export default function ToolCallingManualVsApi() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="JSON을 써 달라고 부탁할 때와 API 규격을 쓸 때"
      caption="위: 같은 부탁에도 모델이 쓰는 글이 매번 똑같지 않아, 코드가 직접 읽다 보면 가끔 실패합니다. 아래: 직접 하면 생기는 세 가지 문제를 API 규격이 요청의 칸과 응답의 블록으로 옮겨 받습니다. 모델이 쓴 글은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} 446`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 조회가 필요하면 JSON을 써 달라고 부탁했을 때 모델이 쓴 글 세 가지를 보여 준다. user가 me인 JSON은 파싱에 성공하고, me에 따옴표가 빠진 글과 JSON 앞에 설명 문장이 붙은 글은 파싱에 실패한다. 아래 그림은 직접 하면 생기는 세 문제와 규격이 해결하는 방식을 짝지어 보여 준다. 형식이 어긋나는 문제는 응답의 호출 블록이, 목록과 결과의 모양을 서비스마다 정하는 문제는 도구 정의 칸과 결과 블록이, 호출과 결과의 짝을 맞추는 문제는 호출 id가 해결한다."
        >
          <defs>
            <marker id="tcmArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 부탁하고 직접 파싱하기 ---------- */}
          <g {...tipProps(TIP_HEAD_A)}>
            <text x={14} y={A_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
              부탁하고 직접 파싱하기
            </text>
            <TipMark x={14} y={A_HEAD_Y} text="부탁하고 직접 파싱하기" bold anchor="start" />
          </g>
          <g {...tipProps(TIP_SUB_A)}>
            <text x={14} y={A_SUB_Y} className={s.ts}>
              같은 부탁에 모델이 쓴 글 → 코드가 JSON으로 읽은 결과
            </text>
            <TipMark x={14} y={A_SUB_Y} text="같은 부탁에 모델이 쓴 글 → 코드가 JSON으로 읽은 결과" size={11.5} anchor="start" dy={2.5} />
          </g>

          {SAMPLES.map((sm, i) => {
            const y = A_ROW0 + i * A_ROW_STEP;
            const mid = y + A_ROW_H / 2;
            const c = sm.ok ? OK : BAD;
            return (
              <g key={`sm-${i}`}>
                <Card x={A_TXT_X} y={y} w={A_TXT_W} h={A_ROW_H} fill={SURF} stroke={LINE} tip={tipProps(sm.tipText)}>
                  <text x={A_TXT_X + 10} y={mid + 4.2} className={s.t} style={{...MONO, fontSize: 12}}>
                    {sm.text}
                  </text>
                </Card>
                <line x1={A_TXT_X + A_TXT_W + 2} y1={mid} x2={A_RES_X - 2} y2={mid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#tcmArrow)" />
                <Card x={A_RES_X} y={y} w={A_RES_W} h={A_ROW_H} fill={tint(c, 12)} stroke={c} tip={tipProps(sm.tipVerdict)}>
                  <text x={A_RES_X + A_RES_W / 2} y={mid + 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: c}}>
                    {sm.verdict}
                  </text>
                </Card>
              </g>
            );
          })}

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 같은 일을 API 규격이 맡기 ---------- */}
          <g {...tipProps(TIP_HEAD_B)}>
            <text x={14} y={B_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
              같은 일을 API 규격이 맡기
            </text>
            <TipMark x={14} y={B_HEAD_Y} text="같은 일을 API 규격이 맡기" bold anchor="start" />
          </g>
          <g {...tipProps(TIP_COL_L)}>
            <text x={L_X + L_W / 2} y={B_COL_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BAD}}>
              직접 하면
            </text>
            <TipMark x={L_X + L_W / 2} y={B_COL_Y} text="직접 하면" size={11.5} bold dy={2.5} />
          </g>
          <g {...tipProps(TIP_COL_R)}>
            <text x={R_X + R_W / 2} y={B_COL_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: OK}}>
              규격에서는
            </text>
            <TipMark x={R_X + R_W / 2} y={B_COL_Y} text="규격에서는" size={11.5} bold dy={2.5} />
          </g>

          {ROWS.map((r, i) => {
            const y = B_ROW0 + i * B_ROW_STEP;
            const mid = y + B_ROW_H / 2;
            return (
              <g key={`row-${i}`}>
                <Card x={L_X} y={y} w={L_W} h={B_ROW_H} fill={tint(BAD, 8)} stroke={BAD} tip={tipProps(r.tipL)}>
                  <text x={L_X + 10} y={y + 19} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                    {r.lTitle}
                  </text>
                  {r.lLines.map((ln, j) => (
                    <text key={j} x={L_X + 10} y={y + 35 + j * 14} className={s.ts}>
                      {ln}
                    </text>
                  ))}
                </Card>
                <line x1={L_X + L_W + 2} y1={mid} x2={R_X - 2} y2={mid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#tcmArrow)" />
                <Card x={R_X} y={y} w={R_W} h={B_ROW_H} fill={tint(OK, 8)} stroke={OK} tip={tipProps(r.tipR)}>
                  <text x={R_X + 10} y={y + 19} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                    {r.rTitle}
                  </text>
                  {r.rLines.map((ln, j) => (
                    <text key={j} x={R_X + 10} y={y + 35 + j * 14} className={s.ts}>
                      {ln}
                    </text>
                  ))}
                </Card>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
