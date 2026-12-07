import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 코드 200줄짜리 처음 RAG(왼쪽)의 어느 단계에서 어떤 문제가 나오고, 그 문제를 해결하는 부품이 지도의 몇 번인지 보여 주는 정적 그림.
// 문제 여섯 개와 부품 번호는 문서 "문제점" 절의 문단과 "부품 12가지 한눈에" 표를 따른다.
// 색: 문제 빨강(--vbad), 부품 번호는 StackMap과 같은 주황(--vb), 단계 상자는 파랑(--va).
// 좌표: viewBox 460 x 약 430. 왼쪽 단계 상자 x 10~170, 오른쪽 문제 상자 x 186~450. 줄 높이 46, 줄 간격 8.

const W = 460;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BAD = 'var(--vbad)';
const BLUE = 'var(--va)';
const ORANGE = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NODE_X = 10;
const NODE_W = 160;
const CALL_X = 190;
const CALL_W = 260;
const ROW_H = 46;
const ROW_GAP = 8;
const TOP = 40;
const rowTop = (r) => TOP + r * (ROW_H + ROW_GAP);

// 오른쪽 문제 상자: 줄 번호, 증상, 해결하는 부품(지도 번호와 이름)
const PROBLEMS = [
  {row: 0, text: '스캔한 PDF에서 글자가 안 나옴', part: 1, name: '문서 파서',
    tip: '스캔한 PDF는 글자가 아니라 사진이라 OCR(이미지에서 글자 읽기) 없이는 글자를 꺼낼 수 없습니다. 검색할 글 자체가 비어 버립니다.'},
  {row: 1, text: '표가 한 줄로 뭉개져 숫자 열이 어긋남', part: 1, name: '문서 파서',
    tip: '표를 읽는 순서가 틀리면 한 칸씩 밀린 숫자가 그대로 색인됩니다. 예외가 나지 않아서 틀린 줄도 모르고 지나갑니다.'},
  {row: 3, text: '20단계 작업이 12단계에서 죽으면 처음부터', part: 3, name: '상태 저장소',
    tip: '중간 상태를 저장해 두지 않았다면 12단계에서 죽은 작업은 1단계부터 다시 돌아야 합니다. 12단계 분의 시간과 비용이 사라집니다.'},
  {row: 4, text: '같은 질문에 같은 비용을 계속 냄', part: 6, name: '캐시',
    tip: '사용자가 늘면 같은 질문이 반복해서 들어옵니다. 앞의 결과를 다시 쓰지 않으면 매번 처음부터 계산하고 요금을 냅니다.'},
  {row: 5, text: '제공사 하나가 느려지면 서비스 전체가 멈춤', part: 8, name: '게이트웨이',
    tip: '모델 제공사 하나에 직접 묶여 있으면 그쪽이 느려지거나 장애가 날 때 다른 곳으로 돌릴 길이 없습니다.'},
  {row: 6, text: '답이 틀렸는데 들어간 청크 기록이 없음', part: 10, name: '관측·평가',
    tip: '틀린 답이 나와도 어떤 질문에 어떤 청크가 모델에 들어갔는지 기록이 없으면 파서, 검색, 모델 중 어디가 원인인지 알 수 없습니다.'},
];

const PART_TIP = {
  1: '문서 파서: PDF 같은 문서를 글자(대개 markdown)로 바꿔 줍니다. 스캔본은 OCR이, 표는 읽는 순서 복원이 필요합니다.',
  3: '상태 저장소: 에이전트가 단계마다 중간 상태를 저장해 두는 곳입니다. 죽은 뒤에 12단계부터 이어서 시작할 수 있습니다.',
  6: '캐시: 같은 질문이나 같은 앞부분의 결과를 저장해 두고 다시 쓰는 부품입니다.',
  8: '게이트웨이: 모델 호출 앞에 두는 중계 지점입니다. 모델 교체, 장애 때 다른 제공사로 돌리기, 비용 집계를 한곳에서 합니다.',
  10: '관측·평가: 요청마다 어떤 청크와 prompt가 들어갔는지 기록(trace)하고 답을 평가합니다.',
};

// 왼쪽 단계 상자: 시작 줄, 차지하는 줄 수, 두 줄 글, 풀이
const NODES = [
  {row: 0, span: 2, lines: ['PDF를 글자로 읽기'], tip: 'PDF에서 글자를 꺼내는 단계입니다. 모델은 PDF가 아니라 글자를 받으므로 여기서 틀리면 뒤의 모든 단계가 틀린 재료로 일합니다.'},
  {row: 2, span: 1, lines: ['청크로 자르고', '임베딩해 벡터 DB에 저장'], tip: '글을 청크(적당한 크기의 조각)로 자르고 각 조각을 숫자 벡터(임베딩)로 바꿔 벡터 DB에 넣습니다. 처음 RAG는 여기까지 코드 몇십 줄이면 돕니다.'},
  {row: 3, span: 1, lines: ['검색 + 여러 단계 반복', '(에이전트 루프)'], tip: '질문이 오면 관련 청크를 검색하고, 에이전트라면 도구 호출과 검색을 여러 단계 되풀이합니다. 단계 하나마다 모델을 한 번 부릅니다.'},
  {row: 4, span: 2, lines: ['모델 API 호출'], tip: '검색한 청크와 질문을 모델 API에 보내 답을 받습니다. 제공사의 서버를 부르는 단계라 속도와 요금이 여기서 정해집니다.'},
  {row: 6, span: 1, lines: ['답을 사용자에게 돌려줌'], tip: '사용자에게 돌려주는 답입니다. 틀린 답이 나오면 원인을 거꾸로 찾아야 합니다.'},
];

const ROWS = 7;
const spanH = (n) => n * ROW_H + (n - 1) * ROW_GAP;
const H = rowTop(ROWS - 1) + ROW_H + 40;
const NOTE_Y = rowTop(ROWS - 1) + ROW_H + 26;

const TIP_L_HEAD = '지금 데모로 돌고 있는 처음 구조입니다. PDF 몇 개를 읽어 청크로 자르고 벡터 DB에 넣은 뒤, 질문이 오면 검색해서 모델 API에 붙여 보냅니다.';
const TIP_R_HEAD = '데모에서 운영으로 넘어가면 단계마다 이런 문제가 하나씩 나옵니다. 문제마다 이름 붙은 부품이 있고, 번호는 아래 지도와 표의 부품 번호입니다.';
const TIP_OK = '이 부분은 데모에서도 문제없이 돕니다. 처음 RAG는 전체가 코드 200줄 안팎입니다.';
const TIP_NOTE = '부품을 한꺼번에 다 넣으면 운영할 것만 늘고 병목은 그대로입니다. 실제로 겪은 문제의 순서대로 붙입니다.';

export default function AgentStackProblemSpots() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="처음 만든 RAG가 운영에서 겪는 문제와 해결하는 부품"
      caption="왼쪽은 코드 200줄짜리 처음 구조이고, 오른쪽 빨간 상자는 그 단계에서 운영 중에 나오는 문제입니다. 주황 번호는 해결하는 부품이며 아래 지도와 표의 번호와 같습니다. 이 부품이 모두 한꺼번에 필요한 것은 아닙니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽은 PDF 읽기, 청크와 임베딩, 검색과 에이전트 루프, 모델 API 호출, 답으로 이어지는 처음 RAG 구조이고 오른쪽은 단계마다 나오는 문제다. PDF 읽기에서는 스캔 PDF 글자 누락과 표 뭉개짐이 나와 문서 파서(1번)가 필요하고, 에이전트 루프에서는 12단계에서 죽으면 처음부터 다시 돌아야 해 상태 저장소(3번)가 필요하다. 모델 호출에서는 같은 질문에 같은 비용이 들어 캐시(6번), 제공사 하나가 느려지면 서비스가 멈춰 게이트웨이(8번)가 필요하다. 답 단계에서는 틀린 답의 원인을 찾을 기록이 없어 관측과 평가(10번)가 필요하다."
        >
          <defs>
            <marker id="spArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 머리글 */}
          <g {...tipProps(TIP_L_HEAD)}>
            <text x={NODE_X + NODE_W / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>처음 만든 구조</text>
            <TipMark x={NODE_X + NODE_W / 2} y={22} text="처음 만든 구조" bold />
          </g>
          <g {...tipProps(TIP_R_HEAD)}>
            <text x={CALL_X + CALL_W / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>운영에서 나오는 문제와 해결 부품</text>
            <TipMark x={CALL_X + CALL_W / 2} y={22} text="운영에서 나오는 문제와 해결 부품" bold />
          </g>

          {/* 단계 상자 사이 화살표 */}
          {NODES.slice(0, -1).map((n, i) => {
            const y0 = rowTop(n.row) + spanH(n.span);
            const y1 = rowTop(NODES[i + 1].row);
            return (
              <line key={`ar-${i}`} x1={NODE_X + NODE_W / 2} y1={y0 + 1} x2={NODE_X + NODE_W / 2} y2={y1 - 1} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#spArrow)" />
            );
          })}

          {/* 단계 상자 */}
          {NODES.map((n) => {
            const y = rowTop(n.row);
            const h = spanH(n.span);
            const cy = y + h / 2;
            return (
              <g key={`nd-${n.row}`} {...tipProps(n.tip)}>
                <rect x={NODE_X} y={y} width={NODE_W} height={h} rx={9} fill={tint(BLUE, 12)} stroke={BLUE} strokeWidth={1.8} pointerEvents="all" />
                {n.lines.map((ln, k) => {
                  const ty = cy + 4 + (k - (n.lines.length - 1) / 2) * 17;
                  const first = k === 0;
                  return (
                    <React.Fragment key={ln}>
                      <text x={NODE_X + NODE_W / 2} y={ty} textAnchor="middle" className={first ? s.t : s.ts} style={{fontWeight: first ? 700 : 400, fill: BASE}}>{ln}</text>
                      <TipMark x={NODE_X + NODE_W / 2} y={ty} text={ln} size={first ? 13 : 11.5} bold={first} />
                    </React.Fragment>
                  );
                })}
              </g>
            );
          })}

          {/* 문제 없는 줄 안내 */}
          <g {...tipProps(TIP_OK)}>
            <text x={CALL_X + 10} y={rowTop(2) + ROW_H / 2 + 4} className={s.ts} style={{fill: MUTED}}>여기까지는 데모에서도 잘 돕니다</text>
            <TipMark x={CALL_X + 10} y={rowTop(2) + ROW_H / 2 + 4} text="여기까지는 데모에서도 잘 돕니다" size={11.5} anchor="start" />
          </g>

          {/* 문제 상자와 연결선 */}
          {PROBLEMS.map((p) => {
            const y = rowTop(p.row);
            const cy = y + ROW_H / 2;
            return (
              <g key={`pb-${p.row}`}>
                <line x1={NODE_X + NODE_W + 1} y1={cy} x2={CALL_X - 1} y2={cy} stroke={BAD} strokeWidth={1.3} strokeDasharray="4 3" markerEnd="url(#spArrow)" />
                <g {...tipProps(p.tip)}>
                  <rect x={CALL_X} y={y} width={CALL_W} height={ROW_H} rx={8} fill={tint(BAD, 8)} stroke={BAD} strokeWidth={1.5} pointerEvents="all" />
                  <text x={CALL_X + 12} y={y + 19} className={s.ts} style={{fontWeight: 700, fill: BASE}}>{p.text}</text>
                  <TipMark x={CALL_X + 12} y={y + 19} text={p.text} size={11.5} bold anchor="start" />
                </g>
                <g {...tipProps(PART_TIP[p.part])}>
                  <circle cx={CALL_X + 22} cy={y + 33} r={9} fill="var(--ifm-background-color)" stroke={ORANGE} strokeWidth={2} />
                  <text x={CALL_X + 22} y={y + 36.5} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>{p.part}</text>
                  <text x={CALL_X + 38} y={y + 37} className={s.ts} style={{fill: BASE}}>{`해결하는 부품: ${p.name}`}</text>
                  <TipMark x={CALL_X + 38} y={y + 37} text={`해결하는 부품: ${p.name}`} size={11.5} anchor="start" />
                </g>
              </g>
            );
          })}

          <line x1={16} y1={NOTE_Y - 16} x2={W - 16} y2={NOTE_Y - 16} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />
          <g {...tipProps(TIP_NOTE)}>
            <text x={W / 2} y={NOTE_Y + 4} textAnchor="middle" className={s.ts}>부품은 한꺼번에 넣지 않고 겪은 문제 순서대로 붙입니다</text>
            <TipMark x={W / 2} y={NOTE_Y + 4} text="부품은 한꺼번에 넣지 않고 겪은 문제 순서대로 붙입니다" size={11.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
