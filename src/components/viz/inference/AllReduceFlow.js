import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// tensor parallelism: W의 열을 GPU 2장에 나눠 각자 부분 결과를 만들고, 서로 보내 더해 같은 [3, 7]을 만든다.
// 숫자는 본문과 같다. W = [[1, 2], [3, 4]], x = [1, 1].
// 단계 0: 각자 계산, 단계 1: 부분 결과 주고받기, 단계 2: 더하기.

const W = 460;
const H = 318;
const STEP_MS = 2400;
const LAST = 2;

const COLS = [[1, 3], [2, 4]];
const X = [1, 1];
const PART = COLS.map((c, i) => c.map((v) => v * X[i])); // 장마다 부분 결과
const TOTAL = [0, 1].map((r) => PART[0][r] + PART[1][r]); // [3, 7]

const mix = (c, p) => `color-mix(in srgb, var(${c}) ${p}%, transparent)`;
const TONE = ['--va', '--vb'];

const BY = 86; // GPU 상자 윗변
const BH = 200;
const BW = 200;
const BX = [4, 256];
const CELL = 26;

function Cells({x, y, vals, tone, strong, tp, tipFn}) {
  return (
    <g>
      {vals.map((v, i) => (
        <g key={i} {...(tp ? tp(tipFn(i, v)) : {})}>
          <rect
            x={x + i * (CELL + 2)}
            y={y}
            width={CELL}
            height={CELL}
            rx={4}
            fill={mix(tone, strong ? 34 : 22)}
            stroke={`var(${tone})`}
            strokeWidth={strong ? 2 : 1.2}
          />
          <text x={x + i * (CELL + 2) + CELL / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{v}</text>
        </g>
      ))}
    </g>
  );
}

const fmtV = (v) => `[${v.join(', ')}]`;

function Arrow({y, from, to, tone, on, label, labelY, tp, tip}) {
  const dir = to > from ? 1 : -1;
  const x1 = from + dir * 4;
  const x2 = to - dir * 4;
  const color = on ? `var(${tone})` : 'var(--ifm-color-emphasis-400)';
  return (
    <g {...(tp ? tp(tip) : {})}>
      <line x1={x1} y1={y} x2={x2 - dir * 6} y2={y} stroke={color} strokeWidth={on ? 2.5 : 1.5} strokeDasharray={on ? undefined : '4 4'} />
      <line x1={x1} y1={y} x2={x2} y2={y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
      <polygon points={`${x2},${y} ${x2 - dir * 9},${y - 5} ${x2 - dir * 9},${y + 5}`} fill={color} />
      {on ? (
        <text x={(from + to) / 2} y={labelY} textAnchor="middle" className={s.ts} style={{fill: color, fontWeight: 700}}>{label}</text>
      ) : null}
    </g>
  );
}

export default function AllReduceFlow() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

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
    const id = setInterval(() => setStep((v) => (v >= LAST ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const go = (v) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(LAST, v)));
  };

  const notes = [
    `각 GPU가 자기 몫을 계산했습니다. GPU 1은 W의 첫째 열 [1, 3]에 입력의 첫 칸 1을 곱해 ${fmtV(PART[0])}을, GPU 2는 둘째 열 [2, 4]에 둘째 칸 1을 곱해 ${fmtV(PART[1])}를 얻었습니다. 둘 다 Wx의 일부일 뿐이라 목표인 [3, 7]이 아닙니다.`,
    `서로 부분 결과를 보냅니다. GPU 1은 ${fmtV(PART[0])}을 GPU 2에게, GPU 2는 ${fmtV(PART[1])}를 GPU 1에게 보내므로 각 장이 상대의 값을 받습니다. 이 통신이 층을 지날 때마다 한 번씩 생깁니다.`,
    `각 GPU가 자기 값과 받은 값을 칸마다 더합니다. 1 + 2 = 3, 3 + 4 = 7이라 두 장 모두 ${fmtV(TOTAL)}을 갖고, 이것은 한 장이 W 전체로 계산한 Wx와 같습니다. 더하는 순서가 달라도 결과는 같습니다.`,
  ];
  const titles = ['1단계: 각자 자기 몫 계산', '2단계: 부분 결과 주고받기', '3단계: 더해서 같은 값 만들기'];

  const boxes = [0, 1].map((g) => {
    const x0 = BX[g];
    const tone = TONE[g];
    const own = PART[g];
    const got = PART[1 - g];
    const ord = g === 0 ? '첫째' : '둘째';
    return (
      <g key={g}>
        <g {...tipProps(`GPU ${g + 1}: 이 상자가 장 하나입니다. W의 ${ord} 열만 갖고 있어서 혼자서는 Wx 전체를 계산하지 못합니다.`)}>
          <rect x={x0} y={BY} width={BW} height={BH} rx={8} fill="var(--ifm-color-emphasis-100)" stroke={`var(${tone})`} strokeWidth={2} />
          <text x={x0 + 12} y={BY + 22} className={s.t} style={{fontWeight: 700, fill: `var(${tone})`}}>GPU {g + 1}</text>
          <TipMark x={x0 + 12} y={BY + 22} text={`GPU ${g + 1}`} bold anchor="start" />
        </g>

        <text x={x0 + 12} y={BY + 44} className={s.ts}>가진 몫: W의 {ord} 열</text>
        <Cells x={x0 + 12} y={BY + 52} vals={COLS[g]} tone={tone} tp={tipProps} tipFn={(i, v) => `W의 ${ord} 열의 ${i + 1}번째 값 ${v}입니다. GPU ${g + 1}만 이 열을 갖고 있습니다.`} />
        <g {...tipProps(`GPU ${g + 1}는 자기 열에 입력의 ${ord} 칸 ${X[g]}만 곱합니다. 입력의 나머지 칸은 다른 장의 몫이라 필요하지 않습니다.`)}>
          <text x={x0 + 78} y={BY + 70} className={s.ts}>× 입력의 {ord} 칸 {X[g]}</text>
          <TipMark x={x0 + 78} y={BY + 70} text={`× 입력의 ${ord} 칸 ${X[g]}`} size={11.5} anchor="start" dy={2.5} />
        </g>

        <g {...tipProps('자기 열에 입력 한 칸을 곱한 값입니다. Wx의 일부일 뿐이라 이것만으로는 목표 [3, 7]이 되지 않습니다.')}>
          <text x={x0 + 12} y={BY + 108} className={s.ts}>부분 결과</text>
          <TipMark x={x0 + 12} y={BY + 108} text="부분 결과" size={11.5} anchor="start" dy={2.5} />
        </g>
        <Cells x={x0 + 12} y={BY + 114} vals={own} tone={tone} strong={step === 1} tp={tipProps} tipFn={(i, v) => `부분 결과의 ${i + 1}번째 값 ${v}입니다. ${ord} 열의 ${COLS[g][i]}에 입력 ${X[g]}을 곱했습니다.`} />

        <g {...tipProps('상대 장이 보낸 부분 결과를 받아 내 부분 결과와 칸마다 더합니다. 그러면 두 장이 같은 값을 갖게 됩니다.')}>
          <text x={x0 + 12} y={BY + 164} className={s.ts}>내 값 + 받은 값</text>
          <TipMark x={x0 + 12} y={BY + 164} text="내 값 + 받은 값" size={11.5} anchor="start" dy={2.5} />
        </g>
        {step >= 2 ? (
          <g>
            <text x={x0 + 12} y={BY + 188} className={s.t}>{fmtV(own)} + {fmtV(got)}</text>
            <text x={x0 + 118} y={BY + 188} className={s.t}>=</text>
            <Cells x={x0 + 132} y={BY + 170} vals={TOTAL} tone="--vok" strong tp={tipProps} tipFn={(i, v) => `합친 값의 ${i + 1}번째 값 ${v}입니다. ${own[i]} + ${got[i]} = ${v}입니다. 두 장 모두 같은 값을 갖습니다.`} />
          </g>
        ) : (
          <g>
            <rect x={x0 + 12} y={BY + 170} width={BW - 24} height={22} rx={4} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeDasharray="4 3" />
            <text x={x0 + BW / 2} y={BY + 185} textAnchor="middle" className={s.ts} style={{opacity: 0.7}}>{step === 1 ? '받은 값을 더하면 채워집니다' : '아직 합치지 않음'}</text>
          </g>
        )}
      </g>
    );
  });

  return (
    <Viz
      title="tensor parallelism: 부분 결과를 주고받아 합치기"
      caption="설명용 장난감 크기입니다. GPU 2장, 값 2개이고, 숫자는 본문의 W와 x입니다. 장이 2장이라 서로 전부 보내는 방식으로 그렸고, 장이 많으면 값을 조각내 나누어 보내는 방식도 씁니다. 파랑은 GPU 1의 값, 주황은 GPU 2의 값, 초록은 합친 뒤의 값입니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => { if (!playing && step >= LAST) setStep(0); setPlaying(!playing); }}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => go(step - 1)}>이전 단계</Btn>
        <Btn onClick={() => go(step + 1)}>다음 단계</Btn>
      </Controls>
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="GPU 두 장이 W의 열을 나눠 갖고 각자 부분 결과를 계산한 뒤, 서로 부분 결과를 보내 더해 두 장 모두 같은 [3, 7]을 얻는 과정을 단계별로 보여 주는 그림">
          {/* 목표: 한 장이라면 계산했을 W x */}
          <text x={6} y={18} className={s.ts}>W의 열을 GPU 두 장에 나눠 둡니다</text>
          {[[1, 2], [3, 4]].map((row, r) =>
            row.map((v, c) => (
              <g key={`${r}${c}`} {...tipProps(`W의 ${r + 1}행 ${c + 1}열 값 ${v}입니다. ${c + 1}열 전체가 GPU ${c + 1}에 있습니다.`)}>
                <rect x={40 + c * 28} y={26 + r * 28} width={CELL} height={CELL} rx={4} fill={mix(TONE[c], 22)} stroke={`var(${TONE[c]})`} strokeWidth={1.2} />
                <text x={40 + c * 28 + CELL / 2} y={26 + r * 28 + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{v}</text>
              </g>
            ))
          )}
          <text x={8} y={58} className={s.t}>W =</text>
          <g {...tipProps('한 장이 W 전체로 계산했다면 나왔을 목표값입니다. 두 장이 나눠 계산해도 마지막에는 이 값이 되어야 합니다.')}>
            <text x={108} y={58} className={s.t}>× x = [1, 1] 이면 Wx = [3, 7]</text>
            <TipMark x={207} y={58} text="Wx = [3, 7]" anchor="start" dy={3} w={62} />
          </g>
          <text x={108} y={78} className={s.ts}>열 1은 GPU 1에, 열 2는 GPU 2에</text>

          {boxes}

          <Arrow y={BY + 128} from={BX[0] + BW} to={BX[1]} tone="--va" on={step === 1} label={fmtV(PART[0])} labelY={BY + 118} tp={tipProps} tip={`GPU 1이 부분 결과 ${fmtV(PART[0])}을 GPU 2에게 보냅니다. 이 통신이 층을 지날 때마다 한 번씩 생깁니다.`} />
          <Arrow y={BY + 150} from={BX[1]} to={BX[0] + BW} tone="--vb" on={step === 1} label={fmtV(PART[1])} labelY={BY + 172} tp={tipProps} tip={`GPU 2가 부분 결과 ${fmtV(PART[1])}를 GPU 1에게 보냅니다. 두 장이 서로 상대의 값을 받아야 같은 합을 만듭니다.`} />

          <text x={W / 2} y={H - 6} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{titles[step]}</text>
        </svg>
        {tipLayer}
      </div>
      <Stats>
        <Stat label="단계" value={`${step + 1} / ${LAST + 1}`} />
        <Stat label="GPU 한 장이 가진 W" value="4칸 중 2칸" />
        <Stat label="두 장의 결과" value={step >= 2 ? `같음 ${fmtV(TOTAL)}` : '아직 다름'} tone={step >= 2 ? 'good' : undefined} />
      </Stats>
      <Note>{notes[step]}</Note>
    </Viz>
  );
}
