import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 게시글 4건을 차례로 token으로 잘라 역색인을 만들고, "연차 신청"을 검색한다.
// 단계: 0 빈 표 / 1~4 문서 1~4 넣기 / 5 검색.
// 색: 이번 단계에 추가된 항목 주황(--vb), 검색에 쓰는 줄 파랑(--va), 두 목록에 모두 있는 문서 초록(--vok).
// 좌표: viewBox 600 x 300.

const W = 600;
const H = 300;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const DOCS = [
  '휴가 신청 방법',
  '연차 휴가 일수',
  '연차 신청 절차',
  '출장 신청 방법 출장 신청 서식',
];
const QUERY = ['연차', '신청'];
const MAXSTEP = 5;

const NOTES = [
  '아직 넣은 문서가 없어서 단어 표가 비어 있습니다. 다음 걸음을 눌러 문서를 하나씩 넣습니다.',
  '문서 1을 공백에서 잘라 token 3개를 얻습니다. 세 단어 모두 처음 나와서 줄이 새로 생기고, 각 줄의 문서 목록에 1을 적습니다.',
  '"휴가"는 이미 줄이 있으므로 목록에 2만 덧붙입니다. "연차"와 "일수"는 줄을 새로 만듭니다.',
  '"연차"와 "신청" 목록에 3을 덧붙이고, "절차" 줄을 새로 만듭니다.',
  '문서 4에는 "출장"과 "신청"이 두 번씩 나옵니다. 목록에는 문서 번호를 한 번만 적고, 나온 횟수 2를 함께 적습니다(4×2). "방법" 목록에는 4를 덧붙이고 "서식" 줄은 새로 만듭니다.',
  '검색어 "연차 신청"도 "연차"와 "신청"으로 자른 뒤 두 줄만 읽습니다. 두 목록에 모두 있는 문서는 3번입니다. 1, 2, 4번도 단어 하나는 맞아서 결과에 함께 나오며, 순서는 점수로 정합니다.',
];

// 문서 1..n까지 넣은 단어 표(가나다순)
function indexOf(n) {
  const map = new Map();
  DOCS.slice(0, n).forEach((text, i) => {
    text.split(' ').forEach((t) => {
      if (!map.has(t)) map.set(t, new Map());
      const list = map.get(t);
      list.set(i + 1, (list.get(i + 1) || 0) + 1);
    });
  });
  return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'ko'));
}

function Chip({x, y, w, label, color, strong}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={22} rx={5} fill={color ? tint(color, 20) : SURF} stroke={color || LINE} strokeWidth={color ? 1.5 : 1} />
      <text x={x + w / 2} y={y + 15.5} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: strong ? 700 : 400}}>{label}</text>
    </g>
  );
}

export default function InvertedIndexBuild() {
  const [step, setStep] = useState(0);
  const search = step === 5;
  const rows = indexOf(Math.min(step, 4));
  const doc = step >= 1 && step <= 4 ? DOCS[step - 1] : null;
  const tokens = doc ? doc.split(' ') : [];
  const words = doc && step === 4 ? [tokens.slice(0, 3).join(' '), tokens.slice(3).join(' ')] : [doc];

  return (
    <Viz
      title="문서를 하나씩 넣으며 역색인 만들기"
      caption="token은 공백에서 잘랐습니다. 주황은 이번 걸음에 표에 추가된 항목입니다. 목록의 4×2는 4번 문서에 그 단어가 두 번 나온다는 뜻입니다."
    >
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAXSTEP, step + 1))}>다음 걸음</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>이전 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAXSTEP}</span>
      </Controls>
      <div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={
            search
              ? '검색어 연차 신청. 연차 줄의 문서 목록은 2, 3이고 신청 줄의 문서 목록은 1, 3, 4이다. 두 목록에 모두 있는 문서는 3이다.'
              : step === 0
                ? '빈 단어 표'
                : `문서 ${step}을 token ${tokens.join(', ')}로 잘라 넣은 단어 표. ${rows.map(([w, l]) => `${w}: ${Array.from(l.keys()).join(', ')}`).join('. ')}`
          }
        >
          {/* 왼쪽: 이번 문서 */}
          <rect x={8} y={8} width={212} height={284} rx={8} fill="none" stroke={LINE} />
          <text x={22} y={30} className={s.t} style={{fontWeight: 700}}>
            {search ? '검색어' : step === 0 ? '넣을 문서' : `문서 ${step}`}
          </text>
          {step === 0 ? <text x={22} y={58} className={s.ts}>아직 넣은 문서가 없습니다</text> : null}
          {doc ? (
            <g>
              {words.map((line, i) => (
                <text key={line} x={22} y={56 + i * 18} className={s.t}>{line}</text>
              ))}
              <text x={22} y={108} className={s.ts}>↓ 공백에서 잘라 만든 token</text>
              {tokens.map((t, i) => (
                <Chip key={`${t}-${i}`} x={22 + (i % 2) * 94} y={120 + Math.floor(i / 2) * 30} w={86} label={t} color="var(--vb)" />
              ))}
            </g>
          ) : null}
          {search ? (
            <g>
              <text x={22} y={56} className={s.t}>연차 신청</text>
              <text x={22} y={108} className={s.ts}>↓ 공백에서 잘라 만든 token</text>
              {QUERY.map((t, i) => (
                <Chip key={t} x={22 + i * 94} y={120} w={86} label={t} color="var(--va)" />
              ))}
              <text x={22} y={180} className={s.ts}>두 목록에 모두 있는 문서</text>
              <Chip x={22} y={190} w={86} label="문서 3" color="var(--vok)" strong />
            </g>
          ) : null}

          {/* 오른쪽: 단어 표 */}
          <rect x={232} y={8} width={360} height={284} rx={8} fill="none" stroke={LINE} />
          <text x={292} y={30} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>단어</text>
          <text x={364} y={30} className={s.t} style={{fontWeight: 700}}>문서 목록</text>
          <line x1={244} y1={40} x2={580} y2={40} stroke={LINE} />
          {rows.length === 0 ? <text x={412} y={150} textAnchor="middle" className={s.ts}>빈 표</text> : null}
          {rows.map(([word, list], i) => {
            const y = 48 + i * 30;
            const used = search && QUERY.includes(word);
            const isNewWord = !search && list.size === 1 && list.has(step);
            const wordColor = used ? 'var(--va)' : isNewWord ? 'var(--vb)' : null;
            return (
              <g key={word} opacity={search && !used ? 0.45 : 1}>
                {used ? <rect x={240} y={y - 3} width={344} height={28} rx={6} fill={tint('var(--va)', 10)} stroke="var(--va)" /> : null}
                <Chip x={256} y={y} w={72} label={word} color={wordColor} strong={used} />
                <text x={346} y={y + 15.5} textAnchor="middle" className={s.ts}>→</text>
                {Array.from(list.entries()).map(([id, count], j) => {
                  let color = null;
                  if (used) color = id === 3 ? 'var(--vok)' : 'var(--va)';
                  else if (!search && id === step) color = 'var(--vb)';
                  return (
                    <Chip key={id} x={364 + j * 58} y={y} w={50} label={count > 1 ? `${id}×${count}` : `${id}`} color={color} strong={used && id === 3} />
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
