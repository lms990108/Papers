import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 커밋을 처리 전에 하느냐 후에 하느냐에 따라 같은 장애(60개 처리 후 죽음)의 결과가 갈리는 정적 그림.
// 위 줄: poll → commit 1100 → 처리 1000~1059 → 죽음 → 1100부터 다시 읽음 → 1060~1099 40개 잃음.
// 아래 줄: poll → 처리 1000~1059 → 죽음(커밋 못 함) → 1000부터 다시 읽음 → 1000~1059 60개 다시 처리.
// 각 줄 아래에 offset 1000~1099 띠: 한 번 처리(--va), 잃음(--vbad), 두 번 처리(--vb).
// 좌표: viewBox 600 x 300. offset 띠는 x 150~550(offset 하나 4px).

const W = 600;
const H = 266;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-400)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const STRIP_X = 150;
const PX = 4; // offset 하나의 폭
const ox = (o) => STRIP_X + (o - 1000) * PX;

function Step({x, y, w, label, sub, color, tip, tipProps, dashed}) {
  return (
    <g {...tipProps(tip)}>
      <rect
        x={x}
        y={y}
        width={w}
        height={34}
        rx={6}
        fill={tint(color, 14)}
        stroke={color}
        strokeWidth={1.2}
        strokeDasharray={dashed ? '4 3' : undefined}
      />
      <text x={x + w / 2} y={y + 15} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + 15} text={label} size={11.5} bold />
      {sub ? (
        <text x={x + w / 2} y={y + 28} textAnchor="middle" className={s.ts}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Crash({x, y, tipProps}) {
  return (
    <g {...tipProps('여기서 indexer 파드가 OOMKilled로 죽습니다. 1000~1059 60개는 ES에 쓰였고 1060~1099 40개는 아직 처리하지 못했습니다.')}>
      <circle cx={x} cy={y + 17} r={14} fill={tint('var(--vbad)', 18)} stroke="var(--vbad)" strokeWidth={1.4} />
      <line x1={x - 6} y1={y + 11} x2={x + 6} y2={y + 23} stroke="var(--vbad)" strokeWidth={2} />
      <line x1={x + 6} y1={y + 11} x2={x - 6} y2={y + 23} stroke="var(--vbad)" strokeWidth={2} />
    </g>
  );
}

function Arrow({x1, x2, y}) {
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y} x2={x2 - 5} y2={y} stroke={LINE} strokeWidth={1.2} />
      <path d={`M ${x2 - 6} ${y - 4} L ${x2} ${y} L ${x2 - 6} ${y + 4} Z`} fill={LINE} />
    </g>
  );
}

function Strip({y, parts, tipProps}) {
  return (
    <g>
      {parts.map((p) => (
        <g key={p.from} {...tipProps(p.tip)}>
          <rect
            x={ox(p.from)}
            y={y}
            width={(p.to - p.from + 1) * PX}
            height={16}
            fill={tint(p.color, p.strong ? 45 : 25)}
            stroke={p.color}
            strokeWidth={1}
          />
          <text x={ox(p.from) + ((p.to - p.from + 1) * PX) / 2} y={y + 12} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontSize: 10.5}}>
            {p.label}
          </text>
        </g>
      ))}
      <text x={STRIP_X - 6} y={y + 12} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
        offset
      </text>
      <text x={ox(1000)} y={y + 28} textAnchor="start" className={s.ts} style={{fontSize: 10}}>
        1000
      </text>
      <text x={ox(1060)} y={y + 28} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
        1060
      </text>
      <text x={ox(1100)} y={y + 28} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
        1100
      </text>
    </g>
  );
}

export default function DeliverySemanticsCommitTimeline() {
  const {tipProps, tipLayer} = useSvgTip();
  const A = 34; // 위 줄 단계 y
  const B = 174; // 아래 줄 단계 y

  return (
    <Viz
      title="같은 장애, 커밋 시점에 따라 갈리는 결과"
      caption="indexer가 offset 1000~1099 묶음을 가져와 60개를 처리한 순간 죽습니다. 위: 가져오자마자 1100을 커밋했다면 다시 뜬 뒤 1100부터 읽어 1060~1099 40개를 잃습니다(at-most-once). 아래: 다 처리한 뒤 커밋하려 했다면 커밋이 나가지 않아 1000부터 다시 읽고 1000~1059 60개를 두 번 처리합니다(at-least-once). 단계 이름에 마우스를 올리면 설명이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="두 줄의 시간표. 위 줄은 poll, 커밋 1100, 처리 1000~1059, 죽음, 1100부터 다시 읽기 순서이고 offset 띠에서 1060~1099가 잃은 구간으로 빨갛게 표시된다. 아래 줄은 poll, 처리 1000~1059, 죽음, 커밋 못 함, 1000부터 다시 읽기 순서이고 offset 띠에서 1000~1059가 두 번 처리된 구간으로 주황색으로 표시된다."
        >
          {/* 위 줄 */}
          <text x={8} y={A - 12} className={s.t} style={{fontWeight: 700}}>
            처리 전에 커밋 (at-most-once)
          </text>
          <Step x={8} y={A} w={92} label="poll" sub="1000~1099" color="var(--va)" tipProps={tipProps} tip="poll: 0번 partition에서 offset 1000~1099 100개를 가져옵니다." />
          <Arrow x1={100} x2={116} y={A + 17} />
          <Step x={116} y={A} w={100} label="커밋 1100" sub="다음은 1100" color="var(--vok)" tipProps={tipProps} tip="커밋 1100: 처리하기 전에 '다음에 읽을 위치는 1100'이라고 Kafka에 남깁니다. 이제 이 100개는 처리했든 안 했든 끝난 것으로 기록됩니다." />
          <Arrow x1={216} x2={232} y={A + 17} />
          <Step x={232} y={A} w={120} label="처리" sub="1000~1059 완료" color="var(--va)" tipProps={tipProps} tip="처리: 이벤트마다 청크로 나누고 임베딩해 ES에 씁니다. 60개째까지 끝났습니다." />
          <Crash x={372} y={A} tipProps={tipProps} />
          <Arrow x1={388} x2={404} y={A + 17} />
          <Step x={404} y={A} w={188} label="재시작" sub="커밋된 1100부터 읽음" color={MUTED} tipProps={tipProps} tip="재시작: 새 파드는 마지막 커밋 1100부터 읽습니다. 1060~1099는 다시 볼 기회가 없습니다." />
          <Strip
            y={A + 50}
            tipProps={tipProps}
            parts={[
              {from: 1000, to: 1059, color: 'var(--va)', label: '한 번 처리 60개', tip: '1000~1059: 죽기 전에 처리해 ES에 들어갔습니다. 한 번씩 처리됐습니다.'},
              {from: 1060, to: 1099, color: 'var(--vbad)', strong: true, label: '잃음 40개', tip: '1060~1099: 커밋은 됐지만 처리되지 않았습니다. 오류도 남지 않아 문서가 색인에서 빠진 것을 아무도 모릅니다.'},
            ]}
          />

          {/* 구분선 */}
          <line x1={8} y1={146} x2={W - 8} y2={146} stroke="var(--ifm-color-emphasis-200)" strokeWidth={1} />

          {/* 아래 줄 */}
          <text x={8} y={B - 12} className={s.t} style={{fontWeight: 700}}>
            처리 후에 커밋 (at-least-once)
          </text>
          <Step x={8} y={B} w={92} label="poll" sub="1000~1099" color="var(--va)" tipProps={tipProps} tip="poll: 같은 100개를 가져옵니다. 이번에는 아직 커밋하지 않습니다." />
          <Arrow x1={100} x2={116} y={B + 17} />
          <Step x={116} y={B} w={120} label="처리" sub="1000~1059 완료" color="var(--va)" tipProps={tipProps} tip="처리: 60개째까지 ES에 썼습니다. 100개를 다 처리하면 1100을 커밋할 예정이었습니다." />
          <Crash x={256} y={B} tipProps={tipProps} />
          <Arrow x1={272} x2={288} y={B + 17} />
          <Step x={288} y={B} w={96} label="커밋 못 함" sub="여전히 1000" color="var(--vok)" dashed tipProps={tipProps} tip="커밋 못 함: 커밋 코드를 실행하기 전에 죽었습니다. Kafka에 남은 위치는 이전 묶음 뒤의 1000 그대로입니다." />
          <Arrow x1={384} x2={404} y={B + 17} />
          <Step x={404} y={B} w={188} label="재시작" sub="커밋된 1000부터 읽음" color={MUTED} tipProps={tipProps} tip="재시작: 새 파드는 1000부터 읽어 100개를 모두 처리합니다. 앞의 60개는 두 번째입니다." />
          <Strip
            y={B + 50}
            tipProps={tipProps}
            parts={[
              {from: 1000, to: 1059, color: 'var(--vb)', strong: true, label: '두 번 처리 60개', tip: '1000~1059: 죽기 전에 한 번, 재시작 뒤에 한 번 처리됩니다. 청크 ID가 매번 새로 만들어지면 ES에 두 벌이 들어갑니다.'},
              {from: 1060, to: 1099, color: 'var(--va)', label: '한 번 처리 40개', tip: '1060~1099: 재시작 뒤 처음으로 처리됩니다. 잃는 이벤트는 없습니다.'},
            ]}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
