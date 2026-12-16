import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 인증서를 손으로 받아 Secret에 넣는 방식에서 만료를 놓치는 장면(위)과,
// 인증서 수명이 짧아질수록 손으로 해야 하는 교체 횟수가 늘어나는 모습(아래)을 보이는 정적 그림.
// 색: 정상 구간은 초록(--vok), 놓친 알림은 주황(--vb), 만료와 장애는 빨강(--vbad), 막대는 파랑(--va).
// 좌표: viewBox 460 x 380. 위 패널 y 0~190, 아래 패널 y 204~.

const W = 460;
const H = 380;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X0 = 58;
const X1 = 420;
const dx = (d) => X0 + ((X1 - X0) * d) / 95;

const EVENTS = [
  {
    d: 0,
    label: '0일',
    text: '발급·Secret 생성',
    color: 'var(--vok)',
    tip: '0일: 담당자가 인증서와 키 파일을 받아 kubectl -n rag create secret tls ingest-api-tls --cert=... --key=... 로 Secret을 만들고, 게이트웨이가 이 Secret을 읽습니다. 만료일은 어디에도 자동으로 기록되지 않습니다.',
  },
  {
    d: 60,
    label: '60일',
    text: '알림 메일',
    color: 'var(--vb)',
    tip: '60일쯤: 만료 30일 전 알림이 옵니다. 받는 사람이 퇴사했거나 메일이 스팸함으로 갔다면 아무도 보지 못합니다. Let\'s Encrypt는 2025년 6월 4일부터 만료 알림 메일 자체를 보내지 않습니다.',
  },
  {
    d: 90,
    label: '90일',
    text: '만료',
    color: 'var(--vbad)',
    tip: '90일: 인증서가 만료됩니다. Secret과 파드는 그대로라 kubectl로는 아무 이상이 보이지 않습니다. EAI의 HTTPS 연결이 인증서 검증에서 실패하고 문서 수신이 멈춥니다.',
  },
];

const BARS = [
  {days: 90, label: '90일 (지금)', n: 365 / 90, tip: '수명 90일: 1년 365일 ÷ 90 ≈ 4.1번. 인증서 하나를 1년에 네 번 넘게 손으로 바꿔야 합니다.'},
  {days: 64, label: '64일 (2027-02)', n: 365 / 64, tip: '수명 64일: Let\'s Encrypt 기본(classic) 프로필이 2027년 2월 10일부터 64일 인증서를 냅니다. 365 ÷ 64 ≈ 5.7번.'},
  {days: 45, label: '45일 (2028-02)', n: 365 / 45, tip: '수명 45일: 2028년 2월 16일부터 classic 프로필도 45일이 됩니다. 365 ÷ 45 ≈ 8.1번. 인증서가 5개면 1년에 40번이 넘습니다.'},
];

export default function CertManagerManualExpiry() {
  const {tipProps, tipLayer} = useSvgTip();
  const axisY = 96;
  const barX = 150;
  const barMaxW = 230;
  const barScale = barMaxW / 9;

  return (
    <Viz
      title="손으로 넣은 인증서가 만료되는 장면"
      caption="위: 인증서를 받아 Secret에 넣은 뒤로는 만료일을 기억하는 것이 사람뿐입니다. 알림을 놓치면 90일째에 EAI의 HTTPS 연결이 끊깁니다. 아래: 인증서 수명이 짧아질수록 1년에 손으로 바꿔야 하는 횟수가 늘어납니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 0일에 인증서를 받아 Secret을 만들고, 60일쯤 온 알림 메일을 놓치고, 90일에 만료되어 EAI 연결이 실패하는 시간축이다. 아래 그림은 인증서 수명별로 1년에 교체해야 하는 횟수로, 90일은 약 4.1번, 64일은 약 5.7번, 45일은 약 8.1번이다."
        >
          <text x={W / 2} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            ① 수명 90일 인증서를 손으로 넣었을 때
          </text>

          {/* 유효 구간 막대 */}
          <g
            {...tipProps(
              '인증서가 유효한 90일입니다. 이 동안 게이트웨이는 Secret ingest-api-tls의 인증서로 HTTPS를 처리합니다. 누군가 새 인증서로 Secret을 바꾸지 않으면 90일째에 그대로 만료됩니다.'
            )}
          >
            <rect x={dx(0)} y={axisY - 6} width={dx(90) - dx(0)} height={12} rx={3} fill={tint('var(--vok)', 26)} stroke="var(--vok)" strokeWidth={1} pointerEvents="all" />
          </g>
          <rect x={dx(90)} y={axisY - 6} width={dx(95) - dx(90)} height={12} fill={tint('var(--vbad)', 30)} stroke="var(--vbad)" strokeWidth={1} />

          {EVENTS.map((e, i) => {
            const x = dx(e.d);
            const up = i % 2 === 0;
            const ly = up ? axisY - 28 : axisY + 38;
            return (
              <g key={e.d} {...tipProps(e.tip)}>
                <circle cx={x} cy={axisY} r={6} fill={e.color} stroke={SURF} strokeWidth={1.5} pointerEvents="all" />
                <line x1={x} y1={up ? axisY - 8 : axisY + 8} x2={x} y2={up ? ly + 6 : ly - 14} stroke={e.color} strokeWidth={1} />
                <rect x={x - 46} y={up ? ly - 16 : ly - 14} width={92} height={36} fill="none" pointerEvents="all" />
                <text x={x} y={up ? ly - 2 : ly} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
                  {e.label}
                </text>
                <text x={x} y={up ? ly + 12 : ly + 14} textAnchor="middle" className={s.ts} style={{fill: e.color, fontWeight: 600}}>
                  {e.text}
                </text>
                <TipMark x={x} y={up ? ly + 12 : ly + 14} text={e.text} size={12} dy={3} />
              </g>
            );
          })}

          {/* 장애 */}
          <g
            {...tipProps(
              '만료 뒤: EAI가 ingest.example.com에 HTTPS로 붙으면 인증서 검증에서 실패합니다(certificate has expired). 문서가 들어오지 않지만 파드는 Running이고 probe도 통과하니, 경보가 없으면 EAI 담당자의 전화로 알게 됩니다.'
            )}
          >
            <rect x={dx(48)} y={156} width={dx(95) - dx(48)} height={28} rx={6} fill={tint('var(--vbad)', 10)} stroke="var(--vbad)" strokeDasharray="4 3" strokeWidth={1.2} pointerEvents="all" />
            <text x={(dx(48) + dx(95)) / 2} y={174} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
              EAI: TLS 검증 실패 → 수신 중단
            </text>
            <TipMark x={(dx(48) + dx(95)) / 2} y={174} text="EAI: TLS 검증 실패 → 수신 중단" size={12} dy={3} />
          </g>

          <line x1={14} y1={196} x2={W - 14} y2={196} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <text x={W / 2} y={222} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            ② 인증서 하나를 1년에 손으로 바꾸는 횟수
          </text>

          {BARS.map((b, i) => {
            const y = 244 + i * 42;
            return (
              <g key={b.days} {...tipProps(b.tip)}>
                <text x={barX - 8} y={y + 16} textAnchor="end" className={s.t}>
                  {b.label}
                </text>
                <rect x={barX} y={y} width={b.n * barScale} height={22} rx={3} fill={tint('var(--va)', 22 + i * 10)} stroke="var(--va)" strokeWidth={1.1} pointerEvents="all" />
                <text x={barX + b.n * barScale + 6} y={y + 16} className={s.t} style={{fontWeight: 600}}>
                  약 {b.n.toFixed(1)}번
                </text>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
