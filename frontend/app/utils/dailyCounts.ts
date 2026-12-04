// counts of successful and failed pdfs per day, for the overview chart

export interface DayCount {
  // midnight of the day in the visitor's time zone, as a timestamp
  start: number;
  success: number;
  failed: number;
}

// one entry per day, oldest first, ending today
export function countPerDay(logs: { created_at: string; status: string }[], days: number, now: Date): DayCount[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const result: DayCount[] = [];
  for (let i = days - 1; i >= 0; i--) {
    // setDate keeps midnight correct across daylight saving changes
    const day = new Date(today);
    day.setDate(today.getDate() - i);
    result.push({ start: day.getTime(), success: 0, failed: 0 });
  }

  for (const log of logs) {
    const time = new Date(log.created_at);
    const start = new Date(time.getFullYear(), time.getMonth(), time.getDate()).getTime();
    const entry = result.find((r) => r.start === start);
    if (!entry) continue;
    if (log.status === "failed") entry.failed++;
    else entry.success++;
  }
  return result;
}

// a round top for the y axis, so the ticks at 0, half and top are whole numbers
export function niceTop(max: number): number {
  if (max <= 4) return 4;
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 3, 5, 10].map((m) => m * power).find((s) => s >= rough) || rough;
  return step * 4;
}
