function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function decimal(value: number): string {
  return String(Number(value.toPrecision(6)));
}

export function formatPhotoExif(data: Record<string, unknown> | undefined): string | undefined {
  if (!data) return undefined;
  const fields: string[] = [];
  if (typeof data.Model === 'string' && data.Model.trim())
    fields.push(data.Model.trim().slice(0, 200));
  if (positive(data.FocalLength)) fields.push(`${decimal(data.FocalLength)}mm`);
  if (positive(data.FNumber)) fields.push(`f/${decimal(data.FNumber)}`);
  if (positive(data.ExposureTime)) {
    const seconds = data.ExposureTime;
    const reciprocal = 1 / seconds;
    const denominator = Math.round(reciprocal);
    fields.push(
      seconds < 1 && Math.abs(reciprocal - denominator) < 0.001
        ? `1/${denominator}s`
        : `${decimal(seconds)}s`,
    );
  }
  if (positive(data.ISO)) fields.push(`ISO ${decimal(data.ISO)}`);
  return fields.length ? fields.join(' · ') : undefined;
}
