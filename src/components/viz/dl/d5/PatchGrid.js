import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 본문 표의 네 경우: [이미지 한 변, 패치 한 변]
const CASES = [
  [224, 32],
  [224, 16],
  [224, 8],
  [448, 16],
];
const BASE_N = 197; // 224 x 224, 패치 16: 분류 token 포함 197개
const BASE = BASE_N * BASE_N;
const comma = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// 오른쪽 표 그림: 기준 197 x 197 한 변을 REF로 그린다. 가장 큰 경우(785)도 300 안에 들어간다.
const REF = 68;
const OX = 12;
const OY = 12;

// 그림 대신 쓰는 설명용 장면 (300 x 300)
function Scene() {
  return (
    <g>
      <rect x="0" y="0" width="300" height="300" fill="var(--va)" fillOpacity="0.22" />
      <circle cx="225" cy="70" r="34" fill="var(--vb)" fillOpacity="0.9" />
      <path d="M0 300 L0 225 Q90 165 180 220 T300 205 L300 300 Z" fill="var(--vok)" fillOpacity="0.6" />
      <rect x="70" y="180" width="76" height="64" fill="var(--vc)" fillOpacity="0.7" />
      <polygon points="58,180 108,138 158,180" fill="var(--vbad)" fillOpacity="0.65" />
    </g>
  );
}

export default function PatchGrid() {
  const [ci, setCi] = useState(2);
  const [size, P] = CASES[ci];
  const {tipProps, tipLayer} = useSvgTip();

  const k = size / P;
  const N = k * k;
  const n = N + 1;
  const ratio = (n * n) / BASE;
  const cell = 300 / k;
  const side = (n / BASE_N) * REF; // 면적이 n²에 비례하는 정사각형

  const lines = [];
  for (let i = 0; i <= k; i += 1) {
    lines.push(<line key={`h${i}`} x1="0" y1={i * cell} x2="300" y2={i * cell} />);
    lines.push(<line key={`v${i}`} x1={i * cell} y1="0" x2={i * cell} y2="300" />);
  }

  return (
    <Viz
      title="이미지를 패치 격자로 자르면 어텐션 표가 얼마나 커지나"
      caption="왼쪽은 이미지를 패치 격자로 자른 모습입니다(장면은 설명용 그림). 오른쪽은 그 token들의 어텐션 표(헤드 하나, 층 하나)를 칸 수에 비례하는 면적의 정사각형으로 그린 것입니다. 점선은 224, 패치 16일 때의 표(197×197)입니다. 분류 token 1개는 맨 앞에 붙은 것으로 세므로, 분류 token을 뺀 본문 표의 칸 수보다 조금 큽니다."
    >
      <Controls>
        {CASES.map(([sz, p], i) => (
          <Btn key={i} on={ci === i} onClick={() => setCi(i)}>
            {sz}×{sz}, 패치 {p}
          </Btn>
        ))}
      </Controls>
      <div className={s.tipWrap}>
      <div className={s.two}>
        <svg
          viewBox="0 0 300 300"
          className={s.svg}
          role="img"
          aria-label={`${size}×${size} 이미지를 ${P}×${P} 패치로 잘라 가로 ${k}개, 세로 ${k}개, 모두 ${N}개의 패치를 만든 그림`}
        >
          <g {...tipProps(`${size}×${size} 이미지를 ${P}×${P} 픽셀씩 잘라 가로 ${k}개, 세로 ${k}개로 나눈 모습입니다. 장면은 설명용 그림입니다.`)}>
            <Scene />
            <g stroke="var(--ifm-font-color-base)" strokeOpacity={k > 24 ? 0.4 : 0.6} strokeWidth={k > 24 ? 0.5 : 0.8}>
              {lines}
            </g>
            <rect x={0} y={0} width="300" height="300" fill="none" pointerEvents="all" />
          </g>
          <g {...tipProps(`패치 하나입니다. 가로 ${P}픽셀, 세로 ${P}픽셀이라 ${comma(P * P)}픽셀이 들어 있고, 이 패치 하나가 token 하나가 됩니다. 패치는 모두 ${comma(N)}개입니다.`)}>
            <rect x={0} y={0} width={cell} height={cell} fill="var(--vb)" fillOpacity="0.55" stroke="var(--vb)" strokeWidth="2" />
            <rect x={-3} y={-3} width={cell + 6} height={cell + 6} fill="none" stroke="transparent" pointerEvents="all" />
          </g>
        </svg>
        <svg
          viewBox="0 0 300 300"
          className={s.svg}
          role="img"
          aria-label={`token ${n}개의 어텐션 표 ${n}×${n}칸, 모두 ${comma(n * n)}칸으로 기준(224, 패치 16)의 ${fmt(ratio, 1)}배 면적`}
        >
          <g {...tipProps(`지금 고른 경우의 어텐션 표입니다. token이 ${comma(n)}개(패치 ${comma(N)}개와 분류 token 1개)라서 ${comma(n)} × ${comma(n)} = ${comma(n * n)}칸이고, 면적이 칸 수에 비례합니다.`)}>
            <rect x={OX} y={OY} width={side} height={side} fill="var(--va)" fillOpacity="0.3" stroke="var(--va)" strokeWidth="2" />
          </g>
          <g {...tipProps('기준이 되는 표입니다. 224×224 이미지를 패치 16으로 자르면 token이 196 + 1 = 197개이고, 표는 197 × 197 = 38,809칸입니다.')}>
            <rect
              x={OX}
              y={OY}
              width={REF}
              height={REF}
              fill="none"
              stroke="var(--ifm-font-color-base)"
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
            <rect x={OX - 3} y={OY - 3} width={REF + 6} height={REF + 6} fill="none" stroke="transparent" strokeWidth="6" pointerEvents="stroke" />
            <text x={OX + 4} y={OY + REF + 15} className={s.ts}>
              점선: 기준 197×197
            </text>
            <TipMark x={OX + 4} y={OY + REF + 15} text="점선: 기준 197×197" size={11.5} anchor="start" />
          </g>
          <g {...tipProps('지금 고른 경우의 token 수 n을 두 번 곱한 값입니다. 표의 한 변이 n칸이라 칸 수는 n × n입니다.')}>
            <text x="150" y="294" textAnchor="middle" className={s.ts}>
              현재 {n} × {n} = {comma(n * n)}칸
            </text>
            <TipMark x={150} y={294} text={`현재 ${n} × ${n} = ${comma(n * n)}칸`} size={11.5} />
          </g>
        </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="패치 한 변(픽셀 수)" value={P} />
        <Stat label="token 수 n (분류 token 포함)" value={comma(n)} />
        <Stat label="어텐션 표 칸 수 n²" value={comma(n * n)} tone={ratio > 1 ? 'bad' : undefined} />
        <Stat label="224, 패치 16 대비" value={`${fmt(ratio, 1)}배`} tone={ratio > 1 ? 'bad' : undefined} />
      </Stats>
      <Note>
        이미지 한 변이 {size}픽셀이고 패치 한 변이 {P}픽셀이라 한 줄에 {size} ÷ {P} = {k}개, 패치는 {k} × {k} = {comma(N)}개이고 분류 token을 더하면 n = {comma(n)}입니다. 표는 n × n칸이라 기준의 {fmt(ratio, 1)}배입니다.
        {ratio > 1.05
          ? ' 파란 사각형이 점선 밖으로 얼마나 커졌는지 보세요.'
          : ratio < 0.95
            ? ' 파란 사각형이 점선 안으로 줄었습니다.'
            : ' 기준과 같은 크기라 파란 사각형이 점선과 겹칩니다.'}
      </Note>
    </Viz>
  );
}
