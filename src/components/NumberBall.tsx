import { ballClass, formatBallNumber, type BallKind, type BallSize } from "@/lib/format";

export function NumberBall({
  value,
  kind,
  size = "md",
  pad = false,
  matched,
}: {
  value: number;
  kind: BallKind;
  size?: BallSize;
  pad?: boolean;
  matched?: boolean;
}) {
  return <span className={`${ballClass(kind, size)}${matched === undefined ? "" : matched ? " ball-hit" : " ball-miss"}`} aria-label={matched === undefined ? undefined : `${kind === "special" ? "特别号" : "主号"} ${formatBallNumber(value, pad)}，${matched ? "命中" : "未命中"}`}>
    {formatBallNumber(value, pad)}{matched ? <span className="ball-hit-check" aria-hidden="true">✓</span> : null}
  </span>;
}

export function NumberRow({
  main,
  special = [],
  size = "md",
  pad,
  mainMatches,
  specialMatches,
}: {
  main: number[];
  special?: number[];
  size?: BallSize;
  pad?: boolean;
  mainMatches?: boolean[];
  specialMatches?: boolean[];
}) {
  const shouldPad = pad ?? Math.max(0, ...main, ...special) > 9;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {main.map((value, index) => (
        <NumberBall key={`main-${index}-${value}`} value={value} kind="main" size={size} pad={shouldPad} matched={mainMatches?.[index]} />
      ))}
      {special.map((value, index) => (
        <NumberBall
          key={`special-${index}-${value}`}
          value={value}
          kind="special"
          size={size}
          pad={shouldPad}
          matched={specialMatches?.[index]}
        />
      ))}
    </div>
  );
}
