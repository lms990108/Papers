import React from 'react';
import {Sequence} from './common';

const MSGS = [
  {from: 0, to: 0, label: '내 캐시·hosts 확인', note: '브라우저·OS 캐시와 /etc/hosts 파일을 먼저 봅니다. 답이 있으면 여기서 끝납니다.'},
  {from: 0, to: 1, label: 'api.example.com?', note: '없으면 설정된 resolver에게 묻습니다. resolver가 대신 끝까지 알아 옵니다.'},
  {from: 1, to: 2, label: '.com은 어디?', note: 'resolver도 모르면 맨 위의 root 서버에 묻고, .com을 맡은 서버를 안내받습니다.'},
  {from: 1, to: 3, label: 'example.com은?', note: '.com 서버는 example.com을 맡은 네임서버가 어디인지 알려 줍니다.'},
  {from: 1, to: 4, label: '이름의 IP는?', note: '그 도메인의 네임서버가 원본 레코드를 가지고 있습니다. api.example.com의 IP를 묻습니다.'},
  {from: 4, to: 1, label: 'IP, TTL 300', note: '답에는 TTL이 붙습니다. resolver는 300초 동안 이 답을 적어 둡니다.'},
  {from: 1, to: 0, label: 'IP, 남은 TTL', note: '내 컴퓨터도 답을 받아 잠시 적어 둡니다. 이제 이 IP로 TCP 연결을 시작합니다.'},
];

export default function DnsLookup() {
  return (
    <Sequence
      id="dnsseq"
      title="api.example.com의 IP를 찾는 순서"
      caption="resolver의 캐시에 답이 있으면 root부터 묻는 과정은 건너뜁니다. 주소와 TTL은 설명용 값입니다."
      lanes={['내 컴퓨터', 'resolver', 'root', '.com', '네임서버']}
      msgs={MSGS}
      intro="Next를 눌러 캐시에 아무것도 없을 때의 조회를 따라갑니다."
      aria="내 컴퓨터가 캐시와 hosts를 확인한 뒤 resolver에게 묻고, resolver가 root, .com, example.com 네임서버를 차례로 거쳐 IP를 받아 돌려준다."
    />
  );
}
