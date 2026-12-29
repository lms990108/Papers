import React from 'react';
import {Sequence} from './common';

const MSGS = [
  {from: 1, to: 1, label: 'verifier 생성', note: '앱이 무작위 문자열 code_verifier를 만들고, 그 해시인 code_challenge를 계산합니다.'},
  {from: 1, to: 0, label: '로그인 주소로 이동', note: '앱이 브라우저를 인증 서버로 보냅니다. 주소에 client_id, 요청 권한(scope), code_challenge가 붙습니다.'},
  {from: 0, to: 2, label: '로그인·동의', note: '사용자는 인증 서버 화면에서 로그인하고 권한에 동의합니다. 앱은 비밀번호를 보지 못합니다.'},
  {from: 2, to: 1, label: 'code (브라우저 경유)', note: '인증 서버가 일회용 authorization code를 붙여 브라우저를 앱의 redirect_uri로 돌려보냅니다.'},
  {from: 1, to: 2, label: 'code + verifier', note: '앱이 인증 서버에 직접 code와 code_verifier를 보냅니다.'},
  {from: 2, to: 2, label: '해시해서 대조', note: 'verifier를 해시한 값이 처음에 받은 challenge와 같아야 합니다. code만 훔친 사람은 verifier를 모릅니다.'},
  {from: 2, to: 1, label: 'access token', note: '맞으면 access token을 줍니다. OIDC를 함께 쓰면 ID token도 옵니다.'},
  {from: 1, to: 3, label: 'Bearer token으로 호출', color: 'var(--vok)', note: '앱은 Authorization 헤더에 access token을 담아 API를 부릅니다.'},
];

export default function OauthPkce() {
  return (
    <Sequence
      id="oauthseq"
      title="authorization code + PKCE 흐름"
      caption="'로그인 주소로 이동'과 code 전달은 브라우저의 주소 이동(redirect)으로 일어납니다."
      lanes={['브라우저', '앱', '인증 서버', 'API']}
      msgs={MSGS}
      intro="Next를 눌러 앱이 비밀번호 없이 access token을 받는 과정을 따라갑니다."
      aria="앱이 verifier와 challenge를 만들고 브라우저를 인증 서버로 보낸다. 사용자가 로그인하면 code가 앱으로 돌아오고, 앱은 code와 verifier를 보내 access token을 받아 API를 호출한다."
    />
  );
}
