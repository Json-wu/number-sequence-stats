"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { BallColor, OmissionTable } from "@/lib/omission";

const BALL_CLASS: Record<BallColor, string> = {
  red: "bg-red-500",
  blue: "bg-blue-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
};

const LINE_COLOR: Record<BallColor, string> = {
  red: "#ef4444",
  blue: "#3b82f6",
  green: "#10b981",
  amber: "#f59e0b",
};

type LineSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
};

/** 连线停在色球圆边，不穿过中间的数字。宽一点的色球按胶囊边计算。 */
function borderPoint(
  rect: DOMRect,
  sheet: DOMRect,
  towardX: number,
  towardY: number,
): { x: number; y: number } {
  const cx = rect.left - sheet.left + rect.width / 2;
  const cy = rect.top - sheet.top + rect.height / 2;
  const radius = rect.height / 2;
  const dx = towardX - cx;
  const dy = towardY - cy;
  const length = Math.hypot(dx, dy);
  if (length < 1 || radius <= 0) {
    return { x: cx, y: cy };
  }

  const ux = dx / length;
  const uy = dy / length;
  const capOffset = Math.max(0, rect.width / 2 - radius);
  if (capOffset < 0.5) {
    return { x: cx + ux * radius, y: cy + uy * radius };
  }

  if (Math.abs(uy) > 1e-4) {
    const flatDistance = radius / Math.abs(uy);
    if (Math.abs(ux * flatDistance) <= capOffset) {
      return { x: cx + ux * flatDistance, y: cy + uy * flatDistance };
    }
  }

  const capDx = Math.sign(ux || 1) * capOffset;
  const b = -2 * ux * capDx;
  const c = capDx * capDx - radius * radius;
  const root = Math.sqrt(Math.max(0, b * b - 4 * c));
  const distance = (-b + root) / 2;
  return { x: cx + ux * distance, y: cy + uy * distance };
}

const LEAD_WIDTHS = [76, 40, 132];

export function OmissionChart({
  table,
  showLine,
}: {
  table: OmissionTable;
  showLine: boolean;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<LineSegment[]>([]);
  const leadCount = 3 + table.extraTitles.length;
  const flatHeaders = table.groups.flatMap((group) => group.headers);
  const compact = table.groups.some((group) => group.headers.some((header) => header.length === 2));

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || !showLine) {
      setLines([]);
      return;
    }

    const measure = () => {
      const sheetRect = sheet.getBoundingClientRect();
      const next: LineSegment[] = [];
      for (const group of table.groups) {
        if (!group.connect) {
          continue;
        }
        const hits = [...sheet.querySelectorAll<HTMLElement>(`[data-line="${group.id}"]`)];
        for (let index = 0; index < hits.length - 1; index += 1) {
          const start = hits[index]?.getBoundingClientRect();
          const end = hits[index + 1]?.getBoundingClientRect();
          if (!start || !end) {
            continue;
          }
          const startCenter = {
            x: start.left - sheetRect.left + start.width / 2,
            y: start.top - sheetRect.top + start.height / 2,
          };
          const endCenter = {
            x: end.left - sheetRect.left + end.width / 2,
            y: end.top - sheetRect.top + end.height / 2,
          };
          const from = borderPoint(start, sheetRect, endCenter.x, endCenter.y);
          const to = borderPoint(end, sheetRect, startCenter.x, startCenter.y);
          const forward =
            (to.x - from.x) * (endCenter.x - startCenter.x) +
            (to.y - from.y) * (endCenter.y - startCenter.y);
          if (forward <= 0) {
            continue;
          }
          next.push({
            x1: from.x,
            y1: from.y,
            x2: to.x,
            y2: to.y,
            color: LINE_COLOR[group.color],
          });
        }
      }
      setLines(next);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [showLine, table]);

  return (
    <div ref={sheetRef} className="relative mt-4 rounded-2xl border border-line bg-card">
      <table className={`min-w-max border-collapse text-center text-ink ${compact ? "text-[11px]" : "text-[12px]"}`}>
        <thead className="sticky top-[65px] z-[5]">
          <tr>
            <StickyHead left={0} width={LEAD_WIDTHS[0] ?? 76} rowSpan={2}>
              期号
            </StickyHead>
            <StickyHead left={LEAD_WIDTHS[0] ?? 76} width={LEAD_WIDTHS[1] ?? 40} rowSpan={2}>
              星期
            </StickyHead>
            <StickyHead
              left={(LEAD_WIDTHS[0] ?? 76) + (LEAD_WIDTHS[1] ?? 40)}
              width={LEAD_WIDTHS[2] ?? 132}
              rowSpan={2}
            >
              开奖号
            </StickyHead>
            {table.extraTitles.map((title) => (
              <th
                key={title}
                rowSpan={2}
                className="sticky top-[65px] z-[5] min-w-12 border border-line bg-background px-2 font-medium"
              >
                {title}
              </th>
            ))}
            {table.groups.map((group) => (
              <th
                key={group.id}
                colSpan={group.headers.length}
                className="sticky top-[65px] z-[5] border border-line bg-background px-1 py-1 font-medium"
              >
                {group.title}
              </th>
            ))}
          </tr>
          <tr>
            {table.groups.map((group) =>
              group.headers.map((header) => (
                <th
                  key={`${group.id}-${header}`}
                  className={`sticky top-[92px] z-[5] border border-line bg-background font-normal text-muted ${
                    header.length > 2
                      ? "min-w-14 px-0.5 py-1"
                      : compact
                        ? "min-w-[22px] px-0 py-0.5 text-[10px]"
                        : "min-w-7 px-0.5 py-1"
                  }`}
                >
                  {header}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={row.issue} className={rowIndex % 2 === 0 ? "bg-card" : "bg-background"}>
              <StickyCell left={0} width={LEAD_WIDTHS[0] ?? 76} zebra={rowIndex % 2 === 1}>
                {row.issue}
              </StickyCell>
              <StickyCell
                left={LEAD_WIDTHS[0] ?? 76}
                width={LEAD_WIDTHS[1] ?? 40}
                zebra={rowIndex % 2 === 1}
              >
                {row.weekday}
              </StickyCell>
              <StickyCell
                left={(LEAD_WIDTHS[0] ?? 76) + (LEAD_WIDTHS[1] ?? 40)}
                width={LEAD_WIDTHS[2] ?? 132}
                zebra={rowIndex % 2 === 1}
              >
                <span className="font-medium tracking-wide">{row.result}</span>
              </StickyCell>
              {row.extras.map((value, index) => (
                <td key={`${row.issue}-extra-${index}`} className="border-b border-r border-line px-1">
                  {value}
                </td>
              ))}
              {row.groups.map((group, groupIndex) =>
                group.map((cell, cellIndex) => {
                  const spec = table.groups[groupIndex];
                  return (
                    <td
                      key={`${row.issue}-${spec?.id}-${cellIndex}`}
                      className={`border-b border-r border-line ${compact ? "px-0 py-px" : "px-0.5 py-0.5"}`}
                    >
                      {cell.hit ? (
                        <span
                          data-line={spec?.connect ? spec.id : undefined}
                          className={`inline-flex items-center justify-center rounded-full font-medium leading-none text-white ${
                            cell.text.length > 2
                              ? "h-[18px] min-w-12 px-1"
                              : cell.text.length > 1
                                ? "size-[18px] px-0 text-[10px]"
                                : "size-[18px] px-0"
                          } ${BALL_CLASS[spec?.color ?? "red"]}`}
                        >
                          {cell.text}
                        </span>
                      ) : (
                        <span className={compact ? "text-[10px] leading-none text-muted" : "text-muted"}>
                          {cell.text}
                        </span>
                      )}
                    </td>
                  );
                }),
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          {table.summaries.map((summary) => (
            <tr key={summary.label} className="bg-background font-medium">
              <td
                colSpan={leadCount}
                className="sticky left-0 z-[3] border-t border-r border-line bg-background px-2 py-1 text-left"
              >
                {summary.label}
              </td>
              {summary.values.map((value, index) => (
                <td
                  key={`${summary.label}-${flatHeaders[index] ?? index}-${index}`}
                  className="border-t border-r border-line px-0.5 py-1 text-muted"
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tfoot>
      </table>
      {showLine && lines.length > 0 ? (
        <svg className="pointer-events-none absolute left-0 top-0 h-full w-full overflow-visible">
          {lines.map((line, index) => (
            <line
              key={`${line.x1}-${line.y1}-${index}`}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={line.color}
              strokeWidth="1.5"
              strokeLinecap="butt"
            />
          ))}
        </svg>
      ) : null}
    </div>
  );
}

function StickyHead({
  left,
  width,
  rowSpan,
  children,
}: {
  left: number;
  width: number;
  rowSpan: number;
  children: string;
}) {
  return (
    <th
      rowSpan={rowSpan}
      style={{ left, minWidth: width }}
      className="sticky top-[65px] z-[6] border border-line bg-background px-2 py-1 font-medium"
    >
      {children}
    </th>
  );
}

function StickyCell({
  left,
  width,
  zebra,
  children,
}: {
  left: number;
  width: number;
  zebra: boolean;
  children: ReactNode;
}) {
  return (
    <td
      style={{ left, minWidth: width }}
      className={`sticky z-[4] border border-line px-2 py-1 ${zebra ? "bg-background" : "bg-card"}`}
    >
      {children}
    </td>
  );
}
