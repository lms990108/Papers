import React, {useEffect, useRef, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {outSize, num} from './util';

// LeNet-5가 층을 지나며 (채널, 세로, 가로)가 어떻게 바뀌는지 보여 주는 단계 애니메이션.
// 기본은 2D(상자 한 장 = 맵 한 장, 겹친 장수 = 맵 수), '입체로 보기'를 누르면 같은 체인을 CSS 3D 상자(두께 = 채널 수)로 보여 준다.
// 모든 숫자는 본문 층별 표와 같다. 한 변은 outSize(N, K)로, 파라미터와 연결은 본문의 식 그대로 계산한다.

const S1 = outSize(32, 5); // C1: 28
const H2 = outSize(S1, 2, 2); // S2: 14 (창 2, 보폭 2)
const H3 = outSize(H2, 5); // C3: 10
const H4 = outSize(H3, 2, 2); // S4: 5
const H5 = outSize(H4, 5); // C5: 1

// C3 파라미터: 논문의 부분 연결. 3장을 보는 맵 6개, 4장을 보는 맵 9개, 6장을 모두 보는 맵 1개.
const C3_PARAMS = 6 * (3 * 25 + 1) + 9 * (4 * 25 + 1) + (6 * 25 + 1);
const C1_PARAMS = (5 * 5 + 1) * 6;
const C5_PARAMS = (16 * 25 + 1) * 120;
const F6_PARAMS = (120 + 1) * 84;

const STAGES = [
  {name: '입력', c: 1, h: 32, op: '흑백 이미지', params: null, conn: null},
  {name: 'C1', c: 6, h: S1, op: '5×5 kernel 6장', params: C1_PARAMS, conn: C1_PARAMS * S1 * S1},
  {name: 'S2', c: 6, h: H2, op: '2×2 서브샘플링', params: 2 * 6, conn: H2 * H2 * 5 * 6},
  {name: 'C3', c: 16, h: H3, op: '5×5 kernel 16장', params: C3_PARAMS, conn: H3 * H3 * C3_PARAMS},
  {name: 'S4', c: 16, h: H4, op: '2×2 서브샘플링', params: 2 * 16, conn: H4 * H4 * 5 * 16},
  {name: 'C5', c: 120, h: H5, op: '5×5 kernel 120장', params: C5_PARAMS, conn: C5_PARAMS},
  {name: 'F6', c: 84, h: 1, op: '완전 연결 120→84', params: F6_PARAMS, conn: F6_PARAMS},
  {name: '출력', c: 10, h: 1, op: 'RBF 84→10', params: 0, conn: 84 * 10},
];
const LAST = STAGES.length - 1;
const TOTAL_PARAMS = STAGES.reduce((a, t) => a + t.params, 0);
const TOTAL_CONN = STAGES.reduce((a, t) => a + t.conn, 0);
const VEC_FROM = 5; // C5부터는 가로세로가 1×1이라 막대로 그린다

const shape = (t) => `(${t.c}, ${t.h}, ${t.h})`;
const NOTES = [
  `입력: 32×32 흑백 이미지입니다. 색 정보가 없는 흑백이라 채널은 1장이고, 모양은 ${shape(STAGES[0])}입니다. 지금 층의 상자는 주황, 이미 지나온 층은 파랑, 아직 오지 않은 층은 흐린 선입니다. 자동으로 한 층씩 넘어가니, 천천히 보려면 일시정지를 누르세요.`,
  `C1: 5×5 kernel 6장으로 합성곱합니다. 5칸짜리 도장이 32칸 위에 놓일 자리는 32 − 5 + 1 = ${S1}곳이라 한 변이 ${S1}이 되고, 도장이 6장이라 맵도 6장입니다. 모양이 ${shape(STAGES[0])}에서 ${shape(STAGES[1])}이 됩니다. 도장 하나는 값 25개와 바이어스 1개로 26개이고 6장이니 파라미터는 26 × 6 = ${num(C1_PARAMS)}개입니다. 연결은 26 × ${S1 * S1} × 6 = ${num(STAGES[1].conn)}개인데, 같은 도장 값을 맵의 ${S1 * S1}칸이 함께 쓰므로 배울 숫자는 ${num(C1_PARAMS)}개뿐입니다.`,
  `S2: 2×2 서브샘플링으로 줄입니다. 2×2 덩어리 네 칸이 한 칸으로 요약되어 한 변이 ${S1}에서 ${H2}가 됩니다. 맵 수는 6장 그대로라 ${shape(STAGES[1])}에서 ${shape(STAGES[2])}가 됩니다. 학습 숫자는 맵마다 계수 1개와 바이어스 1개라 2 × 6 = 12개이고, 연결은 칸마다 5개씩이라 ${H2 * H2}칸 × 5 × 6장 = ${num(STAGES[2].conn)}개입니다.`,
  `C3: 5×5 kernel 16장으로 합성곱합니다. ${H2} − 5 + 1 = ${H3}이라 한 변이 ${H3}이 되고, 맵은 6장에서 16장으로 늘어 ${shape(STAGES[3])}이 됩니다. 크기는 줄고 맵 수는 늘었습니다. 논문의 C3는 S2의 6장을 전부 보지 않고 맵마다 일부만 골라 보기 때문에 파라미터는 ${num(C3_PARAMS)}개이고, 연결은 ${H3 * H3} × ${num(C3_PARAMS)} = ${num(STAGES[3].conn)}개입니다.`,
  `S4: 다시 2×2 서브샘플링입니다. 한 변이 ${H3}에서 ${H4}로 줄고 맵 16장은 그대로라 ${shape(STAGES[4])}입니다. 파라미터는 2 × 16 = 32개, 연결은 ${H4 * H4} × 5 × 16 = ${num(STAGES[4].conn)}개입니다.`,
  `C5: 5×5 kernel 120장으로 합성곱합니다. 입력 맵이 ${H4}×${H4}라 도장이 놓일 자리는 딱 한 곳이고, ${H4} − 5 + 1 = ${H5}이라 결과가 1×1입니다. 맵 120장은 곧 숫자 120개이고, 모양은 ${shape(STAGES[5])}입니다. 그래서 상자가 가는 막대가 되었습니다. S4의 16장 전체(16 × 25 = 400칸)와 바이어스를 보니 파라미터는 401 × 120 = ${num(C5_PARAMS)}개이고, 한 자리에서만 계산해 공유가 없으니 연결도 ${num(C5_PARAMS)}개입니다.`,
  `F6: 완전 연결층으로 120개를 84개로 바꿉니다. 더 이상 도장을 옮기지 않고, 출력 칸 84개가 입력 120개와 바이어스에 모두 이어집니다. 가로세로는 1×1로 치고 모양을 ${shape(STAGES[6])}로 적습니다. 파라미터와 연결은 둘 다 (120 + 1) × 84 = ${num(F6_PARAMS)}개입니다.`,
  `출력: 숫자 10개를 냅니다. 84개 값을 클래스마다 가진 기준 그림과 견주는 RBF 방식이고, 연결은 84 × 10 = 840개입니다. 기준 그림은 학습하지 않고 고정이라 학습하는 파라미터는 없습니다. 여기까지 파라미터를 모두 더하면 ${num(TOTAL_PARAMS)}개, 연결은 ${num(TOTAL_CONN)}개입니다.`,
];

const mix = (c, p) => `color-mix(in srgb, ${c} ${p}%, transparent)`;
const solid = (c, p) => `color-mix(in srgb, ${c} ${p}%, var(--ifm-background-surface-color))`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FUTURE = 'var(--ifm-color-emphasis-500)';
const hue = (j, i) => (j === i ? 'var(--vb)' : j < i ? 'var(--va)' : FUTURE);
const tone = (j, i) => (j === i ? 35 : j < i ? 22 : 8);

const K = 1.2; // 한 칸(맵의 칸 하나, 채널 한 장)당 px. 2D와 3D가 같다.
const STEP_MS = 6000;

// ---- 2D 좌표 설계 (viewBox 480 × 214) ----
// 열 중심 x = 34 + 58 × i (34 ~ 440). 바닥선 B = 176에 모든 상자의 아래를 맞춘다.
// 맵 한 장의 한 변 = 한 변 × K px(입력 38.4, C1 33.6, S2 16.8, C3 12, S4 6). 맵 수만큼(최대 6장) 오른쪽 위로 3px씩 어긋나게 겹친다.
// 열 사이 빈 틈은 가장 좁은 곳이 14.5px이라 화살표(너비 5px)가 들어간다.
// C5부터는 가로 6px 막대, 높이 = 숫자 개수 × K(144, 100.8, 12). 이름은 B+16, 모양은 B+31, 장수 표시는 상자 위 5px.
const VW = 480;
const VH = 214;
const X0 = 34;
const PITCH = 58;
const B = 176;
const OFF = 3;
const colX = (i) => X0 + PITCH * i;

function sheetsOf(t) {
  return Math.min(t.c, 6);
}
function extent(t, i) {
  const vec = i >= VEC_FROM;
  const w = vec ? 6 : t.h * K + (sheetsOf(t) - 1) * OFF;
  return [colX(i) - w / 2, colX(i) + w / 2];
}

function Column2D({t, i, cur, still}) {
  const col = hue(i, cur);
  const vec = i >= VEC_FROM;
  const tr = still ? 'none' : 'fill 500ms, stroke 500ms';
  const fillStyle = {fill: solid(col, tone(i, cur)), stroke: col, transition: tr};
  const cx = colX(i);
  const [left] = extent(t, i);
  let top;
  const body = [];
  if (vec) {
    const h = t.c * K;
    top = B - h;
    body.push(<rect key="bar" x={cx - 3} y={top} width={6} height={h} rx={1} strokeWidth={1.5} style={fillStyle} />);
  } else {
    const side = t.h * K;
    const n = sheetsOf(t);
    top = B - side - (n - 1) * OFF;
    for (let m = n - 1; m >= 0; m -= 1) {
      body.push(<rect key={`s${m}`} x={left + m * OFF} y={B - side - m * OFF} width={side} height={side} strokeWidth={1.5} style={fillStyle} />);
    }
  }
  const active = i <= cur;
  return (
    <g style={{opacity: active ? 1 : 0.35, transition: still ? 'none' : 'opacity 500ms'}}>
      {body}
      <text x={cx} y={top - 5} textAnchor="middle" className={s.ts} style={{fontSize: 11.5, fontWeight: i === cur ? 700 : 400}}>
        {vec ? t.c : `×${t.c}장`}
      </text>
      <text x={cx} y={B + 16} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700, fill: i === cur ? 'var(--vb)' : 'var(--ifm-font-color-base)'}}>
        {t.name}
      </text>
      <text x={cx} y={B + 31} textAnchor="middle" className={s.ts} style={{fontSize: 11.5}}>
        {t.c}×{t.h}×{t.h}
      </text>
    </g>
  );
}

// ---- 3D ----
const X3 = 56; // 열 간격(장면 단위)
const LABEL_Y = 36;
const SCENE_H = 270;

function Face({w, h, tf, color, pct, still}) {
  return (
    <div
      style={{
        position: 'absolute',
        width: w,
        height: h,
        boxSizing: 'border-box',
        border: '1px solid',
        borderColor: color,
        background: mix(color, pct),
        transform: tf,
        transition: still ? 'none' : 'background 500ms, border-color 500ms',
      }}
    />
  );
}

// 가로 w, 세로 h, 두께 d인 상자. 중심이 (x, 0)이고, 각 면은 중심에서 반 치수만큼 떨어뜨려 세운다.
function Cuboid({x, w, h, d, color, pct, still}) {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  return (
    <div style={{position: 'absolute', left: '50%', top: '50%', width: w, height: h, transformStyle: 'preserve-3d', transform: `translate3d(${x - hw}px, ${-hh}px, 0)`}}>
      <Face w={w} h={h} tf={`translateZ(${hd}px)`} color={color} pct={pct} still={still} />
      <Face w={w} h={h} tf={`translateZ(${-hd}px)`} color={color} pct={pct} still={still} />
      <div style={{position: 'absolute', left: hw - hd, top: 0, width: d, height: h, transformStyle: 'preserve-3d'}}>
        <Face w={d} h={h} tf={`rotateY(-90deg) translateZ(${hw}px)`} color={color} pct={pct} still={still} />
        <Face w={d} h={h} tf={`rotateY(90deg) translateZ(${hw}px)`} color={color} pct={pct} still={still} />
      </div>
      <div style={{position: 'absolute', left: 0, top: hh - hd, width: w, height: d, transformStyle: 'preserve-3d'}}>
        <Face w={w} h={d} tf={`rotateX(90deg) translateZ(${hh}px)`} color={color} pct={pct} still={still} />
        <Face w={w} h={d} tf={`rotateX(-90deg) translateZ(${hh}px)`} color={color} pct={pct} still={still} />
      </div>
    </div>
  );
}

export default function LenetVolumes() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const [mode, setMode] = useState('2d');
  const [yaw, setYaw] = useState(-30);
  const [pitch, setPitch] = useState(-14);
  const [scale, setScale] = useState(1);
  const [grabbing, setGrabbing] = useState(false);
  const wrap = useRef(null);
  const drag = useRef(null);

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setStill(reduce);
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setI((v) => (v >= LAST ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  useEffect(() => {
    if (mode !== '3d') return undefined;
    const el = wrap.current;
    if (!el) return undefined;
    const fit = () => setScale(clamp(el.clientWidth / 500, 0.55, 1.6));
    fit();
    let ro = null;
    try {
      ro = new ResizeObserver(fit);
      ro.observe(el);
    } catch (e) {
      ro = null;
    }
    return () => {
      if (ro) ro.disconnect();
    };
  }, [mode]);

  const onDown = (e) => {
    drag.current = {x: e.clientX, y: e.clientY, yaw, pitch};
    setGrabbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* 지원하지 않는 환경 */
    }
  };
  const onMove = (e) => {
    if (!drag.current) return;
    setYaw(drag.current.yaw + (e.clientX - drag.current.x) * 0.5);
    setPitch(clamp(drag.current.pitch - (e.clientY - drag.current.y) * 0.4, -80, 80));
  };
  const onUp = () => {
    drag.current = null;
    setGrabbing(false);
  };

  const cur = Math.min(i, LAST);
  const t = STAGES[cur];
  const is3d = mode === '3d';

  return (
    <Viz
      title="LeNet-5의 층을 따라 (채널, 세로, 가로)가 바뀌는 모습"
      caption="입력부터 출력까지 한 층씩 자동으로 넘어갑니다. 2D에서는 한 장의 크기가 맵 한 장의 가로세로이고, 겹쳐 그린 장수가 맵 수(채널)입니다. 맵이 6장을 넘으면 6장까지만 겹쳐 그리고 ×16장처럼 숫자로 적었습니다. 입체에서는 같은 크기의 칸으로 채널 수를 두께로 그립니다(끌어서 돌려 볼 수 있습니다). 숫자는 본문 층별 표와 같습니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, cur - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(LAST, cur + 1)); }}>Next</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <span className={s.ts}>{cur + 1} / {STAGES.length}단계: {t.name}</span>
      </Controls>
      <Controls>
        <span className={s.ts}>보기</span>
        <Btn on={!is3d} onClick={() => setMode('2d')}>2D</Btn>
        <Btn on={is3d} onClick={() => setMode('3d')}>입체로 보기</Btn>
        {is3d ? (
          <>
            <Btn onClick={() => setYaw(yaw - 20)}>◀ 돌리기</Btn>
            <Btn onClick={() => setYaw(yaw + 20)}>돌리기 ▶</Btn>
            <Btn onClick={() => { setYaw(-30); setPitch(-14); }}>시점 되돌리기</Btn>
          </>
        ) : null}
      </Controls>

      {!is3d ? (
        <svg viewBox={`0 0 ${VW} ${VH}`} className={s.svg} style={{maxWidth: 480}} role="img" aria-label="입력 32×32부터 C1 28×28, S2 14×14, C3 10×10, S4 5×5, C5 1×1, F6, 출력까지 층마다 상자 크기가 바뀌는 그림">
          {STAGES.slice(0, LAST).map((_, j) => {
            const gap = extent(STAGES[j + 1], j + 1)[0] - extent(STAGES[j], j)[1];
            const mx = extent(STAGES[j], j)[1] + gap / 2;
            return (
              <path key={`a${j}`} d={`M ${mx - 2.5} ${B - 9} L ${mx + 2.5} ${B - 4} L ${mx - 2.5} ${B + 1}`} fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{stroke: j < cur ? 'var(--va)' : 'var(--ifm-color-emphasis-400)', transition: still ? 'none' : 'stroke 500ms'}} />
            );
          })}
          {STAGES.map((st, j) => (
            <Column2D key={st.name} t={st} i={j} cur={cur} still={still} />
          ))}
        </svg>
      ) : (
        <div
          ref={wrap}
          role="img"
          aria-label="LeNet-5의 입력부터 출력까지 층마다 채널 수를 두께로 그린 입체 상자들"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          style={{position: 'relative', height: SCENE_H, overflow: 'hidden', perspective: 1100, touchAction: 'pan-y', cursor: grabbing ? 'grabbing' : 'grab', userSelect: 'none'}}
        >
          <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `scale(${scale}) rotateX(${pitch}deg) rotateY(${yaw}deg)`}}>
            {STAGES.map((st, j) => {
              const x = (j - 3.5) * X3;
              const col = hue(j, cur);
              return (
                <React.Fragment key={st.name}>
                  <Cuboid x={x} w={Math.max(st.h * K, 4)} h={Math.max(st.h * K, 4)} d={Math.max(st.c * K, 2.5)} color={col} pct={tone(j, cur)} still={still} />
                  <div
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: '50%',
                      width: 50,
                      marginLeft: -25,
                      textAlign: 'center',
                      fontSize: 12 / scale,
                      lineHeight: 1.2,
                      fontWeight: j === cur ? 700 : 400,
                      color: j === cur ? 'var(--vb)' : 'var(--ifm-font-color-base)',
                      opacity: j <= cur ? 1 : 0.45,
                      transform: `translate3d(${x}px, ${LABEL_Y}px, 0) rotateY(${-yaw}deg) rotateX(${-pitch}deg)`,
                    }}
                  >
                    {st.name}
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      <Stats>
        <Stat label="지금 층" value={t.name} />
        <Stat label="출력 모양 (채널, 세로, 가로)" value={shape(t)} tone="good" />
        <Stat label="연산" value={t.op} />
        <Stat label="파라미터" value={t.params === null ? '없음' : t.name === '출력' ? '고정' : num(t.params)} />
        <Stat label="연결" value={t.conn === null ? '없음' : num(t.conn)} />
      </Stats>
      <Note>{NOTES[cur]}</Note>
      <Note>
        {is3d
          ? `입체 보기: 상자의 앞면이 맵 한 장의 크기이고 두께가 맵 수입니다. 같은 길이는 어느 방향이든 같은 px이고(한 칸 = ${K}px), 1×1이나 채널 1장처럼 너무 가는 부분은 보이도록 조금 굵게 그렸습니다. 지금은 ${t.name}의 상자가 ${t.c}장 두께에 ${t.h}×${t.h} 앞면입니다.`
          : `2D 보기: 상자 한 장이 맵 한 장입니다. ${cur >= VEC_FROM ? `지금은 ${t.name}의 맵 ${t.c}장이 모두 1×1이라, ${t.c}개의 숫자가 막대 하나로 그려졌습니다. 막대가 길수록 숫자가 많습니다.` : `지금은 ${t.name} 층이 ${t.h}×${t.h} 맵 ${t.c}장입니다.`}`}
      </Note>
    </Viz>
  );
}
