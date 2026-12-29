import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 같은 레코드를 JSON(55바이트)과 Protobuf(23바이트)로 적었을 때 바이트가 무엇에 쓰이는지 비교.

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const U = 10;
const NAME = 'var(--vb)';
const VAL = 'var(--va)';

// [바이트 수, 값 여부]
const JSON_PARTS = [[6, 0], [4, 1], [8, 0], [9, 1], [9, 0], [4, 1], [10, 0], [4, 1], [1, 0]];
const PB_PARTS = [[1, 0], [2, 1], [2, 0], [7, 1], [1, 0], [8, 1], [1, 0], [1, 1]];

function Strip({y, parts}) {
  let x = 24;
  return parts.map(([n, v], i) => {
    const px = x;
    x += n * U;
    return <rect key={i} x={px} y={y} width={n * U} height={28} fill={tint(v ? VAL : NAME, v ? 30 : 30)} stroke={v ? VAL : NAME} />;
  });
}

export default function SerializeBytes() {
  return (
    <Viz title="레코드 하나가 차지하는 바이트" caption="파랑은 값, 주황은 필드 이름·기호·필드 번호처럼 값이 아닌 부분입니다. 한 칸 폭이 1바이트입니다.">
      <svg viewBox="0 0 600 150" className={s.svg} role="img" aria-label="JSON은 55바이트 중 값이 21바이트이고 나머지 34바이트는 필드 이름과 따옴표, 쉼표, 괄호다. Protobuf는 23바이트 중 값이 18바이트이고 필드 번호와 길이가 5바이트다.">
        <text x={24} y={22} className={s.t} style={{fontWeight: 700}}>JSON 55바이트: 값 21, 나머지 34</text>
        <Strip y={32} parts={JSON_PARTS} />
        <text x={24} y={100} className={s.t} style={{fontWeight: 700}}>Protobuf 23바이트: 값 18, 나머지 5</text>
        <Strip y={110} parts={PB_PARTS} />
      </svg>
    </Viz>
  );
}
