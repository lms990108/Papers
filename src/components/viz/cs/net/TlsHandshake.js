import React from 'react';
import {Sequence} from './common';

const MSGS = [
  {from: 0, to: 1, label: 'ClientHello: 이름, 키 조각', note: '접속하려는 이름(SNI), 지원하는 TLS 버전과 암호 방식, 키를 만들 재료를 보냅니다.'},
  {from: 1, to: 0, label: 'ServerHello: 키 조각', note: '서버가 방식을 고르고 자기 재료를 보냅니다. 이때부터 양쪽은 같은 대칭 키를 계산할 수 있고, 뒤의 내용은 암호화됩니다.'},
  {from: 1, to: 0, label: '인증서 + 서명 + Finished', note: '서버가 인증서를 보내고, 지금까지 주고받은 내용에 비밀 키로 서명합니다.'},
  {from: 0, to: 0, label: '인증서와 서명 검사', note: '이름이 맞는지, 기간 안인지, 믿는 CA까지 이어지는지, 서명이 맞는지 확인합니다. 하나라도 틀리면 여기서 끊습니다.'},
  {from: 0, to: 1, label: 'Finished', note: '클라이언트가 확인을 마쳤다고 알립니다.'},
  {from: 0, to: 1, label: '암호화된 HTTP 요청', color: 'var(--vok)', note: '이제 HTTP 요청과 응답이 대칭 키로 암호화돼 오갑니다.'},
];

export default function TlsHandshake() {
  return (
    <Sequence
      id="tlsseq"
      title="TLS 1.3 핸드셰이크"
      caption="TCP 연결이 열린 다음에 시작합니다. 일부 메시지는 생략했습니다."
      lanes={['클라이언트', '서버']}
      msgs={MSGS}
      intro="Next를 눌러 연결이 암호화되기까지를 따라갑니다."
      aria="클라이언트가 ClientHello를 보내고 서버가 ServerHello, 인증서, 서명, Finished를 보낸다. 클라이언트는 인증서를 검사한 뒤 Finished와 암호화된 HTTP 요청을 보낸다."
    />
  );
}
