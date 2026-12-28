import type { SetMark } from './review.ts';

/** One piece per planned set: goal reached, too little, not done. */
export const SetBar = ({ marks }: { marks: SetMark[] }) => {
  const hits = marks.filter((x) => x === 'hit').length;
  return marks.length > 0 && <span className="setbar" role="img" aria-label={`${hits} z ${marks.length} serii zgodnie z celem`}>{marks.map((x, n) => <i key={n} className={x} />)}</span>;
};
export const SetLegend = () => <p className="legend"><span><i className="hit" />cel zrobiony</span><span><i className="short" />za mało powtórzeń</span><span><i className="none" />nie zrobiona</span></p>;
