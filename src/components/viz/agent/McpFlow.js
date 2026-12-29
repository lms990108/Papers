import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 연결 직후부터 도구 목록이 바뀌는 순간까지, host / client / server 사이를 오가는 메시지를 한 단계씩 따라간다.
// 메시지 이름과 JSON 요지는 mcp.md 본문 예시와 같다(연차 조회 도구 get_leave_balance, id 순서도 같음).
//   (전송은 stdio로 고정한다. HTTP와의 차이는 줄 끝 표시뿐이고 JSON 본문은 같아서 본문 표로 다룬다.)
//   modern : 프로토콜 2026-07-28. initialize 없이 요청마다 _meta. 목록 변경 알림은 subscriptions/listen을 연 경우에만.
//   legacy : 2025-11-25 이전. initialize → notifications/initialized 핸드셰이크 뒤에 알림이 옴.
// 보라색(int) 행은 MCP 메시지가 아니라 host 안에서 일어나는 일이다.

// 폭 400 안에 세 열을 모두 넣어 휴대폰(약 330px)에서도 가로 스크롤 없이 보이게 한다.
const W = 400;
const HX = 48;
const CX = 150;
const SX = 340;
const ROW0 = 66;
const RH = 21;
const MAXROWS = 15;
const H = ROW0 + MAXROWS * RH + 8;
const STEP_MS = 2400;

const MODERN = [
  {
    ph: '연결',
    k: 'setup', from: 'C', to: 'S',
    label: '서버 프로세스 실행',
    tag: 'spawn',
    msg: '연결을 준비합니다. MCP 메시지는 아직 오가지 않습니다.',
    wire: 'host가 설정의 command를 자식 프로세스로 실행합니다. 인증은 OAuth가 아니라 환경 변수로 자격 증명을 넘깁니다.',
    json: 'command: "uv"\nargs: ["--directory", "…/leave", "run", "leave.py"]\nenv: {"LEAVE_API_KEY": "…"}',
    known: 0,
  },
  {
    ph: '연결',
    k: 'req', from: 'C', to: 'S', label: 'server/discover',
    msg: 'client가 서버의 지원 버전과 capability를 묻습니다. 이 버전에서는 이 호출이 선택이고, 필수 핸드셰이크(initialize)는 없습니다.',
    wire: 'client가 서버 stdin에 JSON 한 줄을 씁니다.',
    json: '{"id": 1, "method": "server/discover",\n "params": {"_meta": {"io.modelcontextprotocol/protocolVersion": "2026-07-28", …}}}',
    known: 0,
  },
  {
    ph: '연결',
    k: 'res', from: 'S', to: 'C', label: 'discover 결과',
    msg: '서버가 tools capability와 listChanged를 알립니다. listChanged가 true여야 뒤의 목록 변경 알림을 구독할 수 있습니다.',
    wire: '서버가 stdout에 JSON 한 줄을 씁니다. id로 요청과 짝을 맞춥니다.',
    json: '{"id": 1, "result": {"resultType": "complete",\n "supportedVersions": ["2026-07-28"],\n "capabilities": {"tools": {"listChanged": true}}, …}}',
    known: 0,
  },
  {
    ph: '연결',
    k: 'req', from: 'C', to: 'S', label: 'subscriptions/listen',
    msg: '도구 목록이 바뀌면 알려 달라는 구독입니다. 알림은 이렇게 요청한 경우에만 옵니다.',
    wire: '이후 알림도 같은 stdout에 한 줄씩 섞여 오므로 subscriptionId로 어느 구독의 것인지 가립니다.',
    json: '{"id": 2, "method": "subscriptions/listen",\n "params": {"_meta": {…}, "notifications": {"toolsListChanged": true}}}',
    known: 0,
  },
  {
    ph: '연결',
    k: 'note', from: 'S', to: 'C', label: 'acknowledged',
    msg: '서버가 구독을 받아들였다는 첫 메시지입니다. 이후 알림에는 subscriptionId 2가 붙습니다.',
    wire: 'stdout에 한 줄. 요청이 아니라 알림이라 id가 없습니다.',
    json: '{"method": "notifications/subscriptions/acknowledged",\n "params": {"_meta": {"io.modelcontextprotocol/subscriptionId": 2},\n  "notifications": {"toolsListChanged": true}}}',
    known: 0,
  },
  {
    ph: '목록',
    k: 'req', from: 'C', to: 'S', label: 'tools/list',
    msg: 'client가 도구 목록을 요청합니다. 이 시점에 모델은 아직 아무 도구도 모릅니다.',
    wire: 'stdin에 한 줄.',
    json: '{"id": 3, "method": "tools/list", "params": {"_meta": {…}}}',
    known: 0,
  },
  {
    ph: '목록',
    k: 'res', from: 'S', to: 'C', label: '도구 목록',
    msg: '서버가 도구의 이름, 설명, 인자 스키마를 돌려줍니다. 이 설명이 모델이 읽는 글이 됩니다. ttlMs는 목록을 얼마 동안 캐시해도 되는지 알려 주는 힌트입니다.',
    wire: 'stdout에 한 줄.',
    json: '{"id": 3, "result": {"resultType": "complete",\n "tools": [{"name": "get_leave_balance",\n   "description": "사용자의 남은 연차 일수를 조회합니다",\n   "inputSchema": {…}}],\n "ttlMs": 300000, "cacheScope": "public"}}',
    known: 0,
  },
  {
    ph: '모델',
    k: 'int', from: 'C', to: 'H', label: '도구를 모델에',
    msg: '모델이 도구를 알게 되는 지점입니다. 모델은 MCP를 모르고, host가 받은 정의를 모델 API의 tool 형식으로 바꿔 매 호출의 입력에 넣습니다.',
    json: '(MCP 메시지 아님)\nhost가 모델 API 요청에 넣는 tools:\n[{"name": "get_leave_balance", "description": "…", "input_schema": {…}}]',
    known: 1,
  },
  {
    ph: '모델',
    k: 'int', from: 'H', to: 'C', label: '모델이 도구 선택',
    msg: '모델이 도구 이름과 인자를 출력합니다. 실행은 host의 몫입니다. host는 승인 단계를 거친 뒤 client에게 호출을 넘깁니다.',
    json: '(MCP 메시지 아님)\n모델 출력: get_leave_balance(user="me")',
    known: 1,
  },
  {
    ph: '호출',
    k: 'req', from: 'C', to: 'S', label: 'tools/call',
    msg: 'client가 서버에 도구 실행을 요청합니다. 이름은 tools/list에서 받은 것과 정확히 같아야 합니다.',
    wire: 'stdin에 한 줄.',
    json: '{"id": 4, "method": "tools/call",\n "params": {"name": "get_leave_balance",\n  "arguments": {"user": "me"}, "_meta": {…}}}',
    known: 1,
  },
  {
    ph: '호출',
    k: 'res', from: 'S', to: 'C', label: '실행 결과',
    msg: '결과가 content로 옵니다. host는 이것을 도구 결과 메시지로 context에 붙여 모델을 다시 부릅니다. 이 글도 모델이 읽는 입력이라 신뢰하지 않는 입력입니다.',
    wire: 'stdout에 한 줄.',
    json: '{"id": 4, "result": {"resultType": "complete",\n "content": [{"type": "text", "text": "{\\"remaining\\": 7}"}],\n "isError": false}}',
    known: 1,
  },
  {
    ph: '변경',
    k: 'note', from: 'S', to: 'C', label: 'tools/list_changed',
    msg: '서버에 도구가 하나 추가됐습니다(예: get_leave_history). 서버는 새 목록을 보내지 않고 바뀌었다는 사실만 알립니다.',
    wire: '구독 때 쓴 같은 채널의 stdout에 한 줄로 옵니다.',
    json: '{"method": "notifications/tools/list_changed",\n "params": {"_meta": {"io.modelcontextprotocol/subscriptionId": 2}}}',
    known: 1,
  },
  {
    ph: '변경',
    k: 'req', from: 'C', to: 'S', label: 'tools/list',
    msg: 'client가 목록을 다시 가져옵니다. 알림은 best effort라서 ttlMs가 지나면 다시 가져오는 방식도 함께 씁니다.',
    wire: 'stdin에 한 줄.',
    json: '{"id": 5, "method": "tools/list", "params": {"_meta": {…}}}',
    known: 1,
  },
  {
    ph: '변경',
    k: 'res', from: 'S', to: 'C', label: '도구 2개',
    msg: '새 목록에 도구가 두 개 있습니다. 하지만 모델은 아직 한 개만 알고 있습니다.',
    wire: 'stdout에 한 줄.',
    json: '{"id": 5, "result": {"resultType": "complete",\n "tools": [{"name": "get_leave_balance", …},\n           {"name": "get_leave_history", …}], …}}',
    known: 1,
  },
  {
    ph: '변경',
    k: 'int', from: 'C', to: 'H', label: 'prompt 도구 갱신',
    msg: 'host가 모델 입력의 도구 정의를 바꾸면 다음 모델 호출부터 새 도구를 고를 수 있습니다. 도구 정의를 중간에 바꾸면 prompt cache가 깨질 수 있습니다.',
    json: '(MCP 메시지 아님)\n다음 모델 호출의 tools:\n[get_leave_balance, get_leave_history]',
    known: 2,
  },
];

const LEGACY = [
  MODERN[0],
  {
    ph: '연결',
    k: 'req', from: 'C', to: 'S', label: 'initialize',
    msg: '이전 버전은 연결 직후 이 핸드셰이크가 필수이고, 첫 메시지는 반드시 initialize입니다. client가 버전과 capability를 보냅니다.',
    wire: 'stdin에 한 줄.',
    json: '{"id": 1, "method": "initialize",\n "params": {"protocolVersion": "2025-11-25",\n  "capabilities": {…}, "clientInfo": {…}}}',
    known: 0,
  },
  {
    ph: '연결',
    k: 'res', from: 'S', to: 'C', label: 'initialize 결과',
    msg: '서버가 같은 버전으로 응답하고 자기 capability를 알립니다. 지원하지 않는 버전이면 다른 버전을 돌려주고, client가 맞지 않으면 연결을 끊습니다.',
    wire: 'stdout에 한 줄.',
    json: '{"id": 1, "result": {"protocolVersion": "2025-11-25",\n "capabilities": {"tools": {"listChanged": true}},\n "serverInfo": {"name": "leave", …}}}',
    known: 0,
  },
  {
    ph: '연결',
    k: 'note', from: 'C', to: 'S', label: 'notifications/initialized', tag: 'stdin',
    msg: 'client가 준비됐다고 알립니다. 이 알림을 보낸 뒤부터 일반 요청을 보냅니다.',
    wire: 'stdin에 한 줄. 알림이라 응답이 없습니다.',
    json: '{"method": "notifications/initialized"}',
    known: 0,
  },
  {
    ph: '목록',
    k: 'req', from: 'C', to: 'S', label: 'tools/list',
    msg: 'client가 도구 목록을 요청합니다. 이 시점에 모델은 아직 아무 도구도 모릅니다.',
    wire: 'stdin에 한 줄.',
    json: '{"id": 2, "method": "tools/list"}',
    known: 0,
  },
  {
    ph: '목록',
    k: 'res', from: 'S', to: 'C', label: '도구 목록',
    msg: '서버가 도구의 이름, 설명, 인자 스키마를 돌려줍니다. 이 설명이 모델이 읽는 글이 됩니다.',
    wire: 'stdout에 한 줄.',
    json: '{"id": 2, "result": {"tools": [{"name": "get_leave_balance",\n   "description": "사용자의 남은 연차 일수를 조회합니다",\n   "inputSchema": {…}}]}}',
    known: 0,
  },
  MODERN[7],
  MODERN[8],
  {
    ph: '호출',
    k: 'req', from: 'C', to: 'S', label: 'tools/call',
    msg: 'client가 서버에 도구 실행을 요청합니다. 이름은 tools/list에서 받은 것과 정확히 같아야 합니다.',
    wire: 'stdin에 한 줄.',
    json: '{"id": 3, "method": "tools/call",\n "params": {"name": "get_leave_balance",\n  "arguments": {"user": "me"}}}',
    known: 1,
  },
  {
    ph: '호출',
    k: 'res', from: 'S', to: 'C', label: '실행 결과',
    msg: MODERN[10].msg,
    wire: 'stdout에 한 줄.',
    json: '{"id": 3, "result": {"content": [{"type": "text",\n   "text": "{\\"remaining\\": 7}"}], "isError": false}}',
    known: 1,
  },
  {
    ph: '변경',
    k: 'note', from: 'S', to: 'C', label: 'tools/list_changed',
    msg: '서버에 도구가 하나 추가됐습니다. 이 버전에서는 initialize 때 listChanged를 알린 서버가 구독 요청 없이 알림을 보냅니다.',
    wire: 'stdout에 한 줄.',
    json: '{"method": "notifications/tools/list_changed"}',
    known: 1,
  },
  {
    ph: '변경',
    k: 'req', from: 'C', to: 'S', label: 'tools/list',
    msg: MODERN[12].msg,
    wire: 'stdin에 한 줄.',
    json: '{"id": 4, "method": "tools/list"}',
    known: 1,
  },
  {
    ph: '변경',
    k: 'res', from: 'S', to: 'C', label: '도구 2개',
    msg: MODERN[13].msg,
    wire: 'stdout에 한 줄.',
    json: '{"id": 4, "result": {"tools": [{"name": "get_leave_balance", …},\n           {"name": "get_leave_history", …}]}}',
    known: 1,
  },
  MODERN[14],
];

const ERAS = {modern: MODERN, legacy: LEGACY};
const LANE = {H: HX, C: CX, S: SX};
const COLOR = {
  setup: 'var(--ifm-color-emphasis-700)',
  req: 'var(--va)',
  res: 'var(--vok)',
  note: 'var(--vb)',
  int: 'var(--vc)',
};

const PHASE = {
  연결: '연결 설정',
  목록: '도구 목록 조회',
  모델: '모델 입력 만들기',
  호출: '도구 호출',
  변경: '목록 변경 알림',
};

// hover 설명: 세 칸의 이름, 통로, 파이프 쪽, 메시지 이름
const TIP_BOX = {
  host: '사용자가 쓰는 AI 앱입니다. 모델을 부르고, 서버 연결과 사용자 동의를 맡습니다.',
  client: 'host가 서버 하나마다 만드는 부분입니다. 서버와 1:1로 연결되어 MCP 메시지를 주고받습니다.',
  server: '도구를 내놓는 프로그램입니다. 여기서는 연차 조회 도구를 가진 로컬 서버이고, host가 자식 프로세스로 실행합니다.',
};
const TIP_STDIO = 'client와 server 사이의 통로입니다. 서버를 자식 프로세스로 띄우고 표준 입출력(stdin, stdout)으로 JSON 메시지를 한 줄에 하나씩 주고받습니다.';
const TIP_TAG = {
  stdin: 'client가 서버로 메시지를 쓰는 파이프(서버의 표준 입력)입니다.',
  stdout: '서버가 client로 메시지를 쓰는 파이프(서버의 표준 출력)입니다.',
  spawn: 'host가 설정의 command를 자식 프로세스로 띄우는 동작입니다.',
};
const TIP_ROW = {
  '서버 프로세스 실행': 'host가 설정에 적힌 command를 자식 프로세스로 띄우는 단계입니다. 아직 MCP 메시지는 없습니다.',
  'server/discover': '서버가 어떤 버전과 기능을 지원하는지 묻는 요청입니다. 2026-07-28에서는 client가 보내도 되고 안 보내도 됩니다.',
  'discover 결과': '서버가 지원하는 버전과 기능(capability)을 답합니다. tools의 listChanged가 true면 도구 목록 변경 알림을 구독할 수 있습니다.',
  'subscriptions/listen': '도구 목록이 바뀌면 알려 달라는 구독 요청입니다. 이 요청을 열어 둔 경우에만 알림이 옵니다.',
  acknowledged: '서버가 구독을 받아들였다는 첫 알림입니다. 알림은 응답을 기다리지 않는 메시지입니다.',
  'tools/list': '서버가 가진 도구의 목록을 달라는 요청입니다.',
  '도구 목록': '도구마다 이름, 설명, 인자 형식(스키마)이 담겨 옵니다. 이 설명이 모델이 읽는 글이 됩니다.',
  '도구를 모델에': 'MCP 메시지가 아니라 host 안에서 일어나는 일입니다. host가 받은 정의를 모델 API의 tools 형식으로 바꿔 모델 입력에 넣습니다.',
  '모델이 도구 선택': '모델이 도구 이름과 인자(예: user="me")를 출력하는 단계입니다. 실행은 모델이 아니라 host가 합니다.',
  'tools/call': '도구를 실제로 실행해 달라는 요청입니다. 도구 이름과 인자를 담습니다.',
  '실행 결과': '도구 실행 결과가 content에 담겨 옵니다. 이 예에서는 남은 연차 7일입니다.',
  'tools/list_changed': '도구 목록이 바뀌었다는 알림입니다. 새 목록은 들어 있지 않고 바뀌었다는 사실만 알립니다.',
  '도구 2개': '다시 받은 목록에 도구가 두 개 있습니다. 하지만 모델 입력에는 아직 도구가 한 개만 들어 있습니다.',
  'prompt 도구 갱신': 'host가 모델 입력의 도구 정의를 새 목록으로 바꾸는 단계입니다. 이 뒤의 모델 호출부터 새 도구를 고를 수 있습니다.',
  initialize: '이전 버전에서 연결 직후 반드시 보내는 첫 요청입니다. client가 지원하는 버전과 기능을 알립니다.',
  'initialize 결과': '서버가 같은 버전으로 응답하고 자기 기능(capability)을 알립니다.',
  'notifications/initialized': 'client가 준비를 마쳤다고 알리는 알림입니다. 이 알림 뒤에 일반 요청을 보냅니다.',
};

function defaultTag(row) {
  if (row.tag) return row.tag;
  if (row.k === 'int') return '';
  return row.from === 'C' ? 'stdin' : 'stdout';
}

export default function McpFlow() {
  const [era, setEra] = useState('modern');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

  const rows = ERAS[era];
  const last = rows.length - 1;
  const cur = Math.min(step, last);

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setStep((v) => (v >= last ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const chooseEra = (v) => {
    setEra(v);
    setStep(0);
  };

  const row = rows[cur];
  const mcpCount = rows.slice(0, cur + 1).filter((r) => r.k !== 'int' && r.k !== 'setup').length;
  const known = row.known;
  const ry = (i) => ROW0 + i * RH + RH / 2;

  const box = (x, name, sub) => (
    <g key={name} {...tipProps(TIP_BOX[name])}>
      <rect x={x - 46} y={6} width={92} height={38} rx={7} fill="color-mix(in srgb, var(--ifm-color-emphasis-300) 35%, transparent)" stroke="var(--ifm-color-emphasis-500)" strokeWidth={1.4} />
      <text x={x} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{name}</text>
      <TipMark x={x} y={22} text={name} bold />
      <text x={x} y={37} textAnchor="middle" className={s.ts}>{sub}</text>
    </g>
  );

  return (
    <Viz
      title="연결 직후 모델은 도구를 어떻게 알게 되는가"
      caption="host, client, server 세 칸 사이를 메시지가 한 줄씩 오갑니다. 전송은 stdio로 고정했고 줄 끝의 stdin·stdout은 그 파이프의 어느 쪽에 쓰는지 가리킵니다. 파랑이 client의 요청, 초록이 서버의 응답, 주황 점선이 응답을 기다리지 않는 알림이고, 보라는 MCP 메시지가 아니라 host 안에서 일어나는 일입니다. 진하게 칠한 줄이 지금 step이고 옅은 줄은 아직 오지 않은 메시지입니다. 맨 아래 숫자는 모델 입력에 실제로 들어 있는 도구 수입니다."
    >
      <Controls>
        <span className={s.ts}>프로토콜</span>
        <Btn on={era === 'modern'} onClick={() => chooseEra('modern')}>2026-07-28 (initialize 없음)</Btn>
        <Btn on={era === 'legacy'} onClick={() => chooseEra('legacy')}>2025-11-25 이전 (initialize)</Btn>
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(last, cur + 1)); }}>Next</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, cur - 1)); }}>Prev</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="host, client, server 사이에서 연결 설정, 도구 목록 조회, 도구 호출, 목록 변경 알림이 차례로 오가는 순서도">
        {/* client와 server 사이 통로: stdio 파이프 */}
        <g {...tipProps(TIP_STDIO)}>
          <line x1={CX + 46} y1={25} x2={SX - 46} y2={25} stroke="var(--ifm-color-emphasis-500)" strokeWidth={4} />
          <line x1={CX + 46} y1={25} x2={SX - 46} y2={25} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          <rect x={(CX + SX) / 2 - 24} y={14} width={48} height={22} rx={4} fill="var(--ifm-background-surface-color)" />
          <text x={(CX + SX) / 2} y={29} textAnchor="middle" className={s.ts}>stdio</text>
          <TipMark x={(CX + SX) / 2} y={29} text="stdio" size={11.5} dy={2.5} />
        </g>
        {box(HX, 'host', '앱 + 모델')}
        {box(CX, 'client', 'host 안, 1:1')}
        {box(SX, 'server', '자식 프로세스')}
        {[HX, CX, SX].map((x) => (
          <line key={x} x1={x} y1={46} x2={x} y2={H - 6} stroke="var(--ifm-color-emphasis-400)" strokeDasharray="3 4" />
        ))}

        {rows.map((r, i) => {
          const y = ry(i);
          const x1 = LANE[r.from];
          const x2 = LANE[r.to];
          const dir = x2 > x1 ? 1 : -1;
          const c = COLOR[r.k];
          const now = i === cur;
          const seen = i < cur;
          const op = now ? 1 : seen ? 0.7 : 0.16;
          const sw = now ? 2.8 : 1.6;
          const tag = defaultTag(r);
          const lx = (x1 + x2) / 2;
          const dashed = r.k === 'note';
          return (
            <g key={i} opacity={op}>
              {now ? <rect x={2} y={y - RH / 2} width={W - 4} height={RH} rx={4} fill={`color-mix(in srgb, ${c} 14%, transparent)`} /> : null}
              <line x1={x1} y1={y + 3} x2={x2 - dir * 7} y2={y + 3} stroke={c} strokeWidth={sw} strokeDasharray={dashed ? '5 3' : undefined} />
              <polygon points={`${x2},${y + 3} ${x2 - dir * 9},${y - 2} ${x2 - dir * 9},${y + 8}`} fill={c} />
              <text x={lx} y={y - 1} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: now ? 700 : 400}}>
                {r.label}
              </text>
              {tag && r.k !== 'int' ? (
                <g {...tipProps(TIP_TAG[tag])}>
                  <rect x={SX + 6} y={y - 5} width={46} height={16} fill="none" pointerEvents="all" />
                  <text x={SX + 8} y={y + 6} className={s.ts} style={{fontSize: 10.5}}>{tag}</text>
                  <TipMark x={SX + 8} y={y + 6} text={tag} size={10.5} anchor="start" dy={2} />
                </g>
              ) : null}
              <g {...tipProps(TIP_ROW[r.label] || r.msg)}>
                <rect x={Math.min(x1, x2) - 4} y={y - RH / 2 + 1} width={Math.abs(x2 - x1) + 8} height={RH - 2} fill="none" pointerEvents="all" />
              </g>
            </g>
          );
        })}
      </svg>
      {tipLayer}
      </div>
      <div
        aria-live="polite"
        style={{
          marginTop: 8,
          padding: '8px 10px',
          border: '1px solid var(--ifm-color-emphasis-300)',
          borderRadius: 8,
          background: 'color-mix(in srgb, var(--ifm-color-emphasis-200) 35%, transparent)',
        }}
      >
        <div style={{fontSize: '0.85rem', fontWeight: 700, color: COLOR[row.k]}}>
          step {cur + 1} · {PHASE[row.ph]}: {row.label}
        </div>
        {row.wire ? (
          <div style={{fontSize: '0.78rem', margin: '2px 0 4px', color: 'var(--ifm-color-emphasis-700)'}}>{row.wire}</div>
        ) : null}
        <pre
          style={{
            margin: 0,
            padding: '6px 8px',
            fontSize: '0.74rem',
            lineHeight: 1.45,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            background: 'var(--ifm-background-surface-color)',
            border: '1px solid var(--ifm-color-emphasis-200)',
            borderRadius: 6,
          }}
        >
          {row.json}
        </pre>
      </div>
      <Stats>
        <Stat label="step" value={`${cur + 1} / ${rows.length}`} />
        <Stat label="오간 MCP 메시지" value={`${mcpCount}개`} />
        <Stat label="모델 입력의 도구" value={`${known}개`} tone={known > 0 ? 'good' : undefined} />
      </Stats>
      <Note>{row.msg}</Note>
    </Viz>
  );
}
