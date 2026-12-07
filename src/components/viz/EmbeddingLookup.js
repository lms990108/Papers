import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, fmt, styles as s} from './Viz';
import {useSvgTip} from './SvgTip';

const TOKENS = [
  {t: '오늘', v: [1, 0]},
  {t: '날씨', v: [0, 1]},
  {t: '좋다', v: [1, 1]},
  {t: '나쁘다', v: [0, 0]},
];
const POS = [
  [0.1, 0],
  [0.2, 0],
  [0.3, 0],
  [0.4, 0],
];
const COLORS = ['var(--vb)', 'var(--va)', 'var(--vc)', 'var(--vok)'];

// 설명이 있는 이름표에는 점선 밑줄을 긋고 hover 풀이를 단다.
const MARK = {cursor: 'help', textDecoration: 'underline dotted', textUnderlineOffset: 3};
const TIPS = {
  table: '임베딩 표입니다. token 번호가 행 번호이고, 한 행이 그 token의 벡터입니다. 이 장난감 표는 4행 2열이고, 실제 표는 사전 크기만큼 행이 있고 열이 수백에서 수천 개입니다.',
  no: '번호: token마다 붙은 번호입니다. 표에서 몇 번째 행을 읽을지 알려 주는 행 번호이기도 합니다.',
  token: 'token: 글을 자른 조각입니다. 여기서는 단어 하나가 token 하나입니다.',
  vec: '목록: 그 token의 벡터입니다. 숫자 두 개가 한 줄로 놓여 있고, 학습으로 값이 정해지는 파라미터입니다.',
  sentence: '선택한 단어를 이어 만든 문장입니다. 문장은 먼저 token 번호의 열로 바뀝니다.',
  slot: '자리: 문장에서 몇 번째 token인지입니다.',
  id: '번호: 그 자리 token의 번호입니다. 모델에 들어가는 것은 이 번호가 아니라, 번호가 가리키는 표의 행입니다.',
  row: '읽은 행: 번호로 표에서 읽어 온 행입니다. 같은 token이면 어느 자리에 있든 같은 행이 나옵니다.',
  posList: '위치 목록: 몇 번째 자리인지를 나타내는 벡터입니다. 표에는 순서 정보가 없어서 자리마다 따로 만든 벡터를 더해 줍니다. 값은 설명용입니다.',
  x: '입력 x: 읽은 행에 위치 목록을 칸마다 더한 벡터입니다. 이것이 모델에 실제로 들어가는 입력입니다.',
  hotTitle: '원-핫 목록에 표를 곱한 결과를 보여 줍니다. 곱셈으로도 행을 읽을 수 있다는 것을 확인하는 부분입니다.',
  hot: '원-핫 목록: 그 token의 번호 칸만 1이고 나머지는 0인 벡터입니다. 사전이 4개라 4칸입니다.',
  times: '× 표 =: 원-핫 벡터에 위의 임베딩 표를 곱한 결과입니다. 1인 칸이 가리키는 행만 남고 나머지 행은 0이 곱해져 사라집니다.',
  same: '행 읽기와 같은가: 곱한 결과가 번호로 행을 바로 읽은 값과 같은지입니다. 항상 같습니다.',
};

export default function EmbeddingLookup() {
  const {tipProps, tipLayer} = useSvgTip();
  // 컴포넌트가 아니라 함수로 호출한다(렌더마다 새 컴포넌트가 되면 hover 중에 요소가 다시 만들어진다).
  const T = (k, label) => (
    <span {...tipProps(TIPS[k])} style={MARK}>
      {label}
    </span>
  );
  const [ids, setIds] = useState([0, 1]);
  const [pos, setPos] = useState(false);
  const [onehot, setOnehot] = useState(false);

  const add = (i) => ids.length < 4 && setIds([...ids, i]);
  const rows = ids.map((i) => TOKENS[i].v);
  const x = rows.map((r, k) => r.map((e, j) => e + POS[k][j]));
  const hot = ids.map((i) => TOKENS.map((_, j) => (i === j ? 1 : 0)));
  const prod = hot.map((h) => [0, 1].map((c) => h.reduce((acc, p, j) => acc + p * TOKENS[j].v[c], 0)));

  return (
    <Viz
      title="문장을 번호로, 번호를 표의 행으로"
      caption="단어 버튼을 눌러 문장을 만들어 보세요(최대 4개). 문장의 단어마다 표의 한 행을 읽어 오고, 그 행들이 망에 들어가는 목록입니다."
    >
      <Controls>
        {TOKENS.map((tk, i) => (
          <Btn key={tk.t} onClick={() => add(i)}>
            + {tk.t}
          </Btn>
        ))}
        <Btn onClick={() => setIds([])}>지우기</Btn>
        <Btn on={pos} onClick={() => setPos(!pos)}>위치 목록 더하기</Btn>
        <Btn on={onehot} onClick={() => setOnehot(!onehot)}>원-핫 × 표로 계산</Btn>
      </Controls>

      <div className={s.tipWrap}>
      <div className={s.two}>
        <div>
          <div className={s.title}>
            {T('table', '임베딩 표 (4행 2열)')}
          </div>
          <table className={s.grid}>
            <thead>
              <tr>
                <th>
                  {T('no', '번호')}
                </th>
                <th>
                  {T('token', 'token')}
                </th>
                <th>
                  {T('vec', '목록')}
                </th>
              </tr>
            </thead>
            <tbody>
              {TOKENS.map((tk, i) => {
                const used = ids.includes(i);
                return (
                  <tr key={tk.t}>
                    <td>{i}</td>
                    <td className={used ? s.cellOn : undefined}>{tk.t}</td>
                    <td className={used ? s.cellOn : undefined}>{tk.v.join(', ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div>
          <div className={s.title}>
            {T('sentence', '문장')}: {ids.length ? ids.map((i) => TOKENS[i].t).join(' ') : '(비어 있음)'}
          </div>
          {ids.length ? (
            <table className={s.grid}>
              <thead>
                <tr>
                  <th>
                    {T('slot', '자리')}
                  </th>
                  <th>
                    {T('id', '번호')}
                  </th>
                  <th>
                    {T('row', '읽은 행')}
                  </th>
                  {pos ? (
                    <th>
                      {T('posList', '+ 위치 목록')}
                    </th>
                  ) : null}
                  {pos ? (
                    <th>
                      {T('x', '= 입력 x')}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {ids.map((id, k) => (
                  <tr key={k}>
                    <td>{k + 1}</td>
                    <td style={{color: COLORS[k]}}>{id}</td>
                    <td>{rows[k].join(', ')}</td>
                    {pos ? <td>{POS[k].join(', ')}</td> : null}
                    {pos ? <td>{x[k].map((v) => fmt(v, 1)).join(', ')}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Note>위의 단어 버튼으로 문장을 만들어 보세요.</Note>
          )}
        </div>
      </div>

      {onehot && ids.length ? (
        <div>
          <div className={s.title} style={{marginTop: 12}}>
            {T('hotTitle', '원-핫 목록(자리 × 4칸)에 표를 곱한 결과')}
          </div>
          <table className={s.grid}>
            <thead>
              <tr>
                <th>자리</th>
                <th>
                  {T('hot', '원-핫 목록')}
                </th>
                <th>
                  {T('times', '× 표 =')}
                </th>
                <th>
                  {T('same', '행 읽기와 같은가')}
                </th>
              </tr>
            </thead>
            <tbody>
              {ids.map((id, k) => (
                <tr key={k}>
                  <td>{k + 1}</td>
                  <td>[{hot[k].join(', ')}]</td>
                  <td>[{prod[k].join(', ')}]</td>
                  <td className={s.good}>같음</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Note>원-핫의 1이 있는 칸이 표에서 그 행만 골라냅니다. 그래서 구현에서는 곱하지 않고 번호로 행을 바로 읽습니다.</Note>
        </div>
      ) : null}
      {pos ? (
        <Note>
          같은 단어도 자리가 바뀌면 입력이 달라집니다. 예를 들어 오늘이 첫 자리면 [1, 0] + [0.1, 0] = [1.1, 0]이고, 둘째 자리면 [1, 0] + [0.2, 0] = [1.2, 0]입니다.
        </Note>
      ) : null}
      {tipLayer}
      </div>
    </Viz>
  );
}
