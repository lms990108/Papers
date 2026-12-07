import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 앱 3개 x 도구 4개를 연동 코드로 직접 잇는 경우(위, 선 12개)와 MCP 규격을 사이에 두는 경우(아래, 선 7개)를 비교하는 정적 그림.
// 색: 앱마다 고정색(메신저 봇 파랑, IDE 보라, 문서 도우미 주황). 도구 쪽 선은 회색.
// 좌표: viewBox 460 x 466. 위 패널 y 0~230, 구분선 y 234, 아래 패널 y 240부터.

const W = 460;
const H = 466;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const APPS = ['메신저 봇', 'IDE 코딩 에이전트', '문서 도우미'];
const APP_COLOR = ['var(--va)', 'var(--vc)', 'var(--vb)'];
const TOOLS = ['메일', '캘린더', 'DB', '티켓 시스템'];

const BOX_H = 34;
const APP_X = 16; // 앱 상자 왼쪽
const APP_W = 128;
const TOOL_X = 316;
const TOOL_W = 128;
const APP_R = APP_X + APP_W; // 144
const TOOL_L = TOOL_X; // 316
const T_STEP = 42;
const A_STEP = 50;

// 위 패널
const P1_TITLE_Y = 18;
const P1_TOOL_Y0 = 40; // 첫 도구 상자 위쪽
const P1_COUNT_Y = 222;
const DIV_Y = 234;
// 아래 패널
const P2_TITLE_Y = 258;
const P2_TOOL_Y0 = 276;
const P2_COUNT_Y = 458;

const toolCy = (y0, j) => y0 + j * T_STEP + BOX_H / 2;
const appCy = (y0, i) => {
  const mid = (toolCy(y0, 0) + toolCy(y0, TOOLS.length - 1)) / 2;
  return mid + (i - 1) * A_STEP;
};

const BAR_X = 188;
const BAR_W = 84;

function Box({x, cy, w, label, sub, fill, stroke, tip, bold = false}) {
  const y = cy - BOX_H / 2;
  const ty = sub ? y + 15 : y + 21.5;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={BOX_H} rx={7} fill={fill} stroke={stroke} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + w / 2} y={ty} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 500}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={ty} text={label} bold={bold} dy={3} />
      {sub ? (
        <text x={x + w / 2} y={y + 29} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

export default function McpConnectionCount() {
  const {tipProps, tipLayer} = useSvgTip();
  const p1 = (j) => toolCy(P1_TOOL_Y0, j);
  const a1 = (i) => appCy(P1_TOOL_Y0, i);
  const p2 = (j) => toolCy(P2_TOOL_Y0, j);
  const a2 = (i) => appCy(P2_TOOL_Y0, i);
  const barTop = p2(0) - BOX_H / 2;
  const barBottom = p2(TOOLS.length - 1) + BOX_H / 2;
  const barMid = (barTop + barBottom) / 2;

  return (
    <Viz
      title="앱 3개와 도구 4개를 잇는 데 필요한 연결의 수"
      caption="위: 앱마다 도구마다 연동 코드를 따로 짜면 선이 3 × 4 = 12개입니다. 아래: 도구마다 서버를 하나씩, 앱마다 client를 하나씩 두고 사이를 MCP 규격 하나로 통일하면 선이 3 + 4 = 7개입니다. 앱과 도구 이름은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 메신저 봇, IDE 코딩 에이전트, 문서 도우미 세 앱이 메일, 캘린더, DB, 티켓 시스템 네 도구와 각각 직접 연결되어 선이 열두 개인 모습이다. 아래 그림은 세 앱의 client와 네 도구의 서버가 모두 MCP 규격 하나에 연결되어 선이 일곱 개인 모습이다."
        >
          {/* ---------- 위 패널: 직접 연동 ---------- */}
          <text x={CX} y={P1_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            앱마다 도구마다 연동 코드를 따로 짤 때
          </text>

          {APPS.map((app, i) =>
            TOOLS.map((tool, j) => {
              const x1 = APP_R;
              const y1 = a1(i);
              const x2 = TOOL_L;
              const y2 = p1(j);
              const tip = tipProps(`${app}에서 ${tool}을 쓰려고 따로 짠 연동 코드입니다. ${tool}의 API가 바뀌면 앱 3개에 있는 이 코드를 모두 고쳐야 합니다.`);
              return (
                <g key={`d-${i}-${j}`} {...tip}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={APP_COLOR[i]} strokeOpacity={0.75} strokeWidth={1.5} />
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={8} pointerEvents="stroke" />
                </g>
              );
            })
          )}
          {APPS.map((app, i) => (
            <Box
              key={`a1-${i}`}
              x={APP_X}
              cy={a1(i)}
              w={APP_W}
              label={app}
              fill={tint(APP_COLOR[i], 18)}
              stroke={APP_COLOR[i]}
              tip={tipProps(`${app}: 메일, 캘린더, DB, 티켓 시스템 네 곳의 도구를 모두 쓰는 앱입니다. 도구마다 연동 코드를 따로 짜야 해서 이 앱에서만 선이 4개 나갑니다.`)}
            />
          ))}
          {TOOLS.map((tool, j) => (
            <Box
              key={`t1-${j}`}
              x={TOOL_X}
              cy={p1(j)}
              w={TOOL_W}
              label={tool}
              fill={tint(MUTED, 10)}
              stroke={MUTED}
              tip={tipProps(`${tool}: 앱이 쓰려는 도구입니다. 이 도구에는 앱 3개가 각자 따로 연결되어 선이 3개 들어옵니다.`)}
            />
          ))}
          <g {...tipProps('앱 3개 × 도구 4개 = 12개입니다. 앱이 하나 늘면 도구 4개를 다시 붙여야 하므로 4개가 더 늘고, 도구가 하나 늘면 3개가 늘어납니다.')}>
            <rect x={CX - 100} y={P1_COUNT_Y - 14} width={200} height={20} fill="none" pointerEvents="all" />
            <text x={CX} y={P1_COUNT_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              연동 코드 3 × 4 = 12개
            </text>
            <TipMark x={CX} y={P1_COUNT_Y} text="연동 코드 3 × 4 = 12개" bold dy={3} />
          </g>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: MCP ---------- */}
          <text x={CX} y={P2_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            사이에 MCP 규격 하나를 둘 때
          </text>

          {APPS.map((app, i) => (
            <line key={`l-${i}`} x1={APP_R} y1={a2(i)} x2={BAR_X} y2={a2(i)} stroke={APP_COLOR[i]} strokeOpacity={0.85} strokeWidth={2} />
          ))}
          {TOOLS.map((tool, j) => (
            <line key={`r-${j}`} x1={BAR_X + BAR_W} y1={p2(j)} x2={TOOL_L} y2={p2(j)} stroke={MUTED} strokeOpacity={0.85} strokeWidth={2} />
          ))}

          <g
            {...tipProps(
              'MCP: 앱과 도구 서버가 주고받는 말의 규격입니다. 규격이 하나라서 새 앱은 client만, 새 도구는 서버만 만들면 기존 상대와 모두 연결됩니다.'
            )}
          >
            <rect x={BAR_X} y={barTop} width={BAR_W} height={barBottom - barTop} rx={10} fill={tint(BASE, 8)} stroke={BASE} strokeWidth={1.5} pointerEvents="all" />
            <text x={BAR_X + BAR_W / 2} y={barMid - 2} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 15}}>
              MCP
            </text>
            <TipMark x={BAR_X + BAR_W / 2} y={barMid - 2} text="MCP" size={15} bold dy={3} />
            <text x={BAR_X + BAR_W / 2} y={barMid + 16} textAnchor="middle" className={s.ts}>
              규격 하나
            </text>
          </g>

          {APPS.map((app, i) => (
            <Box
              key={`a2-${i}`}
              x={APP_X}
              cy={a2(i)}
              w={APP_W}
              label={app}
              sub="client 1개"
              fill={tint(APP_COLOR[i], 18)}
              stroke={APP_COLOR[i]}
              tip={tipProps(`${app}: 앱 안에 MCP client를 한 번만 구현합니다. client는 앱 쪽에서 MCP 규격대로 서버에 말을 거는 부분이고, 이것만 있으면 MCP 서버를 내놓은 도구는 모두 쓸 수 있습니다.`)}
            />
          ))}
          {TOOLS.map((tool, j) => (
            <Box
              key={`t2-${j}`}
              x={TOOL_X}
              cy={p2(j)}
              w={TOOL_W}
              label={tool}
              sub="서버 1개"
              fill={tint(MUTED, 10)}
              stroke={MUTED}
              tip={tipProps(`${tool}: 도구마다 MCP 서버를 하나씩 만듭니다. 서버는 도구를 MCP 규격에 맞는 모양으로 내놓는 프로그램이고, 한 번 만들면 MCP client가 있는 앱은 모두 씁니다.`)}
            />
          ))}
          <g {...tipProps('client 3개(앱마다 하나) + 서버 4개(도구마다 하나) = 7개입니다. 앱이 하나 늘면 client 1개, 도구가 하나 늘면 서버 1개만 더 만듭니다.')}>
            <rect x={CX - 110} y={P2_COUNT_Y - 14} width={220} height={20} fill="none" pointerEvents="all" />
            <text x={CX} y={P2_COUNT_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              client 3개 + 서버 4개 = 7개
            </text>
            <TipMark x={CX} y={P2_COUNT_Y} text="client 3개 + 서버 4개 = 7개" bold dy={3} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
