import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 0,1: 해시값 0~11을 서버 3대 → 4대로 나머지 연산. 2,3: 0~99 원 위의 consistent hashing.
// viewBox 600 x 270.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const COL = ['var(--va)', 'var(--vb)', 'var(--vc)', 'var(--vok)'];
const HASHES = Array.from({length: 12}, (_, i) => i);
const KEYS = [5, 20, 33, 50, 55, 68, 80, 95];
const BASE = [['A', 10], ['B', 40], ['C', 75]];
const NOTES = [
  '서버 3대입니다. 해시값을 3으로 나눈 나머지가 서버 번호라서 키 12개가 4개씩 들어갑니다.',
  '서버를 1대 늘려 4로 나누면 0, 1, 2만 제자리이고 나머지 9개(75%)는 다른 서버로 옮겨야 합니다. 굵은 테두리가 옮기는 키입니다.',
  '같은 서버 3대를 0~99의 원 위에 놓았습니다. 키는 자기 자리에서 시계 방향으로 처음 나오는 서버에 들어갑니다.',
  '서버 D를 60 자리에 넣습니다. 40과 60 사이의 키 50, 55만 C에서 D로 옮기고 나머지 6개는 그대로입니다.',
];

const owner = (k, servers) => {
  const sorted = servers.slice().sort((a, b) => a[1] - b[1]);
  return (sorted.find((v) => v[1] >= k) || sorted[0])[0];
};
const pos = (v, r) => {
  const a = (v / 100) * Math.PI * 2 - Math.PI / 2;
  return [200 + r * Math.cos(a), 135 + r * Math.sin(a)];
};
const colorOf = (name) => COL['ABCD'.indexOf(name)];

function Modulo({n}) {
  return (
    <g>
      {Array.from({length: n}, (_, i) => {
        const x = 20 + i * (560 / n);
        const w = 560 / n - 10;
        return (
          <g key={i}>
            <rect x={x} y={14} width={w} height={240} rx={8} fill="none" stroke={COL[i]} strokeWidth={1.5} />
            <text x={x + w / 2} y={36} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>서버 {i}</text>
            {HASHES.filter((h) => h % n === i).map((h, j) => {
              const moved = n === 4 && h % 3 !== h % 4;
              return (
                <g key={h}>
                  <rect x={x + 12} y={48 + j * 40} width={w - 24} height={30} rx={5} fill={tint(COL[h % 3], 22)} stroke={moved ? 'var(--ifm-font-color-base)' : LINE} strokeWidth={moved ? 2.5 : 1} />
                  <text x={x + w / 2} y={68 + j * 40} textAnchor="middle" className={s.t} style={{fontSize: 12}}>해시 {h}</text>
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

function Ring({add}) {
  const servers = add ? BASE.concat([['D', 60]]) : BASE;
  return (
    <g>
      <circle cx={200} cy={135} r={92} fill="none" stroke={LINE} strokeWidth={2} />
      <text x={200} y={132} textAnchor="middle" className={s.ts}>원의 자리 0~99</text>
      <text x={200} y={150} textAnchor="middle" className={s.ts}>시계 방향 →</text>
      {KEYS.map((k) => {
        const [x, y] = pos(k, 92);
        const [tx, ty] = pos(k, 72);
        const moved = add && owner(k, BASE) !== owner(k, servers);
        return (
          <g key={k}>
            <circle cx={x} cy={y} r={7} fill={colorOf(owner(k, servers))} stroke={moved ? 'var(--ifm-font-color-base)' : SURF} strokeWidth={moved ? 2.5 : 1} />
            <text x={tx} y={ty + 4} textAnchor="middle" className={s.ts}>{k}</text>
          </g>
        );
      })}
      {servers.map(([name, v]) => {
        const [x, y] = pos(v, 114);
        return (
          <g key={name}>
            <rect x={x - 20} y={y - 11} width={40} height={22} rx={5} fill={tint(colorOf(name), 25)} stroke={colorOf(name)} strokeWidth={1.5} />
            <text x={x} y={y + 4} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700}}>{name} {v}</text>
          </g>
        );
      })}
      {servers.map(([name], i) => (
        <g key={name}>
          <rect x={360} y={50 + i * 46} width={220} height={34} rx={6} fill={tint(colorOf(name), 14)} stroke={colorOf(name)} />
          <text x={374} y={72 + i * 46} className={s.t} style={{fontSize: 12}}>
            서버 {name}: 키 {KEYS.filter((k) => owner(k, servers) === name).join(', ')}
          </text>
        </g>
      ))}
    </g>
  );
}

export default function ShardingRehash() {
  const [step, setStep] = useState(0);
  return (
    <Viz title="서버를 늘리면 키가 얼마나 옮겨지나" caption="해시값과 원의 자리는 계산을 따라가기 위한 설명용 값입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(3, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step + 1} / 4</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 270" className={s.svg} role="img" aria-label={NOTES[step]}>
          {step < 2 ? <Modulo n={step === 0 ? 3 : 4} /> : <Ring add={step === 3} />}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
