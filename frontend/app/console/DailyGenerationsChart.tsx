"use client";

import { useState } from "react";
import { useIsBrowser } from "../utils/useIsBrowser";
import { countPerDay, niceTop } from "../utils/dailyCounts";

interface DailyGenerationsChartProps {
  logs: { created_at: string; status: string }[];
  days?: number;
}

const DAY_LABEL: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };

// a short colored stroke that names a series, used in the legend and the tooltip
function SeriesKey({ color }: { color: string }) {
  return <span className="w-2.5 h-[3px] rounded-full shrink-0" style={{ background: color }} />;
}

// pdfs per day as stacked columns: successful at the bottom, failed on top.
// hover, tap or tab onto a day to see its numbers.
export default function DailyGenerationsChart({ logs, days = 30 }: DailyGenerationsChartProps) {
  // days depend on the visitor's clock and time zone, so the chart is drawn in the browser only
  const inBrowser = useIsBrowser();
  // the hovered day. the tooltip keeps its last day while fading out, so it glides between days
  // instead of jumping, and never flashes back to the start
  const [hover, setHover] = useState({ index: 0, visible: false });

  const counts = inBrowser ? countPerDay(logs, days, new Date()) : [];
  const total = counts.reduce((sum, d) => sum + d.success + d.failed, 0);
  const top = niceTop(Math.max(0, ...counts.map((d) => d.success + d.failed)));
  const ticks = [0, top / 2, top];
  const label = (start: number) => new Date(start).toLocaleDateString(undefined, DAY_LABEL);
  const show = (index: number) => {
    if (total > 0) setHover({ index, visible: true });
  };
  const hide = () => setHover((h) => ({ ...h, visible: false }));
  const active = counts[hover.index];

  return (
    <section className="border border-theme bg-surface rounded-lg">
      <div className="px-4 pt-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold text-primary">PDFs per day</h2>
          <p className="text-[11px] text-muted">
            Last {days} days{inBrowser ? ` · ${total.toLocaleString("en-US")} total` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted">
          <span className="flex items-center gap-1.5">
            <SeriesKey color="var(--chart-success)" />
            Success
          </span>
          <span className="flex items-center gap-1.5">
            <SeriesKey color="var(--chart-failed)" />
            Failed
          </span>
        </div>
      </div>

      <div className="px-4 pt-4 pb-3">
        <div className="flex">
          {/* y axis numbers */}
          <div className="relative w-8 shrink-0 h-36 text-[10px] text-muted tabular-nums">
            {ticks.map((tick) => (
              <span key={tick} className="absolute right-2 translate-y-1/2" style={{ bottom: `${(tick / top) * 100}%` }}>
                {tick}
              </span>
            ))}
          </div>

          <div className="relative flex-1 h-36" onMouseLeave={hide}>
            {/* hairline grid, the baseline one step darker */}
            {ticks.map((tick) => (
              <span
                key={tick}
                className="absolute left-0 right-0 h-px"
                style={{ bottom: `${(tick / top) * 100}%`, background: tick === 0 ? "var(--border-color)" : "var(--border-subtle)" }}
              />
            ))}

            <div className="absolute inset-0 flex items-end gap-[2px]">
              {counts.map((day, i) => {
                const dayTotal = day.success + day.failed;
                return (
                  // the whole column is the hover target, much bigger than the bar itself
                  <button
                    key={day.start}
                    type="button"
                    onMouseEnter={() => show(i)}
                    onFocus={() => show(i)}
                    onBlur={hide}
                    onClick={() => (hover.visible && hover.index === i ? hide() : show(i))}
                    data-no-press
                    aria-label={`${label(day.start)}: ${day.success} successful, ${day.failed} failed`}
                    className={`relative h-full flex-1 min-w-0 flex flex-col justify-end items-center rounded-sm outline-none cursor-default transition-colors ${
                      hover.visible && hover.index === i ? "bg-surface-subtle" : ""
                    }`}
                  >
                    {dayTotal > 0 && (
                      <span className="w-full max-w-6 flex flex-col gap-[2px]" style={{ height: `${(dayTotal / top) * 100}%` }}>
                        {day.failed > 0 && (
                          <span className="w-full min-h-[2px] rounded-t-[4px] bg-[var(--chart-failed)]" style={{ flexGrow: day.failed }} />
                        )}
                        {day.success > 0 && (
                          <span
                            className={`w-full min-h-[2px] bg-[var(--chart-success)] ${day.failed > 0 ? "" : "rounded-t-[4px]"}`}
                            style={{ flexGrow: day.success }}
                          />
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {inBrowser && total === 0 && (
              <p className="absolute inset-0 flex items-center justify-center text-xs text-muted pointer-events-none">
                No PDFs in the last {days} days
              </p>
            )}

            {/* tooltip above the day, kept inside the chart near the edges. it slides from day to day */}
            {active && total > 0 && (
              <div
                aria-hidden="true"
                className="absolute z-10 pointer-events-none min-w-28 px-2.5 py-2 rounded-md border border-theme bg-surface shadow-xl text-[11px]"
                style={{
                  left: `${((hover.index + 0.5) / counts.length) * 100}%`,
                  bottom: `calc(${((active.success + active.failed) / top) * 100}% + 8px)`,
                  transform: `translateX(${hover.index < 4 ? "-15%" : hover.index > counts.length - 5 ? "-85%" : "-50%"})`,
                  opacity: hover.visible ? 1 : 0,
                  transition: "left 160ms cubic-bezier(0.2, 0, 0, 1), bottom 160ms cubic-bezier(0.2, 0, 0, 1), transform 160ms cubic-bezier(0.2, 0, 0, 1), opacity 120ms ease",
                }}
              >
                <div className="text-muted mb-1">{label(active.start)}</div>
                <div className="flex items-center gap-1.5">
                  <SeriesKey color="var(--chart-success)" />
                  <span className="font-semibold text-primary tabular-nums">{active.success}</span>
                  <span className="text-muted">success</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <SeriesKey color="var(--chart-failed)" />
                  <span className="font-semibold text-primary tabular-nums">{active.failed}</span>
                  <span className="text-muted">failed</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* x axis: a date every 7 days, so labels never collide on small screens */}
        <div className="ml-8 mt-1.5 flex text-[10px] text-muted">
          {counts.map((day, i) => (
            <span key={day.start} className="flex-1 min-w-0 text-center whitespace-nowrap overflow-visible">
              {(counts.length - 1 - i) % 7 === 0 ? (i === counts.length - 1 ? "Today" : label(day.start)) : ""}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
