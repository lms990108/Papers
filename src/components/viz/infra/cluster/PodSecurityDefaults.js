import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 컨테이너 안 프로세스가 공격자 손에 들어갔을 때 기본값 그대로인 컨테이너와 보안 설정을 채운 컨테이너가 허용하는 일을 여섯 줄로 비교하는 정적 그림.
// 색: 기본값에서 열려 있는 일 빨강(--vbad), 설정으로 막힌 일 초록(--vok), 줄 이름 회색.
// 좌표: viewBox 460 x 346.

const W = 460;
const H = 346;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROWS = [
  {
    name: '실행 사용자',
    bad: 'root (uid 0)',
    badSub: '이미지 USER 기본값',
    good: 'uid 1000',
    goodSub: 'runAsNonRoot로 확인',
    tip: '이미지에 USER를 적지 않으면 컨테이너 프로세스는 uid 0, 즉 root로 돕니다. runAsUser로 uid를 정하고 runAsNonRoot: true를 주면 kubelet이 root로 뜨려는 컨테이너를 시작하지 않습니다.',
  },
  {
    name: '파일시스템 쓰기',
    bad: '어디든 쓰기',
    badSub: '도구 설치·코드 변조',
    good: '읽기 전용',
    goodSub: '/tmp만 emptyDir',
    tip: '기본으로 컨테이너의 루트 파일시스템은 쓸 수 있어서 공격 도구를 내려받거나 앱 코드를 바꿔 둘 수 있습니다. readOnlyRootFilesystem: true면 마운트한 볼륨 말고는 쓸 수 없습니다. 이 항목은 restricted가 요구하지는 않습니다.',
  },
  {
    name: '권한 올리기',
    bad: 'setuid로 가능',
    badSub: '적지 않으면 true',
    good: '막힘',
    goodSub: 'no_new_privs 설정',
    tip: 'allowPrivilegeEscalation을 적지 않으면 true입니다. 그러면 이미지 안의 setuid 프로그램을 실행해 더 높은 권한을 얻는 길이 열려 있습니다. false면 커널의 no_new_privs 플래그가 켜져 이 길이 막힙니다.',
  },
  {
    name: 'capability',
    bad: '런타임 기본 목록',
    badSub: 'CHOWN, SETUID 등',
    good: '모두 뺌',
    goodSub: 'drop: [ALL]',
    tip: 'capability는 root의 힘을 잘게 나눈 조각입니다. 컨테이너 런타임은 기본으로 여러 개를 켜 둡니다. drop: [ALL]로 모두 빼면 파일 주인 바꾸기, uid 바꾸기 같은 일을 할 수 없습니다.',
  },
  {
    name: '시스템 콜',
    bad: '거의 모두',
    badSub: 'seccomp Unconfined',
    good: '걸러냄',
    goodSub: 'RuntimeDefault 프로필',
    tip: 'kubelet에 seccompDefault를 켜지 않았다면 파드의 seccomp 기본값은 Unconfined라 커널 시스템 콜을 거의 다 부를 수 있습니다. RuntimeDefault는 런타임이 정한 목록으로 잘 쓰지 않는 위험한 시스템 콜을 막습니다.',
  },
  {
    name: 'API 토큰',
    bad: '자동으로 붙음',
    badSub: '/var/run/secrets/...',
    good: '붙이지 않음',
    goodSub: 'automount false',
    tip: '파드에는 기본으로 ServiceAccount 토큰이 파일로 붙습니다. ingest-api는 쿠버네티스 API를 쓰지 않으므로 automountServiceAccountToken: false로 토큰을 떼어 두면 탈취해도 쓸 것이 없습니다.',
  },
];

const NAME_X = 16;
const NAME_W = 96;
const C1_X = 120;
const C2_X = 292;
const C_W = 152;
const HEAD_Y = 30;
const ROW_Y0 = 44;
const ROW_H = 50;
const BOX_H = 42;

function Cell({x, y, label, sub, color}) {
  return (
    <g>
      <rect x={x} y={y} width={C_W} height={BOX_H} rx={6} fill={tint(color, 14)} stroke={color} strokeWidth={1.4} pointerEvents="all" />
      <text x={x + C_W / 2} y={y + 17} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontSize: 12}}>
        {label}
      </text>
      <text x={x + C_W / 2} y={y + 33} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
        {sub}
      </text>
    </g>
  );
}

export default function PodSecurityDefaults() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="컨테이너 안 프로세스를 빼앗겼을 때 할 수 있는 일"
      caption="왼쪽은 securityContext를 거의 비워 둔 컨테이너, 오른쪽은 이 페이지에서 채울 설정을 넣은 컨테이너입니다. 같은 취약점으로 프로세스를 빼앗겨도 오른쪽은 할 수 있는 일이 훨씬 적습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="여섯 줄 비교표다. 실행 사용자는 기본값이 root이고 설정 후 uid 1000이다. 파일시스템 쓰기는 기본값이 어디든 가능하고 설정 후 읽기 전용이다. 권한 올리기는 기본값이 setuid로 가능하고 설정 후 막힌다. capability는 기본값이 런타임 기본 목록이고 설정 후 모두 뺀다. 시스템 콜은 기본값이 거의 모두이고 설정 후 RuntimeDefault 프로필로 걸러진다. API 토큰은 기본값이 자동으로 붙고 설정 후 붙이지 않는다."
        >
          <text x={C1_X + C_W / 2} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            기본값 그대로
          </text>
          <text x={C2_X + C_W / 2} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            보안 설정을 채운 뒤
          </text>

          {ROWS.map((r, i) => {
            const y = ROW_Y0 + i * ROW_H;
            return (
              <g key={r.name} {...tipProps(r.tip)}>
                <rect x={NAME_X} y={y} width={NAME_W} height={BOX_H} fill="none" pointerEvents="all" />
                <text x={NAME_X} y={y + 25} className={s.t} style={{fontWeight: 700, fontSize: 12}}>
                  {r.name}
                </text>
                <TipMark x={NAME_X} y={y + 25} text={r.name} size={12} bold anchor="start" dy={3} />
                <Cell x={C1_X} y={y} label={r.bad} sub={r.badSub} color="var(--vbad)" />
                <Cell x={C2_X} y={y} label={r.good} sub={r.goodSub} color="var(--vok)" />
                <line x1={C1_X + C_W + 4} y1={y + BOX_H / 2} x2={C2_X - 8} y2={y + BOX_H / 2} stroke={MUTED} strokeWidth={1.2} pointerEvents="none" />
                <polygon points={`${C2_X - 3},${y + BOX_H / 2} ${C2_X - 9},${y + BOX_H / 2 - 3.5} ${C2_X - 9},${y + BOX_H / 2 + 3.5}`} fill={MUTED} pointerEvents="none" />
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
