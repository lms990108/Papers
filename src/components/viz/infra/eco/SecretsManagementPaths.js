import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 비밀값을 클러스터에 넣는 세 갈래(암호문을 git에, 참조만 git에, 파드가 직접 받음)를 한 줄씩 나란히 보여 주는 정적 그림.
// 각 줄은 git에 두는 것 → 값을 푸는·가져오는 주체 → 결과물 순서다. 열쇠나 값 원본이 있는 상자에는 파란 "열쇠" 배지,
// 평문이 존재하는 상자에는 빨간 "평문" 배지를 단다.
// 좌표: viewBox 460 x 352. 줄 시작 y 36, 132, 228 (줄 높이 96). 상자 x: 12~140, 162~312, 332~448.

const W = 460;
const H = 352;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const ACC = 'var(--va)';
const BAD = 'var(--vbad)';
const PURP = 'var(--vc)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BOX_Y = 22;
const BOX_H = 58;
const COLS = [
  {x: 12, w: 128},
  {x: 162, w: 150},
  {x: 332, w: 116},
];

const ROWS = [
  {
    y: 36,
    title: '① 암호문을 git에 (Sealed Secrets, SOPS)',
    boxes: [
      {l1: 'SealedSecret', l2: '또는 SOPS 파일', l3: '값은 암호문', tip: 'git에는 암호화한 값만 들어갑니다. 저장소를 읽어도 열쇠가 없으면 풀 수 없습니다.'},
      {l1: '클러스터 안 컨트롤러', l2: '개인키로 풂', l3: '', key: true, tip: 'Sealed Secrets 컨트롤러는 kube-system에 둔 개인키로, SOPS는 Flux가 age 키나 KMS로 풉니다. 열쇠를 잃으면 저장소의 암호문은 모두 쓸모없어집니다.'},
      {l1: 'Secret', l2: 'ingest-api-auth', l3: '', plain: true, tip: '풀린 결과는 보통의 쿠버네티스 Secret입니다. 클러스터 안에서는 평문과 같고 etcd에 저장됩니다.'},
    ],
  },
  {
    y: 132,
    title: '② 참조만 git에 (External Secrets Operator)',
    boxes: [
      {l1: 'ExternalSecret', l2: '어느 항목을', l3: '가져올지만', tip: 'git에는 "외부 저장소의 rag/ingest-api 항목을 ingest-api-auth Secret으로 만들어라"는 설명만 있습니다. 값은 없습니다.'},
      {l1: '외부 비밀 저장소', l2: 'AWS SM · GCP SM', l3: '· Vault', key: true, tip: '값의 원본은 클러스터 밖 비밀 저장소에 있습니다. 오퍼레이터가 refreshInterval마다 읽어 와 Secret을 만들거나 고칩니다.'},
      {l1: 'Secret', l2: 'ingest-api-auth', l3: '', plain: true, tip: '결과는 보통의 쿠버네티스 Secret입니다. 파드 매니페스트는 바꿀 것이 없습니다.'},
    ],
  },
  {
    y: 228,
    title: '③ 파드가 직접 (Vault Agent, CSI Driver)',
    boxes: [
      {l1: 'annotation 또는', l2: 'SecretProviderClass', l3: '', tip: 'git에는 파드 annotation이나 SecretProviderClass처럼 "어디서 무엇을 받을지"만 있습니다.'},
      {l1: 'Vault 서버', l2: 'agent·CSI 드라이버가', l3: '받아 옴', key: true, tip: '파드 안의 vault-agent나 노드의 CSI 드라이버가 ServiceAccount 토큰으로 Vault에 로그인해 값을 받습니다.'},
      {l1: '파드 안 파일', l2: '/vault/secrets/…', l3: 'Secret 없음', plain: true, tip: '값은 파드 안 파일로만 놓입니다. 쿠버네티스 Secret을 만들지 않으면 etcd에도 들어가지 않습니다. 대신 앱이 파일을 읽도록 고쳐야 합니다.'},
    ],
  },
];

function Badge({x, y, text, color}) {
  return (
    <g>
      <rect x={x} y={y} width={30} height={15} rx={7.5} fill={color} />
      <text x={x + 15} y={y + 11} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fill: '#fff', fontWeight: 700}}>
        {text}
      </text>
    </g>
  );
}

export default function SecretsManagementPaths() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="비밀값을 넣는 세 갈래: git에 무엇을 두나"
      caption="줄마다 왼쪽이 git에 두는 것, 가운데가 열쇠나 값 원본을 쥔 곳, 오른쪽이 결과물입니다. ①②는 결국 보통의 Secret을 만들고, ③은 Secret 없이 파드 안에 파일로 넣습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 줄 그림. 첫째 줄은 암호문을 git에 두는 방식으로, SealedSecret이나 SOPS 파일을 클러스터 안 컨트롤러가 개인키로 풀어 Secret을 만든다. 둘째 줄은 참조만 git에 두는 방식으로, ExternalSecret을 보고 오퍼레이터가 외부 비밀 저장소에서 값을 가져와 Secret을 만든다. 셋째 줄은 파드가 직접 받는 방식으로, annotation이나 SecretProviderClass를 보고 vault-agent나 CSI 드라이버가 Vault에서 값을 받아 파드 안 파일로 둔다."
        >
          <defs>
            <marker id="smpArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <text x={COLS[0].x + COLS[0].w / 2} y={18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            git에 두는 것
          </text>
          <text x={COLS[1].x + COLS[1].w / 2} y={18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            열쇠·값 원본
          </text>
          <text x={COLS[2].x + COLS[2].w / 2} y={18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
            결과물
          </text>

          {ROWS.map((r) => (
            <g key={r.title}>
              <text x={12} y={r.y + 14} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                {r.title}
              </text>
              {r.boxes.map((b, i) => {
                const c = COLS[i];
                const y = r.y + BOX_Y;
                const color = b.key ? ACC : b.plain ? BAD : PURP;
                return (
                  <g key={i} {...tipProps(b.tip)}>
                    <rect x={c.x} y={y} width={c.w} height={BOX_H} rx={7} fill={tint(color, 8)} stroke={color} strokeWidth={1.4} pointerEvents="all" />
                    <text x={c.x + c.w / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
                      {b.l1}
                    </text>
                    <TipMark x={c.x + c.w / 2} y={y + 18} text={b.l1} bold dy={3} />
                    <text x={c.x + c.w / 2} y={y + 35} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                      {b.l2}
                    </text>
                    {b.l3 ? (
                      <text x={c.x + c.w / 2} y={y + 50} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                        {b.l3}
                      </text>
                    ) : null}
                    {b.key ? <Badge x={c.x + c.w - 34} y={y - 8} text="열쇠" color={ACC} /> : null}
                    {b.plain ? <Badge x={c.x + c.w - 34} y={y - 8} text="평문" color={BAD} /> : null}
                    {i < 2 ? (
                      <line
                        x1={c.x + c.w + 2}
                        y1={y + BOX_H / 2}
                        x2={COLS[i + 1].x - 3}
                        y2={y + BOX_H / 2}
                        stroke={MUTED}
                        strokeWidth={1.5}
                        markerEnd="url(#smpArrow)"
                      />
                    ) : null}
                  </g>
                );
              })}
            </g>
          ))}

          <g>
            <Badge x={12} y={328} text="열쇠" color={ACC} />
            <text x={48} y={339} className={s.ts} style={{fontSize: 10.5}}>
              잃으면 값을 되살릴 수 없는 곳
            </text>
            <Badge x={232} y={328} text="평문" color={BAD} />
            <text x={268} y={339} className={s.ts} style={{fontSize: 10.5}}>
              값이 풀린 채로 있는 곳
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
