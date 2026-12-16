import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 쿠버네티스 마이너 버전 하나가 각 클라우드에 나온 뒤 몇 달 동안 지원되는지 비교하는 정적 막대 그림(2026년 12월 기준 공식 문서).
//   EKS: 표준 14개월 + 확장 12개월(추가 요금), 끝나면 컨트롤 플레인 자동 업그레이드
//   GKE: 표준 약 14개월 + Extended 채널에서만 총 24개월까지(추가 요금), 끝나면 자동 업그레이드
//   AKS: GA부터 약 12개월 + LTS 12개월(Premium 티어), 끝나면 60일 유예 뒤 플랫폼 업그레이드
// 가로축은 그 클라우드에 버전이 나온 달부터 센 개월 수(0~26).

const W = 460;
const H = 248;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X0 = 64;
const X1 = 440;
const MAX_M = 26;
const mx = (m) => X0 + ((X1 - X0) * m) / MAX_M;

const ROWS = [
  {
    name: 'EKS',
    bars: [
      {from: 0, to: 14, kind: 'std', text: '표준 14개월', tip: 'EKS 표준 지원: 버전이 EKS에 나온 날부터 14개월입니다. 컨트롤 플레인 요금은 시간당 $0.10입니다.'},
      {from: 14, to: 26, kind: 'ext', text: '확장 12개월', tip: 'EKS 확장 지원: 표준 지원이 끝나면 자동으로 들어갑니다(업그레이드 정책 기본값 EXTENDED). 이 기간에는 클러스터당 시간당 $0.60을 냅니다. 확장 지원을 끄면 표준 지원이 끝날 때 자동 업그레이드됩니다.'},
    ],
    end: 'EKS: 26개월이 지나면 컨트롤 플레인이 가장 오래된 지원 버전으로 자동 업그레이드됩니다. 노드 그룹과 애드온은 따라 올라가지 않아 직접 올려야 합니다.',
  },
  {
    name: 'GKE',
    bars: [
      {from: 0, to: 14, kind: 'std', text: '표준 약 14개월', tip: 'GKE 표준 지원: 적어도 14개월입니다. 그동안 GKE는 기본으로 컨트롤 플레인을 자동 업그레이드하며, 늦추더라도 90일 안에는 올립니다.'},
      {from: 14, to: 24, kind: 'ext', text: '확장(Extended 채널)', tip: 'GKE 확장 지원: Extended 릴리스 채널에 등록한 클러스터만 총 24개월까지 한 버전에 머물 수 있습니다. 표준 지원이 끝난 뒤에는 시간당 $0.50이 더 붙어 $0.60입니다.'},
    ],
    end: 'GKE: 지원이 끝난 버전은 자동으로 지원 버전까지 올라갑니다. 노드는 보통 지원 종료 한 달 안에 올라갑니다.',
  },
  {
    name: 'AKS',
    bars: [
      {from: 0, to: 12, kind: 'std', text: '커뮤니티 12개월', tip: 'AKS 일반 지원: GA부터 12개월입니다. Free 티어는 컨트롤 플레인 요금이 없고, Standard 티어는 시간당 $0.10입니다.'},
      {from: 12, to: 24, kind: 'ext', text: 'LTS 12개월', tip: 'AKS LTS: 클러스터를 Premium 티어로 두고 LTS를 켜야 받습니다(자동 등록되지 않음). Premium 티어는 클러스터를 그 티어로 두는 동안 내내 시간당 $0.60입니다.'},
    ],
    end: 'AKS: 지원이 끝난 뒤 60일 유예가 지나면 플랫폼이 자동 업그레이드합니다. 이 업그레이드는 유지 보수 창을 따르지 않고 PDB를 무시할 수 있습니다.',
  },
];

const ROW_Y0 = 40;
const ROW_H = 30;
const ROW_GAP = 24;

export default function ManagedKubernetesSupportWindow() {
  const {tipProps, tipLayer} = useSvgTip();
  const rowY = (i) => ROW_Y0 + i * (ROW_H + ROW_GAP);
  const axisY = rowY(ROWS.length) - 6;

  return (
    <Viz
      title="버전 하나를 몇 달 쓸 수 있나 (2026년 12월 기준)"
      caption="쿠버네티스 마이너 버전 하나가 각 클라우드에 나온 달을 0으로 두고 그린 지원 기간입니다. 파란 막대는 기본 요금으로 쓰는 기간, 주황 막대는 추가 요금을 내고 더 머무는 기간입니다. 막대가 끝나면 세 곳 모두 결국 강제로 버전을 올립니다. 업스트림은 약 4개월마다 새 마이너 버전을 내므로, 추가 요금 없이 지내려면 1년에 두세 번은 올려야 합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="EKS는 표준 14개월과 확장 12개월, GKE는 표준 약 14개월과 Extended 채널 확장으로 총 24개월, AKS는 커뮤니티 지원 12개월과 LTS 12개월이다. 확장 기간에는 추가 요금이 붙고, 끝나면 자동 업그레이드된다."
        >
          <text x={X0} y={20} className={s.ts} style={{fontWeight: 700}}>
            버전이 나온 뒤 개월 수 →
          </text>

          {[0, 6, 12, 18, 24].map((m) => (
            <g key={m}>
              <line x1={mx(m)} y1={30} x2={mx(m)} y2={axisY} stroke="var(--ifm-color-emphasis-200)" strokeWidth={1} />
              <text x={mx(m)} y={axisY + 14} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {m}
              </text>
            </g>
          ))}

          {ROWS.map((r, i) => {
            const y = rowY(i);
            const endX = mx(r.bars[r.bars.length - 1].to);
            return (
              <g key={r.name}>
                <text x={16} y={y + ROW_H / 2 + 4} className={s.t} style={{fontWeight: 700}}>
                  {r.name}
                </text>
                {r.bars.map((b) => {
                  const color = b.kind === 'std' ? 'var(--va)' : 'var(--vb)';
                  const x = mx(b.from);
                  const w = mx(b.to) - x;
                  return (
                    <g key={b.text} {...tipProps(b.tip)}>
                      <rect x={x} y={y} width={w - 1} height={ROW_H} rx={4} fill={tint(color, 22)} stroke={color} strokeWidth={1.3} pointerEvents="all" />
                      <text x={x + w / 2} y={y + ROW_H / 2 + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: 'var(--ifm-font-color-base)'}}>
                        {b.text}
                      </text>
                      <TipMark x={x + w / 2} y={y + ROW_H / 2 + 4} text={b.text} size={10.5} dy={3} />
                    </g>
                  );
                })}
                <g {...tipProps(r.end)}>
                  <rect x={endX - 2} y={y - 4} width={14} height={ROW_H + 8} fill="none" pointerEvents="all" />
                  <line x1={endX + 4} y1={y - 3} x2={endX + 4} y2={y + ROW_H + 3} stroke={MUTED} strokeWidth={2} />
                  <text x={endX + 1} y={y - 6} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
                    자동 업그레이드
                  </text>
                </g>
              </g>
            );
          })}

          <g>
            <rect x={X0} y={H - 22} width={14} height={12} rx={2} fill={tint('var(--va)', 22)} stroke="var(--va)" />
            <text x={X0 + 20} y={H - 12} className={s.ts}>
              기본 요금
            </text>
            <rect x={X0 + 110} y={H - 22} width={14} height={12} rx={2} fill={tint('var(--vb)', 22)} stroke="var(--vb)" />
            <text x={X0 + 130} y={H - 12} className={s.ts}>
              추가 요금 (클러스터당 시간당 $0.60)
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
