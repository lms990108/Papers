import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 매니페스트가 rag namespace에 들어오는 네 갈래 길 중 리뷰를 거치는 것은 하나뿐이고, 네 길이 모두 API 서버로 모인다는 것을 보여 주는 정적 그림.
// 색: 리뷰를 거치는 길은 초록(--vok), 거치지 않는 길은 빨강(--vbad), API 서버는 파랑(--va), admission 자리는 보라 점선(--vc).
// 좌표: viewBox 460 x 300. 왼쪽 길 상자 x 12~218, 오른쪽 API 서버 x 300~448.

const W = 460;
const H = 300;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const ACC = 'var(--va)';
const PURP = 'var(--vc)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const PX = 12;
const PW = 206;
const PH = 50;
const PATHS = [
  {
    y: 36,
    head: 'PR → 리뷰 → Argo CD',
    sub: '리뷰어가 눈으로 확인',
    ok: true,
    tip: '저장소에 PR을 올리면 리뷰어가 latest tag나 빠진 requests를 찾아 수정을 요청합니다. 그래도 사람은 놓칩니다. 주 40건 중 5%를 놓치면 주 2건이 그대로 들어갑니다.',
  },
  {
    y: 98,
    head: '장애 중 kubectl edit',
    sub: '리뷰 없음',
    ok: false,
    tip: '장애 대응 중에는 kubectl edit이나 kubectl set image로 클러스터를 바로 고칩니다. 이 변경은 PR을 거치지 않습니다.',
  },
  {
    y: 160,
    head: 'helm install 외부 차트',
    sub: '리뷰 없음',
    ok: false,
    tip: '외부에서 받은 Helm 차트는 그 안의 매니페스트를 팀이 리뷰하지 않은 채 설치되는 경우가 많습니다. 차트 기본값에 latest tag나 requests 없는 컨테이너가 있을 수 있습니다.',
  },
  {
    y: 222,
    head: '다른 팀 저장소의 배포',
    sub: '우리 리뷰어 밖',
    ok: false,
    tip: '같은 namespace에 다른 팀이 자기 저장소와 자기 리뷰 규칙으로 배포합니다. 우리 팀 리뷰어는 이 변경을 보지 못합니다.',
  },
];

const API = {x: 300, y: 36, w: 148, h: 236};
const ADM = {x: 312, y: 112, w: 124, h: 84};

export default function PolicyReviewGap() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="rag namespace로 들어오는 네 갈래 길"
      caption="리뷰를 거치는 길은 맨 위 하나뿐입니다. 네 길은 모두 API 서버로 모이므로, 규칙 검사를 API 서버의 admission 단계에 두면 길과 상관없이 모든 변경을 검사할 수 있습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽에 네 갈래 길이 있다. PR과 리뷰를 거쳐 Argo CD로 배포하는 길만 리뷰어가 확인하고, 장애 중 kubectl edit, 외부 Helm 차트 설치, 다른 팀 저장소의 배포는 리뷰를 거치지 않는다. 네 화살표가 모두 오른쪽 API 서버로 모이고, API 서버 안에 admission 검사 자리가 점선으로 표시되어 있다."
        >
          <defs>
            <marker id="prgArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <text x={PX + PW / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            변경이 들어오는 길
          </text>
          <text x={API.x + API.w / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            모두 지나는 곳
          </text>

          {PATHS.map((p) => {
            const c = p.ok ? OK : BAD;
            const cy = p.y + PH / 2;
            return (
              <g key={p.head} {...tipProps(p.tip)}>
                <rect x={PX} y={p.y} width={PW} height={PH} rx={7} fill={tint(c, 9)} stroke={c} strokeWidth={1.4} pointerEvents="all" />
                <text x={PX + 12} y={p.y + 21} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                  {p.head}
                </text>
                <TipMark x={PX + 12} y={p.y + 21} text={p.head} bold anchor="start" dy={3} />
                <text x={PX + 12} y={p.y + 39} className={s.ts} style={{fontSize: 11, fill: c, fontWeight: 700}}>
                  {p.sub}
                </text>
                <line x1={PX + PW + 2} y1={cy} x2={API.x - 3} y2={API.y + API.h / 2} stroke={MUTED} strokeWidth={1.4} markerEnd="url(#prgArrow)" />
              </g>
            );
          })}

          <g {...tipProps('kubectl, Helm, Argo CD 무엇을 쓰든 결국 API 서버에 생성·수정 요청을 보냅니다. API 서버는 요청을 저장하기 전에 인증, 인가, admission 단계를 거칩니다.')}>
            <rect x={API.x} y={API.y} width={API.w} height={API.h} rx={10} fill={tint(ACC, 8)} stroke={ACC} strokeWidth={1.6} pointerEvents="all" />
            <text x={API.x + API.w / 2} y={API.y + 26} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              API 서버
            </text>
            <TipMark x={API.x + API.w / 2} y={API.y + 26} text="API 서버" bold dy={3} />
            <text x={API.x + API.w / 2} y={API.y + 46} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              인증 → 인가(RBAC)
            </text>
            <text x={API.x + API.w / 2} y={API.y + 218} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              → etcd에 저장
            </text>
          </g>

          <g {...tipProps('여기에 규칙 검사를 두면 네 길 모두 같은 검사를 받습니다. 규칙을 어긴 요청은 저장되지 않고 오류 메시지와 함께 거절됩니다.')}>
            <rect x={ADM.x} y={ADM.y} width={ADM.w} height={ADM.h} rx={8} fill={tint(PURP, 10)} stroke={PURP} strokeWidth={1.5} strokeDasharray="5 3" pointerEvents="all" />
            <text x={ADM.x + ADM.w / 2} y={ADM.y + 26} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              admission
            </text>
            <TipMark x={ADM.x + ADM.w / 2} y={ADM.y + 26} text="admission" bold dy={3} />
            <text x={ADM.x + ADM.w / 2} y={ADM.y + 46} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              규칙 검사를
            </text>
            <text x={ADM.x + ADM.w / 2} y={ADM.y + 62} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              둘 자리
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
