function numericCalendarDay(value: string): string | undefined {
  const match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!match) return undefined;
  const [, year, month, day] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export function formatDate(value: string): string {
  return numericCalendarDay(value)?.replaceAll('-', '.') ?? value;
}

export function photoCaptureDay(value: string): string {
  const date = value.trim();
  const numeric = numericCalendarDay(date);
  if (numeric) return numeric;
  // Parse the written day of older textual dates without shifting it through a time zone.
  const [writtenDay] = date.split(/\s+(?=\d{1,2}:\d{2})/, 1);
  const timestamp = Date.parse(`${writtenDay} UTC`);
  return Number.isNaN(timestamp) ? date : new Date(timestamp).toISOString().slice(0, 10);
}
