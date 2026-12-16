import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// cert-manager가 인증서 하나를 발급할 때 만드는 리소스 사슬(Gateway → Certificate → CertificateRequest → Order → Challenge)과
// 결과 Secret을 세로로 놓고, 각 단계에서 멈췄을 때 어디를 보면 되는지를 오른쪽에 적은 정적 그림.
// 색: 사람이 만드는 리소스는 파랑(--va), cert-manager가 만드는 리소스는 보라(--vc), ACME 전용 단계는 주황(--vb), 결과 Secret은 초록(--vok).
// 좌표: viewBox 460 x 460. 왼쪽 상자 열 x 16~196, 오른쪽 설명 열 x 212~446.

const W = 460;
const H = 472;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BX = 16;
const BW = 180;
const BH = 58;
const NX = 212;

const STEPS = [
  {
    kind: 'Gateway',
    name: 'ingest-gw (annotation)',
    color: 'var(--va)',
    who: '사람이 작성',
    note: ['annotation과 listener를 보고', 'Certificate를 대신 만듦'],
    tip: 'Gateway ingest-gw: cert-manager.io/cluster-issuer annotation이 붙어 있고, HTTPS listener의 hostname과 certificateRefs가 채워져 있으면 cert-manager가 Certificate를 대신 만듭니다. Certificate를 직접 쓰면 이 단계는 없습니다.',
  },
  {
    kind: 'Certificate',
    name: 'ingest-api-tls',
    color: 'var(--vc)',
    who: '원하는 상태',
    note: ['READY 열, Conditions,', 'Events (갱신 예정 시각도 여기)'],
    tip: 'Certificate: "이 이름들로 된 인증서가 이 Secret에 늘 유효하게 들어 있어야 한다"는 원하는 상태입니다. kubectl get certificate의 READY가 True인지 먼저 봅니다. False면 describe로 Conditions와 Events를 읽고, 다음 단계(CertificateRequest)로 내려갑니다.',
  },
  {
    kind: 'CertificateRequest',
    name: 'ingest-api-tls-1',
    color: 'var(--vc)',
    who: '발급 시도 1회',
    note: ['Approved·Ready 조건,', 'Issuer가 돌려준 오류 메시지'],
    tip: 'CertificateRequest: 개인 키로 만든 CSR(서명 요청)을 담아 Issuer에 넘기는 발급 시도 한 번입니다. 갱신할 때마다 새로 생기고 끝에 번호가 붙습니다. Issuer 설정 오류(계정 등록 실패, CA Secret 없음)는 여기 메시지에 나옵니다.',
  },
  {
    kind: 'Order',
    name: 'ingest-api-tls-1-…',
    color: 'var(--vb)',
    who: 'ACME 전용',
    note: ['STATE: pending·valid·invalid,', 'ACME 서버의 주문 상태'],
    tip: 'Order: ACME 서버(Let\'s Encrypt)에 넣은 인증서 주문입니다. CA·자체 서명 Issuer에는 없습니다. STATE가 invalid면 도메인 확인에 실패한 것이니 Challenge를 봅니다.',
  },
  {
    kind: 'Challenge',
    name: 'ingest.example.com',
    color: 'var(--vb)',
    who: 'ACME 전용',
    note: ['STATE와 REASON:', '"wrong status code 404" 등'],
    tip: 'Challenge: 도메인 이름 하나마다 하나씩 생기는 소유 확인 작업입니다. HTTP-01이면 http://ingest.example.com/.well-known/acme-challenge/토큰 에 응답해야 하고, DNS-01이면 TXT 레코드를 만들어야 합니다. 장애 대부분이 여기서 멈추고, REASON에 이유가 그대로 적힙니다.',
  },
];

export default function CertManagerResourceChain() {
  const {tipProps, tipLayer} = useSvgTip();
  const y = (i) => 40 + i * 72;
  const secretY = y(STEPS.length) + 4;

  return (
    <Viz
      title="cert-manager가 만드는 리소스 사슬과 볼 곳"
      caption="위에서 아래로 리소스가 생기고, 마지막에 Secret이 채워집니다. 발급이 안 되면 위에서부터 차례로 내려가며 READY·STATE가 처음 어긋나는 단계를 찾습니다. Order와 Challenge는 ACME Issuer에만 생깁니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세로로 Gateway ingest-gw, Certificate ingest-api-tls, CertificateRequest, Order, Challenge가 화살표로 이어지고, 마지막에 Secret ingest-api-tls가 채워져 Gateway가 읽는다. 오른쪽에는 단계마다 볼 곳이 적혀 있다. Certificate는 READY 열과 Conditions, CertificateRequest는 Approved와 Ready 조건과 Issuer 오류, Order는 STATE, Challenge는 STATE와 REASON이다."
        >
          <defs>
            <marker id="cm-chain-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={MUTED} />
            </marker>
            <marker id="cm-chain-arrow-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--vok)" />
            </marker>
          </defs>

          <text x={BX + BW / 2} y={22} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            리소스
          </text>
          <text x={NX} y={22} className={s.ts} style={{fontWeight: 700}}>
            멈췄을 때 볼 곳
          </text>

          {STEPS.map((st, i) => (
            <g key={st.kind}>
              <g {...tipProps(st.tip)}>
                <rect x={BX} y={y(i)} width={BW} height={BH} rx={8} fill={tint(st.color, 14)} stroke={st.color} strokeWidth={1.4} pointerEvents="all" />
                <text x={BX + 10} y={y(i) + 20} className={s.t} style={{fontWeight: 700}}>
                  {st.kind}
                </text>
                <TipMark x={BX + 10} y={y(i) + 20} text={st.kind} bold anchor="start" dy={3} />
                <text x={BX + 10} y={y(i) + 36} className={s.ts}>
                  {st.name}
                </text>
                <text x={BX + 10} y={y(i) + 51} className={s.ts} style={{fontSize: 10, fill: st.color, fontWeight: 600}}>
                  {st.who}
                </text>
                <rect x={NX - 4} y={y(i) + 4} width={W - NX - 10} height={BH - 8} fill="none" pointerEvents="all" />
                <text x={NX} y={y(i) + 25} className={s.ts}>
                  {st.note[0]}
                </text>
                <text x={NX} y={y(i) + 42} className={s.ts}>
                  {st.note[1]}
                </text>
              </g>
              {i < STEPS.length - 1 ? (
                <line x1={BX + 40} y1={y(i) + BH} x2={BX + 40} y2={y(i + 1) - 3} stroke={MUTED} strokeWidth={1.4} markerEnd="url(#cm-chain-arrow)" />
              ) : null}
            </g>
          ))}

          {/* 결과 Secret */}
          <line x1={BX + 40} y1={y(STEPS.length - 1) + BH} x2={BX + 40} y2={secretY - 3} stroke="var(--vok)" strokeWidth={1.4} strokeDasharray="4 3" markerEnd="url(#cm-chain-arrow-ok)" />
          <text x={BX + 48} y={y(STEPS.length - 1) + BH + 12} className={s.ts} style={{fontSize: 10.5}}>
            확인 통과 → 서명된 인증서
          </text>
          <g
            {...tipProps(
              'Secret ingest-api-tls (type kubernetes.io/tls): tls.crt(인증서 사슬), tls.key(개인 키), 그리고 Issuer가 알려 주면 ca.crt가 들어갑니다. Gateway가 이 Secret을 읽어 HTTPS를 처리합니다. 갱신 때도 Secret 이름은 그대로이고 내용만 바뀝니다.'
            )}
          >
            <rect x={BX} y={secretY} width={BW} height={BH} rx={8} fill={tint('var(--vok)', 16)} stroke="var(--vok)" strokeWidth={1.6} pointerEvents="all" />
            <text x={BX + 10} y={secretY + 20} className={s.t} style={{fontWeight: 700}}>
              Secret
            </text>
            <TipMark x={BX + 10} y={secretY + 20} text="Secret" bold anchor="start" dy={3} />
            <text x={BX + 10} y={secretY + 36} className={s.ts}>
              ingest-api-tls
            </text>
            <text x={BX + 10} y={secretY + 51} className={s.ts} style={{fontSize: 10, fill: 'var(--vok)', fontWeight: 600}}>
              결과
            </text>
            <rect x={NX - 4} y={secretY + 4} width={W - NX - 10} height={BH - 8} fill="none" pointerEvents="all" />
            <text x={NX} y={secretY + 25} className={s.ts}>
              tls.crt · tls.key · ca.crt
            </text>
            <text x={NX} y={secretY + 42} className={s.ts}>
              Gateway가 이 Secret을 읽음
            </text>
          </g>

          {/* Secret -> Gateway 되돌아가는 선 */}
          <path
            d={`M ${BX + BW} ${secretY + BH / 2} H ${BX + BW + 8} V ${y(0) + BH / 2} H ${BX + BW + 3}`}
            fill="none"
            stroke="var(--vok)"
            strokeWidth={1.2}
            strokeDasharray="3 3"
            markerEnd="url(#cm-chain-arrow-ok)"
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
