import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 설정을 이미지에 구워 넣을 때(위: 환경마다 빌드, 이미지 2개)와 ConfigMap으로 뺄 때(아래: 이미지 1개 + 환경별 ConfigMap)를 비교하는 정적 그림.
// 색: 개발 환경은 파랑(--va), 운영 환경은 주황(--vb), 이미지는 보라(--vc).
// 좌표: viewBox 460 x 468. 위 패널 y 0~196, 구분선 y 204, 아래 패널 y 212부터.

const W = 460;
const H = 468;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const DEV = 'var(--va)';
const PROD = 'var(--vb)';
const IMG = 'var(--vc)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, label, sub, sub2, color, tip, bold = true, subColor}) {
  const cx = x + w / 2;
  const lines = [label, sub, sub2].filter(Boolean).length;
  const top = y + h / 2 - ((lines - 1) * 15) / 2 + 4;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={tint(color, 14)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={cx} y={top} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 500}}>
        {label}
      </text>
      <TipMark x={cx} y={top} text={label} bold={bold} dy={3} />
      {sub ? (
        <text x={cx} y={top + 16} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: subColor}}>
          {sub}
        </text>
      ) : null}
      {sub2 ? (
        <text x={cx} y={top + 31} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
          {sub2}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED, dash, tip}) {
  return (
    <g {...(tip || {})}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} strokeDasharray={dash} markerEnd="url(#cbiArrow)" />
      {tip ? <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={10} pointerEvents="stroke" /> : null}
    </g>
  );
}

export default function ConfigBakeVsInject() {
  const {tipProps, tipLayer} = useSvgTip();

  // 위 패널
  const SRC = {x: 16, y: 72, w: 112, h: 56};
  const IMG_A = {x: 232, y: 34, w: 212, h: 62};
  const IMG_B = {x: 232, y: 112, w: 212, h: 62};
  // 아래 패널
  const IMG1 = {x: 130, y: 234, w: 200, h: 48};
  const POD_D = {x: 16, y: 324, w: 196, h: 44};
  const POD_P = {x: 248, y: 324, w: 196, h: 44};
  const CM_D = {x: 16, y: 398, w: 196, h: 44};
  const CM_P = {x: 248, y: 398, w: 196, h: 44};

  return (
    <Viz
      title="설정을 이미지에 넣을 때와 이미지 밖에 둘 때"
      caption="위: 연동 주소 같은 설정을 이미지 안에 넣으면 개발용과 운영용 이미지를 따로 빌드해야 하고, 운영에 올라가는 이미지는 개발에서 시험한 이미지와 다른 파일이 됩니다. 아래: 설정을 ConfigMap으로 빼면 이미지 하나를 두 환경에 똑같이 올리고, 환경마다 다른 ConfigMap만 붙입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 소스 코드 하나를 개발용과 운영용으로 두 번 빌드해 설정이 다른 이미지 두 개가 생기는 모습이다. 아래 그림은 이미지 하나가 개발 파드와 운영 파드에 똑같이 쓰이고, 각 파드에는 환경별 ConfigMap이 붙는 모습이다."
        >
          <defs>
            <marker id="cbiArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널 ---------- */}
          <text x={CX} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            설정을 이미지 안에 넣을 때
          </text>
          <Arrow
            x1={SRC.x + SRC.w}
            y1={SRC.y + 18}
            x2={IMG_A.x - 2}
            y2={IMG_A.y + IMG_A.h / 2}
            tip={tipProps('개발용 빌드: 개발 주소가 적힌 설정 파일을 넣고 docker build를 한 번 돌립니다.')}
          />
          <Arrow
            x1={SRC.x + SRC.w}
            y1={SRC.y + SRC.h - 18}
            x2={IMG_B.x - 2}
            y2={IMG_B.y + IMG_B.h / 2}
            tip={tipProps('운영용 빌드: 운영 주소가 적힌 설정 파일로 바꿔 넣고 한 번 더 빌드합니다. 코드가 같아도 결과 이미지는 다른 파일입니다.')}
          />
          <text x={180} y={70} textAnchor="middle" className={s.ts}>빌드 ①</text>
          <text x={180} y={150} textAnchor="middle" className={s.ts}>빌드 ②</text>
          <Box
            {...SRC}
            label="소스 코드"
            sub="app.py, config.xml"
            color={MUTED}
            tip={tipProps('소스 코드: 코드는 하나입니다. 설정 파일까지 함께 이미지에 복사하면 설정이 바뀔 때마다 이미지를 다시 만들어야 합니다.')}
          />
          <Box
            {...IMG_A}
            label="이미지 ingest-api:dev"
            sub="AGENT_API = 개발 주소"
            color={DEV}
            tip={tipProps('개발용 이미지: 안에 개발 환경 주소가 들어 있습니다. 개발 클러스터에서는 이 이미지로 시험합니다.')}
          />
          <Box
            {...IMG_B}
            label="이미지 ingest-api:prod"
            sub="AGENT_API = 운영 주소"
            color={PROD}
            tip={tipProps('운영용 이미지: 안에 운영 주소가 들어 있습니다. 시험한 개발용 이미지와 다른 빌드 결과라서, 빌드 사이에 의존성 버전이 바뀌었다면 운영에서 처음 보는 문제가 생길 수 있습니다.')}
          />
          <g {...tipProps('설정이 하나 바뀌어도 두 이미지를 다시 빌드하고 다시 올려야 합니다. 비밀번호를 이미지에 넣었다면 이미지를 받을 수 있는 사람은 누구나 그 값을 꺼내 볼 수 있습니다.')}>
            <rect x={CX - 150} y={182} width={300} height={18} fill="none" pointerEvents="all" />
            <text x={CX} y={194} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: BAD}}>
              빌드 2번, 이미지 2개, 시험한 이미지 ≠ 운영 이미지
            </text>
          </g>

          <line x1={16} y1={210} x2={W - 16} y2={210} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널 ---------- */}
          <text x={CX} y={226} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            설정을 ConfigMap으로 뺄 때
          </text>
          <Arrow x1={IMG1.x + 50} y1={IMG1.y + IMG1.h} x2={POD_D.x + POD_D.w / 2} y2={POD_D.y - 2} color={IMG} />
          <Arrow x1={IMG1.x + IMG1.w - 50} y1={IMG1.y + IMG1.h} x2={POD_P.x + POD_P.w / 2} y2={POD_P.y - 2} color={IMG} />
          <Arrow x1={CM_D.x + CM_D.w / 2} y1={CM_D.y} x2={POD_D.x + POD_D.w / 2} y2={POD_D.y + POD_D.h + 2} color={DEV} />
          <Arrow x1={CM_P.x + CM_P.w / 2} y1={CM_P.y} x2={POD_P.x + POD_P.w / 2} y2={POD_P.y + POD_P.h + 2} color={PROD} />
          <text x={POD_D.x + POD_D.w / 2 + 8} y={390} className={s.ts} style={{fontSize: 10.5}}>붙임</text>
          <text x={POD_P.x + POD_P.w / 2 + 8} y={390} className={s.ts} style={{fontSize: 10.5}}>붙임</text>

          <Box
            {...IMG1}
            label="이미지 1개"
            sub="ingest-api:20261216.092613"
            color={IMG}
            tip={tipProps('이미지 하나: 설정이 들어 있지 않은 이미지를 한 번만 빌드합니다. 개발에서 시험한 바로 그 이미지를 운영에 올립니다.')}
          />
          <Box
            {...POD_D}
            label="개발 클러스터의 파드"
            color={DEV}
            tip={tipProps('개발 파드: 같은 이미지로 뜨고, 시작할 때 개발용 ConfigMap의 값을 환경변수나 파일로 받습니다.')}
          />
          <Box
            {...POD_P}
            label="운영 클러스터의 파드"
            color={PROD}
            tip={tipProps('운영 파드: 같은 이미지로 뜨고, 운영용 ConfigMap의 값을 받습니다. 이미지가 같으니 차이는 설정뿐입니다.')}
          />
          <Box
            {...CM_D}
            label="ConfigMap (개발)"
            sub="AGENT_API = 개발 주소"
            color={DEV}
            bold={false}
            tip={tipProps('개발용 ConfigMap: 개발 클러스터에만 있는 설정 묶음입니다. 값을 바꿔도 이미지는 다시 빌드하지 않습니다.')}
          />
          <Box
            {...CM_P}
            label="ConfigMap (운영)"
            sub="AGENT_API = 운영 주소"
            color={PROD}
            bold={false}
            tip={tipProps('운영용 ConfigMap: 이름과 키는 개발용과 같고 값만 다릅니다. 그래서 Deployment 매니페스트도 두 환경에서 같게 둘 수 있습니다.')}
          />
          <g {...tipProps('이미지는 한 번 빌드하고, 환경마다 다른 것은 ConfigMap 하나뿐입니다.')}>
            <rect x={CX - 120} y={450} width={240} height={18} fill="none" pointerEvents="all" />
            <text x={CX} y={462} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: OK}}>
              빌드 1번, 이미지 1개, 환경별 ConfigMap
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
