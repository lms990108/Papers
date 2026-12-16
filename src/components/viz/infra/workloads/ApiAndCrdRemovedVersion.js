import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// CronJob API 버전이 v1.20~v1.25 사이에 어떻게 바뀌었는지(위)와, v1.25 업그레이드 뒤 옛 파일과 기존 객체가 각각 어떻게 되는지(아래)를 보여 주는 정적 그림.
// 사실: batch/v1 CronJob은 v1.21 GA, batch/v1beta1은 v1.21 deprecated, v1.25 제거 (Deprecated API Migration Guide).
// 색: 쓸 수 있음 초록(--vok), deprecated 주황(--vb), 제거 빨강(--vbad).
// 좌표: viewBox 460 x 300. 위 표 y 0~120, 구분선 y 132, 아래 패널 y 144부터.

const W = 460;
const H = 300;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const OK = 'var(--vok)';
const DEP = 'var(--vb)';
const BAD = 'var(--vbad)';

const RELS = ['v1.20', 'v1.21', 'v1.22', 'v1.23', 'v1.24', 'v1.25'];
const C0 = 128;
const CW = 53;
const cx = (i) => C0 + i * CW + CW / 2;
const HEAD_Y = 22;
const ROWS = [
  {
    name: 'batch/v1beta1',
    y: 34,
    cells: ['ok', 'dep', 'dep', 'dep', 'dep', 'gone'],
    tip: 'batch/v1beta1: CronJob의 옛 beta 버전입니다. v1.21에 deprecation이 붙어 이 버전으로 요청하면 kubectl이 경고를 찍고, v1.25에서 제거되었습니다.',
  },
  {
    name: 'batch/v1',
    y: 76,
    cells: ['none', 'ok', 'ok', 'ok', 'ok', 'ok'],
    tip: 'batch/v1: CronJob의 GA 버전입니다. v1.21에 생겼고, 메이저 버전 1 안에서는 없어지지 않습니다.',
  },
];
const CELL_H = 30;
const CELL_TIP = {
  ok: '이 릴리스에서 이 버전으로 요청을 받습니다.',
  dep: 'deprecated: 요청은 받지만 응답에 경고가 붙습니다. "batch/v1beta1 CronJob is deprecated in v1.21+, unavailable in v1.25+; use batch/v1 CronJob"',
  gone: '제거됨: 이 릴리스의 API 서버에는 /apis/batch/v1beta1 경로가 없습니다. 이 버전으로 보내는 요청은 모두 실패합니다.',
  none: '아직 없는 버전입니다.',
};

const DIV_Y = 132;
const P2_TITLE = 154;
const BOX_Y = 166;
const BOX_H = 74;
const BOX_W = 208;
const LX = 12;
const RX = W - 12 - BOX_W;

export default function ApiAndCrdRemovedVersion() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="API 버전이 제거되면 깨지는 것과 남는 것"
      caption="위: CronJob의 API 버전이 릴리스마다 어떤 상태였는지입니다. 초록은 쓸 수 있음, 주황은 deprecated(경고만 남), 빨강 ✕는 제거입니다. 아래: v1.25로 올린 뒤 batch/v1beta1로 적힌 파일은 apply가 실패하지만, 클러스터에 이미 있던 CronJob 객체는 batch/v1으로 읽히며 계속 돕니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽 표: batch/v1beta1은 v1.20에 쓸 수 있고 v1.21부터 v1.24까지 deprecated, v1.25에 제거된다. batch/v1은 v1.21부터 계속 쓸 수 있다. 아래쪽: v1.25에서 batch/v1beta1로 적힌 reindex.yaml은 apply 오류가 나고, 이미 있던 reindex CronJob 객체는 batch/v1으로 읽혀 계속 동작한다."
        >
          {RELS.map((r, i) => (
            <text key={r} x={cx(i)} y={HEAD_Y - 6} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              {r}
            </text>
          ))}

          {ROWS.map((row) => (
            <g key={row.name}>
              <g {...tipProps(row.tip)}>
                <rect x={4} y={row.y} width={C0 - 10} height={CELL_H} fill="none" pointerEvents="all" />
                <text x={C0 - 8} y={row.y + 19} textAnchor="end" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                  {row.name}
                </text>
                <TipMark x={C0 - 8} y={row.y + 19} text={row.name} size={12.5} bold anchor="end" dy={3} />
              </g>
              {row.cells.map((c, i) => {
                const x0 = C0 + i * CW + 2;
                const w = CW - 4;
                if (c === 'none') {
                  return (
                    <g key={i} {...tipProps(CELL_TIP.none)}>
                      <rect x={x0} y={row.y} width={w} height={CELL_H} rx={4} fill="none" stroke={LINE} strokeDasharray="3 3" pointerEvents="all" />
                    </g>
                  );
                }
                const col = c === 'ok' ? OK : c === 'dep' ? DEP : BAD;
                const label = c === 'ok' ? '사용' : c === 'dep' ? '경고' : '제거';
                return (
                  <g key={i} {...tipProps(CELL_TIP[c])}>
                    <rect x={x0} y={row.y} width={w} height={CELL_H} rx={4} fill={tint(col, c === 'gone' ? 10 : 22)} stroke={col} strokeWidth={1.3} pointerEvents="all" />
                    {c === 'gone' ? (
                      <g stroke={BAD} strokeWidth={2} strokeLinecap="round" pointerEvents="none">
                        <line x1={x0 + 10} y1={row.y + 6} x2={x0 + w - 10} y2={row.y + CELL_H - 6} />
                        <line x1={x0 + w - 10} y1={row.y + 6} x2={x0 + 10} y2={row.y + CELL_H - 6} />
                      </g>
                    ) : (
                      <text x={x0 + w / 2} y={row.y + 19} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600}}>
                        {label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          ))}
          <text x={(C0 + W) / 2} y={124} textAnchor="middle" className={s.ts}>
            v1.21: batch/v1 GA, v1beta1 deprecated → v1.25: v1beta1 제거
          </text>

          <line x1={12} y1={DIV_Y} x2={W - 12} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <text x={W / 2} y={P2_TITLE} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            v1.25로 올린 다음 날
          </text>

          {/* 왼쪽: 옛 파일 */}
          <g {...tipProps('몇 년 전에 써 둔 매니페스트 파일입니다. 첫 줄이 apiVersion: batch/v1beta1이라 v1.25 API 서버에는 보낼 경로가 없습니다. apiVersion을 batch/v1으로 바꾸면 그대로 apply됩니다.')}>
            <rect x={LX} y={BOX_Y} width={BOX_W} height={BOX_H} rx={7} fill={tint(BAD, 10)} stroke={BAD} strokeWidth={1.5} pointerEvents="all" />
            <text x={LX + 10} y={BOX_Y + 18} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              reindex.yaml (옛 파일)
            </text>
            <TipMark x={LX + 10} y={BOX_Y + 18} text="reindex.yaml (옛 파일)" size={12.5} bold anchor="start" dy={3} />
            <text x={LX + 10} y={BOX_Y + 36} className={s.ts} style={{fontFamily: 'var(--ifm-font-family-monospace)'}}>
              apiVersion: batch/v1beta1
            </text>
            <text x={LX + 10} y={BOX_Y + 56} className={s.ts} style={{fill: BAD, fontWeight: 600}}>
              apply → 오류
            </text>
            <text x={LX + 10} y={BOX_Y + 69} className={s.ts} style={{fill: BAD, fontWeight: 600}}>
              no matches for kind "CronJob"
            </text>
          </g>

          {/* 오른쪽: 이미 있는 객체 */}
          <g {...tipProps('클러스터에 이미 저장된 CronJob 객체입니다. 제거된 것은 batch/v1beta1이라는 요청 창구이지 객체가 아니라서, API 서버는 이 객체를 batch/v1 모양으로 내주고 컨트롤러는 밤마다 Job을 계속 만듭니다.')}>
            <rect x={RX} y={BOX_Y} width={BOX_W} height={BOX_H} rx={7} fill={tint(OK, 12)} stroke={OK} strokeWidth={1.5} pointerEvents="all" />
            <text x={RX + 10} y={BOX_Y + 18} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              CronJob reindex (클러스터 안)
            </text>
            <TipMark x={RX + 10} y={BOX_Y + 18} text="CronJob reindex (클러스터 안)" size={12.5} bold anchor="start" dy={3} />
            <text x={RX + 10} y={BOX_Y + 36} className={s.ts} style={{fontFamily: 'var(--ifm-font-family-monospace)'}}>
              kubectl get cj → batch/v1
            </text>
            <text x={RX + 10} y={BOX_Y + 56} className={s.ts} style={{fill: OK, fontWeight: 600}}>
              객체는 남아 있음
            </text>
            <text x={RX + 10} y={BOX_Y + 69} className={s.ts} style={{fill: OK, fontWeight: 600}}>
              매일 02:00 Job을 계속 만듦
            </text>
          </g>

          <text x={W / 2} y={BOX_Y + BOX_H + 28} textAnchor="middle" className={s.ts}>
            깨지는 것은 옛 버전으로 말을 거는 파일·chart·클라이언트
          </text>
          <text x={W / 2} y={BOX_Y + BOX_H + 44} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
            그래서 업그레이드 당일이 아니라 그 파일을 다시 apply하는 날 드러납니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
