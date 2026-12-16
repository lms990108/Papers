import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// jsonpath 식의 각 부분이 kubectl get pods -o json 결과의 어디를 짚고, 출력의 어디가 되는지 같은 색으로 잇는 정적 그림.
// 식: {range .items[*]}{.metadata.name}{"\t"}{.spec.nodeName}{"\n"}{end}
// JSON은 필요한 칸만 남기고 줄인 것이다. 파드 이름과 노드는 설명을 위한 예다.
// 색: .items[*] 보라(--vc), .metadata.name 파랑(--va), .spec.nodeName 주황(--vb), 나머지 회색.
// 좌표: viewBox 460 x 376. 고정폭 글꼴 11px, 한 줄 15px.

const W = 460;
const H = 376;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const C_ITEMS = 'var(--vc)';
const C_NAME = 'var(--va)';
const C_NODE = 'var(--vb)';
const MONO = {fontFamily: 'var(--ifm-font-family-monospace)', fontSize: 11, whiteSpace: 'pre'};

const EXPR = [
  [['{range ', MUTED], ['.items[*]', C_ITEMS], ['}', MUTED]],
  [['{', MUTED], ['.metadata.name', C_NAME], ['}{"\\t"}{', MUTED], ['.spec.nodeName', C_NODE], ['}{"\\n"}{end}', MUTED]],
];

const POD1 = 'ingest-api-7c9d8b6f5d-x2k8q';
const POD2 = 'agent-api-5f6d7c8b9-k4m2p';
const JSON_LINES = [
  [['{', MUTED]],
  [['  "', MUTED], ['items', C_ITEMS], ['": [', MUTED]],
  [['    {', MUTED]],
  [['      "', MUTED], ['metadata', C_NAME], ['": {"', MUTED], ['name', C_NAME], ['": "', MUTED], [POD1, C_NAME], ['"},', MUTED]],
  [['      "', MUTED], ['spec', C_NODE], ['": {"', MUTED], ['nodeName', C_NODE], ['": "', MUTED], ['node-1', C_NODE], ['"},', MUTED]],
  [['      "status": {"phase": "Running"}', MUTED]],
  [['    },', MUTED]],
  [['    {', MUTED]],
  [['      "', MUTED], ['metadata', C_NAME], ['": {"', MUTED], ['name', C_NAME], ['": "', MUTED], [POD2, C_NAME], ['"},', MUTED]],
  [['      "', MUTED], ['spec', C_NODE], ['": {"', MUTED], ['nodeName', C_NODE], ['": "', MUTED], ['node-2', C_NODE], ['"},', MUTED]],
  [['      "status": {"phase": "Running"}', MUTED]],
  [['    }', MUTED]],
  [['  ]', MUTED]],
  [['}', MUTED]],
];

const EXPR_Y = 40;
const JSON_Y = 106;
const LH = 15;
const OUT_Y = 346;

function Line({x, y, parts, bold}) {
  return (
    <text x={x} y={y} xmlSpace="preserve" style={MONO}>
      {parts.map(([t, c], i) => (
        <tspan key={i} style={{fill: c, fontWeight: c === MUTED ? 400 : bold ? 700 : 600}}>
          {t}
        </tspan>
      ))}
    </text>
  );
}

export default function KubectlFluencyJsonpath() {
  const {tipProps, tipLayer} = useSvgTip();
  const jy = (i) => JSON_Y + i * LH;
  const bracketX = 420;

  return (
    <Viz
      title="jsonpath 식이 JSON의 어디를 짚고 무엇을 찍는가"
      caption="맨 위가 -o jsonpath에 준 식, 가운데가 kubectl -n rag get pods -o json이 돌려주는 JSON(필요한 칸만 남김), 맨 아래가 출력입니다. 같은 색끼리 이어 보면 됩니다. range가 items 배열의 원소마다 한 번씩 돌며 이름, 탭, 노드, 줄바꿈을 찍어 원소 하나가 출력 한 줄이 됩니다. 파드 이름과 노드는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="식 range .items[*] 안에서 .metadata.name, 탭, .spec.nodeName, 줄바꿈을 찍는다. JSON의 items 배열에는 파드 두 개가 있고 각 원소의 metadata.name과 spec.nodeName이 같은 색으로 표시되어 있다. 출력은 두 줄로, ingest-api 파드와 node-1, agent-api 파드와 node-2이다."
        >
          {/* 식 */}
          <text x={12} y={16} className={s.ts} style={{fontWeight: 700}}>
            식 (-o jsonpath)
          </text>
          <rect x={8} y={EXPR_Y - 14} width={W - 16} height={40} rx={6} fill={tint(BASE, 4)} stroke={LINE} />
          {EXPR.map((parts, i) => (
            <Line key={i} x={16} y={EXPR_Y + i * 17} parts={parts} bold />
          ))}
          <g {...tipProps('.items[*]: JSON 맨 위의 items 배열에서 모든 원소를 고릅니다. range … end로 감싸면 원소 하나씩 차례로 안쪽 식을 돌립니다.')}>
            <rect x={16 + 7 * 6.6} y={EXPR_Y - 12} width={9 * 6.6} height={15} fill="none" pointerEvents="all" />
          </g>
          <g {...tipProps('.metadata.name: 지금 도는 원소(파드 하나) 안에서 metadata 아래 name 값입니다. 앞의 점은 "지금 원소에서 시작"이라는 뜻입니다.')}>
            <rect x={16 + 1 * 6.6} y={EXPR_Y + 17 - 12} width={14 * 6.6} height={15} fill="none" pointerEvents="all" />
          </g>
          <g {...tipProps('.spec.nodeName: 스케줄러가 파드를 배정한 노드 이름입니다. 아직 배정되지 않은 Pending 파드면 빈칸으로 찍힙니다.')}>
            <rect x={16 + 24 * 6.6} y={EXPR_Y + 17 - 12} width={14 * 6.6} height={15} fill="none" pointerEvents="all" />
          </g>
          <g {...tipProps('{"\\t"}와 {"\\n"}: 큰따옴표 안의 글자를 그대로 찍습니다. 탭으로 칸을 띄우고 줄바꿈으로 원소마다 줄을 나눕니다. {end}는 range의 끝입니다.')}>
            <rect x={16 + 16 * 6.6} y={EXPR_Y + 17 - 12} width={8 * 6.6} height={15} fill="none" pointerEvents="all" />
            <rect x={16 + 38 * 6.6} y={EXPR_Y + 17 - 12} width={13 * 6.6} height={15} fill="none" pointerEvents="all" />
          </g>

          {/* JSON */}
          <text x={12} y={JSON_Y - 18} className={s.ts} style={{fontWeight: 700}}>
            kubectl -n rag get pods -o json (줄임)
          </text>
          {JSON_LINES.map((parts, i) => (
            <Line key={i} x={16} y={jy(i)} parts={parts} />
          ))}
          {[
            [2, 6, '[0]', 'items의 첫 원소(파드 하나)입니다. range가 이 원소에서 한 번 돌아 출력 첫 줄을 만듭니다.'],
            [7, 11, '[1]', 'items의 둘째 원소입니다. range가 여기서 한 번 더 돌아 출력 둘째 줄을 만듭니다.'],
          ].map(([a, b, label, tip]) => (
            <g key={label} {...tipProps(tip)}>
              <path d={`M ${bracketX} ${jy(a) - 8} h 6 V ${jy(b) + 1} h -6`} fill="none" stroke={C_ITEMS} strokeWidth={1.4} />
              <rect x={bracketX} y={jy(a) - 10} width={36} height={jy(b) - jy(a) + 13} fill="none" pointerEvents="all" />
              <text x={bracketX + 10} y={(jy(a) + jy(b)) / 2} className={s.ts} style={{fill: C_ITEMS, fontWeight: 700}}>
                {label}
              </text>
              <TipMark x={bracketX + 10} y={(jy(a) + jy(b)) / 2} text={label} size={11} bold anchor="start" dy={3} />
            </g>
          ))}

          {/* 출력 */}
          <line x1={12} y1={OUT_Y - 34} x2={W - 12} y2={OUT_Y - 34} stroke={LINE} strokeDasharray="4 4" />
          <text x={12} y={OUT_Y - 18} className={s.ts} style={{fontWeight: 700}}>
            출력
          </text>
          <Line x={16} y={OUT_Y - 2} parts={[[POD1, C_NAME], ['   ', MUTED], ['node-1', C_NODE]]} />
          <Line x={16} y={OUT_Y + 14} parts={[[POD2, C_NAME], ['     ', MUTED], ['node-2', C_NODE]]} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
