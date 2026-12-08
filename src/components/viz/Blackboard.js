import React, {useMemo, useState} from 'react';
import katex from 'katex';
import {Viz, styles as vs, cx} from './Viz';
import s from './Blackboard.module.css';

// 칠판 판서 그림: 계산을 [lhs][rhs][note] 세 칸으로 한 줄씩 적어 보여 준다.
// parts: [{head, lines: [{lhs, rhs, note}]}]  (lhs, rhs는 TeX, note는 평문. lhs가 빈 줄은 앞 줄의 이어쓰기)
// 수식 안 강조색은 데이터 쪽에서 \textcolor{CHALK.yellow}{...}처럼 직접 지정한다.
export const CHALK = {yellow: '#f5d76e', blue: '#8fd3f4', pink: '#f4a6b8'};

const tex = (src) => {
  if (!src) return '';
  return katex.renderToString(src, {throwOnError: false, output: 'html'});
};

export default function Blackboard({title, caption, parts}) {
  const rows = useMemo(() => {
    const out = [];
    parts.forEach((p, pi) => {
      p.lines.forEach((l, li) => {
        out.push({
          pi,
          first: li === 0,
          head: li === 0 ? p.head : null,
          lhs: tex(l.lhs),
          rhs: tex(l.rhs),
          note: l.note || '',
        });
      });
    });
    return out;
  }, [parts]);

  const total = rows.length;
  const [shown, setShown] = useState(total);
  const [fresh, setFresh] = useState(-1);

  const reset = () => {
    setShown(Math.min(1, total));
    setFresh(-1);
  };
  const next = () => {
    if (shown >= total) return;
    setFresh(shown);
    setShown(shown + 1);
  };
  const all = () => {
    setShown(total);
    setFresh(-1);
  };

  return (
    <Viz title={title} caption={caption}>
      <div className={s.bar}>
        <button type="button" className={vs.btn} onClick={reset}>
          처음부터
        </button>
        <button type="button" className={vs.btn} onClick={next} disabled={shown >= total}>
          다음 줄
        </button>
        <button type="button" className={vs.btn} onClick={all}>
          전부 보기
        </button>
        <span className={s.count}>
          {shown} / {total}
        </span>
      </div>
      <div className={s.board}>
        <div className={s.scroll} style={{overflowX: 'auto'}}>
          <div className={s.grid}>
            {rows.map((r, i) => {
              const hid = i >= shown ? s.hid : '';
              const fr = i === fresh ? s.fresh : '';
              const key = `${r.pi}-${i}`;
              return (
                <React.Fragment key={key}>
                  {r.head ? (
                    <div className={cx(s.head, r.pi > 0 && s.headSep, hid)}>{r.head}</div>
                  ) : null}
                  <div
                    className={cx(s.lhs, hid, fr)}
                    dangerouslySetInnerHTML={{__html: r.lhs}}
                  />
                  <div
                    className={cx(s.rhs, hid, fr)}
                    dangerouslySetInnerHTML={{__html: r.rhs}}
                  />
                  <div className={cx(s.note, !r.note && s.noteEmpty, hid, fr)}>{r.note ? `# ${r.note}` : ''}</div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </Viz>
  );
}
