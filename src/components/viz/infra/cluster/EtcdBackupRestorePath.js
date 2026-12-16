import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// etcd 백업과 복구의 전체 흐름을 보여 주는 정적 그림.
//   위 줄(백업, 온라인): etcd 파드 --etcdctl snapshot save--> 스냅샷 파일 (경로는 etcd.yaml에서 찾음, etcdutl snapshot status로 확인)
//   가운데 줄(복구 1~3): API 서버 멈춤 -> etcdutl snapshot restore --data-dir 새 디렉터리 -> etcd.yaml의 etcd-data hostPath 변경
//   아래 줄(복구 4~6): kubelet이 etcd 재기동 -> API 서버 되살림 -> 확인
//   맨 아래: 컨테이너 안 경로는 그대로, 노드 쪽 hostPath만 바뀐다는 메모
// 색: 백업 파랑(--va), 복구 보라(--vc), 파일 주황(--vb).
// 좌표: viewBox 460 x 330.

const W = 460;
const H = 330;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BK = 'var(--va)';
const RS = 'var(--vc)';
const FILE = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const MONO = {fontFamily: 'var(--ifm-font-family-monospace)'};

const BOXES = [
  {id: 'etcd', x: 16, y: 28, w: 124, h: 60, color: BK, title: 'etcd · cp-1', sub: ['https://127.0.0.1:2379'], tip: '살아 있는 etcd 스태틱 파드입니다. etcdctl은 이 주소에 TLS 클라이언트 인증서로 붙어 스냅샷을 받습니다. 뜨는 동안 etcd는 계속 요청을 처리합니다.'},
  {id: 'file', x: 320, y: 28, w: 124, h: 60, color: FILE, title: '스냅샷 파일', sub: ['etcd-20261216-0200.db', 'etcdutl status로 확인'], tip: '/opt/backup/etcd-20261216-0200.db에 저장된 파일입니다. etcdutl snapshot status로 REVISION과 TOTAL KEYS를 확인합니다. Secret이 들어 있으니 암호화해 노드 밖으로 옮깁니다.'},
  {id: 'stop', x: 16, y: 136, w: 112, h: 58, color: RS, title: '① API 서버 멈춤', sub: ['kube-apiserver.yaml', '디렉터리 밖으로'], tip: '복구 중에 API 서버가 옛 데이터와 새 데이터를 섞어 보지 않도록 먼저 멈춥니다. 스태틱 파드라 매니페스트 파일을 /etc/kubernetes/manifests 밖으로 옮기면 kubelet이 내립니다.'},
  {id: 'restore', x: 138, y: 136, w: 150, h: 58, color: RS, title: '② 새 디렉터리에 풀기', sub: ['etcdutl snapshot restore', '→ /var/lib/etcd-restore'], tip: '스냅샷 파일을 etcd가 쓰지 않는 새 디렉터리에 풉니다. 디렉터리는 없어야 하고 etcdutl이 만듭니다. etcd 3.6부터 이 명령은 etcdctl에 없습니다.'},
  {id: 'path', x: 298, y: 136, w: 146, h: 58, color: RS, title: '③ hostPath 바꾸기', sub: ['etcd.yaml 의 etcd-data', '→ /var/lib/etcd-restore'], tip: 'etcd.yaml에서 이름이 etcd-data인 볼륨의 hostPath path 한 줄만 바꿉니다. 컨테이너 안 경로와 --data-dir 플래그는 그대로 둡니다. 저장하면 kubelet이 알아챕니다.'},
  {id: 'rerun', x: 298, y: 216, w: 146, h: 58, color: RS, title: '④ etcd 다시 뜸', sub: ['kubelet이 새 매니페스트로', 'crictl ps --name etcd'], tip: 'kubelet이 바뀐 매니페스트로 etcd 파드를 새로 만듭니다. 1분 가까이 걸릴 수 있으니 crictl ps로 컨테이너가 Running으로 남는지 보며 기다립니다.'},
  {id: 'api', x: 138, y: 216, w: 150, h: 58, color: RS, title: '⑤ API 서버 되살리기', sub: ['매니페스트 되돌리기', 'systemctl restart kubelet'], tip: 'kube-apiserver.yaml을 manifests 디렉터리로 되돌립니다. 스케줄러와 컨트롤러 매니저도 옛 데이터에 기대지 않도록 kubelet을 재시작해 다시 띄웁니다.'},
  {id: 'check', x: 16, y: 216, w: 112, h: 58, color: RS, title: '⑥ 확인', sub: ['kubectl get pods -A', 'kubeadm-config 수정'], tip: 'kubectl이 응답하는지, rag의 오브젝트가 스냅샷 시점으로 돌아왔는지 봅니다. kubeadm-config ConfigMap의 etcd.local.dataDir도 새 경로로 바꿔야 다음 업그레이드가 옛 경로로 되돌리지 않습니다.'},
];
const byId = Object.fromEntries(BOXES.map((b) => [b.id, b]));

export default function EtcdBackupRestorePath() {
  const {tipProps, tipLayer} = useSvgTip();
  const E = byId.etcd;
  const F = byId.file;
  const midY = (b) => b.y + b.h / 2;

  const box = (b) => (
    <g key={b.id} {...tipProps(b.tip)}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={8} fill={tint(b.color, 12)} stroke={b.color} strokeWidth={1.5} pointerEvents="all" />
      <text x={b.x + b.w / 2} y={b.y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
        {b.title}
      </text>
      <TipMark x={b.x + b.w / 2} y={b.y + 18} text={b.title} size={12} bold />
      {b.sub.map((line, i) => (
        <text key={line} x={b.x + b.w / 2} y={b.y + 35 + i * 14} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, ...(line.startsWith('→') ? MONO : {})}}>
          {line}
        </text>
      ))}
    </g>
  );

  const arrow = (x1, y1, x2, y2, color, id) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} markerEnd={`url(#${id})`} />;

  return (
    <Viz
      title="etcd 백업과 복구의 흐름"
      caption="위 줄은 살아 있는 etcd에 붙어 스냅샷을 받는 백업, 아래 두 줄은 스냅샷 파일로 etcd를 되돌리는 복구입니다. 백업은 etcdctl, 파일 확인과 복구는 etcdutl이 맡습니다. 경로와 파일 이름은 이 페이지의 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="백업: etcdctl이 https://127.0.0.1:2379의 etcd에 인증서로 붙어 snapshot save로 파일을 만들고, etcdutl snapshot status로 확인한다. 엔드포인트와 인증서 경로는 etcd.yaml 매니페스트에서 찾는다. 복구: 1 API 서버 매니페스트를 빼서 멈춘다. 2 etcdutl snapshot restore로 새 디렉터리 /var/lib/etcd-restore에 푼다. 3 etcd.yaml의 etcd-data hostPath를 새 디렉터리로 바꾼다. 4 kubelet이 etcd를 다시 띄운다. 5 API 서버 매니페스트를 되돌리고 kubelet을 재시작한다. 6 kubectl로 확인하고 kubeadm-config의 dataDir을 고친다. 컨테이너 안 경로는 늘 /var/lib/etcd이고 바뀌는 것은 노드 쪽 hostPath다."
        >
          <defs>
            <marker id="ebrpArrowB" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={BK} />
            </marker>
            <marker id="ebrpArrowR" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={RS} />
            </marker>
          </defs>

          <text x={16} y={18} className={s.ts} style={{fontWeight: 700, fill: BK}}>
            백업 (etcdctl, 살아 있는 etcd에 붙음)
          </text>
          <text x={16} y={126} className={s.ts} style={{fontWeight: 700, fill: RS}}>
            복구 (etcdutl, 오프라인)
          </text>

          {/* 백업 화살표와 경로 메모 */}
          <g {...tipProps('etcdctl --endpoints=https://127.0.0.1:2379 --cacert --cert --key snapshot save 파일. 네 값은 etcd.yaml의 listen-client-urls, trusted-ca-file, cert-file, key-file 플래그에서 찾습니다. peer- 로 시작하는 플래그는 멤버끼리 쓰는 것이라 고르지 않습니다.')}>
            {arrow(E.x + E.w + 2, E.y + 20, F.x - 3, F.y + 20, BK, 'ebrpArrowB')}
            <line x1={E.x + E.w + 2} y1={E.y + 20} x2={F.x - 3} y2={F.y + 20} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <text x={(E.x + E.w + F.x) / 2} y={E.y + 14} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 700, ...MONO}}>
              snapshot save
            </text>
            <rect x={164} y={58} width={132} height={32} rx={6} fill={SURF} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" pointerEvents="all" />
            <line x1={230} y1={58} x2={230} y2={E.y + 22} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
            <text x={230} y={71} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, ...MONO}}>
              --cacert --cert --key
            </text>
            <text x={230} y={84} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
              etcd.yaml 에서 찾음
            </text>
          </g>

          {/* 파일 -> 복구 ② */}
          <path d={`M${F.x + F.w / 2} ${F.y + F.h + 2} V112 H${byId.restore.x + byId.restore.w / 2} V${byId.restore.y - 3}`} fill="none" stroke={FILE} strokeWidth={1.5} strokeDasharray="5 3" markerEnd="url(#ebrpArrowR)" />

          {/* 복구 화살표 */}
          {arrow(byId.stop.x + byId.stop.w + 2, midY(byId.stop), byId.restore.x - 3, midY(byId.restore), RS, 'ebrpArrowR')}
          {arrow(byId.restore.x + byId.restore.w + 2, midY(byId.restore), byId.path.x - 3, midY(byId.path), RS, 'ebrpArrowR')}
          {arrow(byId.path.x + byId.path.w / 2, byId.path.y + byId.path.h + 2, byId.rerun.x + byId.rerun.w / 2, byId.rerun.y - 3, RS, 'ebrpArrowR')}
          {arrow(byId.rerun.x - 2, midY(byId.rerun), byId.api.x + byId.api.w + 3, midY(byId.api), RS, 'ebrpArrowR')}
          {arrow(byId.api.x - 2, midY(byId.api), byId.check.x + byId.check.w + 3, midY(byId.check), RS, 'ebrpArrowR')}

          {BOXES.map(box)}

          {/* 메모 */}
          <g {...tipProps('etcd 컨테이너는 안에서 늘 /var/lib/etcd를 데이터 디렉터리로 씁니다. 그 경로가 노드의 어느 디렉터리인지를 hostPath가 정하므로, 복구에서 바꿀 곳은 hostPath 한 줄입니다. --data-dir 플래그만 바꾸면 컨테이너 안에 빈 디렉터리가 생겨 빈 클러스터로 뜹니다.')}>
            <rect x={16} y={286} width={W - 32} height={36} rx={7} fill={tint(MUTED, 5)} stroke={MUTED} strokeWidth={1} pointerEvents="all" />
            <text x={W / 2} y={301} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              컨테이너 안: --data-dir=/var/lib/etcd, mountPath /var/lib/etcd (그대로)
            </text>
            <text x={W / 2} y={315} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 700, fill: RS}}>
              노드 쪽: hostPath /var/lib/etcd → /var/lib/etcd-restore (이것만 바꿈)
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
