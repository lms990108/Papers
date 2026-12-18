import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 문제 상황 그림. 질의 로그를 인덱스 하나에 계속 쌓을 때(위)와 7일마다 새 인덱스로 나눌 때(아래)를 비교한다.
// 위: 막대 하나가 100일치 로그. 90일 넘은 앞부분은 delete_by_query로 삭제 표시만 되고 merge 전까지 공간을 차지한다.
// 아래: 칸 하나가 backing index 하나(7일치). 90일 넘은 칸은 DELETE 한 번으로 통째로 사라진다.
// 숫자는 설명용: 하루 3.5GB(primary), 7일이면 24.5GB.

const W = 460;
const H = 330;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X0 = 20;
const X1 = 440;
const DAYS = 98; // 14주
const dx = (d) => X0 + ((X1 - X0) * d) / DAYS;

export default function LifecycleSnapshotOneIndex() {
  const {tipProps, tipLayer} = useSvgTip();
  const blue = 'var(--va)';
  const bad = 'var(--vbad)';
  const ok = 'var(--vok)';
  const oldEnd = dx(DAYS - 90); // 90일 넘은 부분의 끝

  const weeks = Array.from({length: 14}, (_, i) => i);

  return (
    <Viz
      title="질의 로그 98일치: 인덱스 하나에 쌓을 때와 7일마다 나눌 때"
      caption="위: 인덱스 하나에 쌓으면 90일이 지난 앞부분을 delete_by_query로 지워야 합니다. 문서마다 삭제 표시만 하고 공간은 merge가 끝나야 돌아옵니다. 아래: 7일마다 새 인덱스(backing index)로 넘기면 90일이 지난 인덱스를 통째로 지웁니다. 하루 3.5GB는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 rag-query-logs 인덱스 하나가 98일치 로그를 담은 긴 막대다. 왼쪽 8일치는 90일이 지나 삭제 표시만 된 빗금 영역이고, delete_by_query가 몇 시간 돌며 공간은 merge 뒤에 돌아온다. 아래쪽은 같은 기간을 7일짜리 backing index 14개로 나눈 모습이다. 가장 왼쪽 인덱스 하나가 90일이 지나 DELETE 한 번으로 사라진다."
        >
          <defs>
            <pattern id="lsoi-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={tint(MUTED, 12)} />
              <line x1="0" y1="0" x2="0" y2="6" stroke={MUTED} strokeWidth="1.6" strokeOpacity="0.6" />
            </pattern>
          </defs>

          {/* 위 패널 */}
          <text x={X0} y={20} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            인덱스 하나: rag-query-logs
          </text>
          <g {...tipProps('rag-query-logs 인덱스 하나에 98일치, primary 기준 약 343GB가 들어 있습니다. shard 하나가 이만큼 커지면 노드를 옮기거나 복구하는 데 오래 걸립니다.')}>
            <rect x={X0} y={34} width={X1 - X0} height={40} rx={6} fill={tint(blue, 20)} stroke={blue} strokeWidth={1.4} pointerEvents="all" />
            <text x={(oldEnd + X1) / 2} y={58} textAnchor="middle" className={s.ts} style={{fontSize: 11}}>
              최근 90일 (지우면 안 됨)
            </text>
          </g>
          <g {...tipProps('90일이 지난 8일치(약 28GB)입니다. delete_by_query가 이 구간의 문서 약 1,400만 건에 하나씩 삭제 표시를 합니다. 표시만 할 뿐 디스크는 merge가 이 segment들을 다시 쓸 때까지 그대로입니다.')}>
            <rect x={X0} y={34} width={oldEnd - X0} height={40} rx={6} fill="url(#lsoi-hatch)" stroke={bad} strokeWidth={1.4} pointerEvents="all" />
          </g>
          <line x1={oldEnd} y1={28} x2={oldEnd} y2={80} stroke={bad} strokeDasharray="3 3" />
          <g {...tipProps('지울 구간을 찾고, 문서마다 삭제 표시를 하고, merge로 공간을 되찾기까지 CPU와 디스크 I/O를 씁니다. 그동안 검색과 색인도 느려집니다.')}>
            <rect x={X0} y={84} width={260} height={18} fill="none" pointerEvents="all" />
            <text x={X0} y={97} className={s.ts} style={{fontSize: 11, fill: bad, fontWeight: 600}}>
              delete_by_query: 수백만 건 삭제 표시 → merge 뒤에야 공간 회수
            </text>
          </g>
          <text x={X1} y={97} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
            합계 약 343GB
          </text>

          {/* 시간 축 */}
          <line x1={X0} y1={128} x2={X1} y2={128} stroke={MUTED} strokeWidth={1} />
          {[0, 28, 56, 84, 98].map((d) => (
            <g key={d}>
              <line x1={dx(d)} y1={124} x2={dx(d)} y2={132} stroke={MUTED} />
              <text x={dx(d)} y={145} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                {d === 98 ? '오늘' : `${98 - d}일 전`}
              </text>
            </g>
          ))}
          <text x={oldEnd} y={120} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: bad}}>
            90일 전
          </text>

          {/* 아래 패널 */}
          <text x={X0} y={182} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            7일마다 새 인덱스: data stream rag-query-logs
          </text>
          {weeks.map((i) => {
            const x = dx(i * 7) + 1;
            const w = dx(7) - dx(0) - 2;
            const isOld = i === 0;
            const isWrite = i === 13;
            const color = isOld ? bad : isWrite ? 'var(--vb)' : blue;
            const num = String(i + 1).padStart(6, '0');
            const tip = isOld
              ? `backing index ${num}: rollover된 지 90일이 지나 ILM이 DELETE 한 번으로 지웁니다. 24.5GB가 바로 돌아옵니다.`
              : isWrite
              ? `backing index ${num}: 지금 새 로그가 들어가는 write index입니다. 7일이 차면 rollover로 다음 인덱스에 자리를 넘깁니다.`
              : `backing index ${num}: 7일치, 약 24.5GB입니다. 더는 쓰지 않고 검색만 받습니다.`;
            return (
              <g key={i} {...tipProps(tip)}>
                <rect
                  x={x}
                  y={196}
                  width={w}
                  height={40}
                  rx={4}
                  fill={isOld ? 'url(#lsoi-hatch)' : tint(color, 22)}
                  stroke={color}
                  strokeWidth={1.3}
                  pointerEvents="all"
                />
                <text x={x + w / 2} y={220} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
                  {i + 1}
                </text>
              </g>
            );
          })}
          <g {...tipProps('지울 때가 된 인덱스를 통째로 지우면 파일이 바로 사라집니다. 삭제 표시도 merge도 필요 없습니다.')}>
            <rect x={X0} y={244} width={200} height={34} fill="none" pointerEvents="all" />
            <text x={X0} y={257} className={s.ts} style={{fontSize: 11, fill: ok, fontWeight: 600}}>
              DELETE .ds-…-000001
            </text>
            <TipMark x={X0} y={257} text="DELETE .ds-…-000001" size={11} bold anchor="start" dy={3} />
            <text x={X0} y={273} className={s.ts} style={{fontSize: 10.5}}>
              한 번에 끝, 디스크 바로 회수
            </text>
          </g>
          <g {...tipProps('write index입니다. 앱은 rag-query-logs라는 이름에만 쓰고, 실제로는 가장 최근 backing index 하나에 들어갑니다.')}>
            <rect x={300} y={244} width={140} height={34} fill="none" pointerEvents="all" />
            <text x={X1} y={257} textAnchor="end" className={s.ts} style={{fontSize: 11, fill: 'var(--vb)', fontWeight: 600}}>
              14 = write index
            </text>
            <text x={X1} y={273} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
              칸 하나 = 7일 ≈ 24.5GB
            </text>
          </g>
          <text x={W / 2} y={310} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            남은 문제: 언제 넘기고 언제 지울지를 누가 챙기나 → ILM
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
