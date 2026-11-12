import { readFileSync } from 'node:fs';
import path from 'node:path';

// Inline the real import graph for setContent's about:blank document.
export function readStyles(filename: string, stack: string[] = []): string {
  const resolved = path.resolve(filename);
  if (stack.includes(resolved)) throw new Error(`Circular stylesheet: ${resolved}`);
  return readFileSync(resolved, 'utf8').replace(
    /@import\s+['"]([^'"]+)['"];?/g,
    (_match, relative: string) =>
      readStyles(path.resolve(path.dirname(resolved), relative), [...stack, resolved]),
  );
}
