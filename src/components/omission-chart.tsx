"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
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

export function OmissionChart({
  table,
  showLine,
  selectionKey,
  selectionTitle,
}: {
  table: OmissionTable;
  showLine: boolean;
  selectionKey: string;
  selectionTitle: string;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<LineSegment[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  const leadCount = 3 + table.extraTitles.length;
  const columns = useMemo(() => table.groups.flatMap(group =>
    group.headers.map(header => ({ id: `${group.id}:${header}`, header, group })),
  ), [table.groups]);
  const storageKey = `sequence:trend-selection:${selectionKey}`;
  const selectedIds = useMemo(() => new Set(selected), [selected]);
  const chosenGroups = table.groups.map(group => ({
    ...group,
    chosen: group.headers.filter(header => selectedIds.has(`${group.id}:${header}`)),
  })).filter(group => group.chosen.length);
  const compact = table.groups.some((group) => group.headers.some((header) => header.length === 2));

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      const allowed = new Set(columns.map(column => column.id));
      const valid = Array.isArray(stored)
        ? stored.filter((id): id is string => typeof id === "string" && allowed.has(id))
        : [];
      setSelected([...new Set(valid)]);
    } catch {
      setSelected([]);
    }
    setLoaded(true);
  }, [storageKey, columns]);

  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(storageKey, JSON.stringify(selected)); } catch {}
  }, [loaded, selected, storageKey]);

  function toggle(id: string) {
    setSelected(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
    setCopyMessage("");
  }

  async function copySelection() {
    const text = [selectionTitle, ...chosenGroups.map(group => `${group.title}：${group.chosen.join(" ")}`)].join("\n");
    try { await navigator.clipboard.writeText(text); setCopyMessage("已复制自选内容"); }
    catch { setCopyMessage("复制失败，可直接选中下方内容复制"); }
  }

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
    <>
    <div className="omission-selection-hint">
      <span>点击表头或底部号码可自选，再次点击取消。当前展示 {table.rows.length} 期。</span>
      <a href="#trend-self-pick">跳到自主选号 ↓</a>
    </div>
    <div className="omission-scroll" role="region" aria-label="号码走势图（可滚动查看）" tabIndex={0}>
    <div ref={sheetRef} className="omission-sheet relative mt-4 rounded-2xl border border-line bg-card">
      <table className={`omission-table min-w-max border-collapse text-center text-ink ${compact ? "text-[11px]" : "text-[12px]"}`}>
        <thead className="omission-head">
          <tr>
            <StickyHead column={0} rowSpan={2}>
              期号
            </StickyHead>
            <StickyHead column={1} rowSpan={2}>
              星期
            </StickyHead>
            <StickyHead column={2} rowSpan={2}>
              开奖号
            </StickyHead>
            {table.extraTitles.map((title) => (
              <th
                key={title}
                rowSpan={2}
                className="omission-heading omission-heading-extra min-w-12 border px-2 font-medium"
              >
                {title}
              </th>
            ))}
            {table.groups.map((group) => (
              <th
                key={group.id}
                colSpan={group.headers.length}
                data-color={group.color}
                className="omission-heading omission-group-heading border px-1 py-1 font-medium"
              >
                <span className="omission-group-title">{group.title}</span>
              </th>
            ))}
          </tr>
          <tr>
            {table.groups.map((group) =>
              group.headers.map((header) => (
                <th
                  key={`${group.id}-${header}`}
                  data-color={group.color}
                  className={`omission-number-heading border ${selectedIds.has(`${group.id}:${header}`) ? "is-selected" : ""} ${
                    header.length > 2
                      ? "min-w-14 px-0.5 py-1"
                      : compact
                        ? "min-w-[22px] px-0 py-0.5 text-[10px]"
                        : "min-w-7 px-0.5 py-1"
                  }`}
                >
                  <button
                    type="button"
                    className="omission-number-choice"
                    aria-label={`自选${group.title} ${header}`}
                    aria-pressed={selectedIds.has(`${group.id}:${header}`)}
                    onClick={() => toggle(`${group.id}:${header}`)}
                    disabled={!loaded}
                  >{header}</button>
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={row.issue} className={rowIndex % 2 === 0 ? "bg-card" : "bg-background"}>
              <StickyCell column={0} zebra={rowIndex % 2 === 1}>
                {row.issue}
              </StickyCell>
              <StickyCell column={1} zebra={rowIndex % 2 === 1}>
                {row.weekday}
              </StickyCell>
              <StickyCell column={2} zebra={rowIndex % 2 === 1}>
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
                      className={`omission-data-cell border-b border-r border-line ${selectedIds.has(`${spec?.id}:${spec?.headers[cellIndex]}`) ? "is-selected" : ""} ${compact ? "px-0 py-px" : "px-0.5 py-0.5"}`}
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
        <tfoot className="omission-footer">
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
                  key={`${summary.label}-${columns[index]?.id ?? index}`}
                  className={`omission-stat-cell border-t border-r border-line px-0.5 py-1 ${selectedIds.has(columns[index]?.id ?? "") ? "is-selected" : ""}`}
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
          <tr className="omission-pick-row" id="trend-self-pick">
            <th colSpan={leadCount} scope="row" className="omission-pick-label sticky left-0 z-[3] border px-2 text-left">
              自主选号<span>点击选中 / 再次取消</span>
            </th>
            {columns.map(column => (
              <td key={column.id} data-color={column.group.color} className={`omission-pick-cell border px-0.5 py-2 ${selectedIds.has(column.id) ? "is-selected" : ""}`}>
                <button
                  type="button"
                  className="omission-number-choice"
                  aria-label={`底部自选${column.group.title} ${column.header}`}
                  aria-pressed={selectedIds.has(column.id)}
                  onClick={() => toggle(column.id)}
                  disabled={!loaded}
                >{column.header}</button>
              </td>
            ))}
          </tr>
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
    </div>
    <section className="omission-selection" aria-label="自主选号汇总">
      <div className="omission-selection-heading">
        <div>
          <strong>我的自选</strong>
          <span role="status">{selected.length ? `已选 ${selected.length} 项` : "尚未选择号码"}</span>
        </div>
        <div>
          <button type="button" className="btn btn-small" disabled={!selected.length} onClick={() => {
            setSelected([]);
            setCopyMessage("");
          }}>清空自选</button>
          <button type="button" className="btn btn-small btn-primary" disabled={!selected.length} onClick={() => void copySelection()}>复制自选</button>
        </div>
      </div>
      {chosenGroups.length ? (
        <div className="omission-chosen-groups">
          {chosenGroups.map(group => (
            <div key={group.id}>
              <span>{group.title}</span>
              <div>
                {group.chosen.map(header => (
                  <button
                    type="button"
                    key={header}
                    data-color={group.color}
                    className="omission-chosen-number"
                    aria-label={`取消自选${group.title} ${header}`}
                    onClick={() => toggle(`${group.id}:${header}`)}
                  >{header}<small aria-hidden="true">×</small></button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : <p>参考上方走势与统计，点击号码开始自选。</p>}
      <p className="omission-selection-note">自选按彩种、走势类型及位置保存于当前浏览器，刷新后保留。</p>
      <span className="omission-copy-message" role="status">{copyMessage}</span>
    </section>
    </>
  );
}

function StickyHead({
  column,
  rowSpan,
  children,
}: {
  column: 0 | 1 | 2;
  rowSpan: number;
  children: string;
}) {
  return (
    <th
      rowSpan={rowSpan}
      data-lead={column}
      className="omission-heading omission-leading-heading border px-2 py-1 font-medium"
    >
      {children}
    </th>
  );
}

function StickyCell({
  column,
  zebra,
  children,
}: {
  column: 0 | 1 | 2;
  zebra: boolean;
  children: ReactNode;
}) {
  return (
    <td
      data-lead={column}
      className={`omission-leading-cell sticky z-[4] border border-line px-2 py-1 ${zebra ? "bg-background" : "bg-card"}`}
    >
      {children}
    </td>
  );
}
