import Link from "next/link";
import { TREND_WINDOWS, type TrendWindow } from "@/lib/trend-views";

function filterHref(
  route: string,
  view: string,
  windowSize: TrendWindow,
  line: boolean,
): string {
  const params = new URLSearchParams({
    view,
    window: String(windowSize),
    line: line ? "1" : "0",
  });
  return `${route}?${params.toString()}`;
}

export function TrendFilters({
  route,
  views,
  view,
  windowSize,
  line,
}: {
  route: string;
  views: Array<{ id: string; name: string }>;
  view: string;
  windowSize: TrendWindow;
  line: boolean;
}) {
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-card">
      <div className="flex gap-1 overflow-x-auto px-3 pt-3">
        {views.map((item) => {
          const active = item.id === view;
          return (
            <Link
              key={item.id}
              href={filterHref(route, item.id, windowSize, line)}
              scroll={false}
              className={`shrink-0 border-b-2 px-3 py-2 text-sm ${
                active
                  ? "border-seal font-semibold text-ink"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {item.name}
            </Link>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-3">
        <div className="flex flex-wrap gap-2">
          {TREND_WINDOWS.map((size) => {
            const active = size === windowSize;
            return (
              <Link
                key={size}
                href={filterHref(route, view, size, line)}
                scroll={false}
                className={`rounded-full px-3 py-1 text-sm ${
                  active ? "bg-ink text-card" : "bg-background text-muted hover:text-ink"
                }`}
              >
                {size}期
              </Link>
            );
          })}
        </div>
        <Link
          href={filterHref(route, view, windowSize, !line)}
          scroll={false}
          className={`rounded-full px-3 py-1 text-sm ${
            line ? "bg-seal text-card" : "bg-background text-muted"
          }`}
        >
          {line ? "画线开" : "画线关"}
        </Link>
      </div>
    </div>
  );
}
