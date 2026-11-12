import fs from 'node:fs/promises';
import path from 'node:path';
import { buildInventory, compareInventories } from './lib/frontendBudgets.mjs';
import { fingerprintDirectory } from './lib/frontendContent.mjs';

const [build, graph, output, baseline] = process.argv.slice(2);
if (!build || !graph || !output)
  throw new Error('Usage: frontend-inventory <build> <stats.json> <output.json> [baseline.json]');
const stats = JSON.parse(await fs.readFile(graph, 'utf8'));
const compilation = stats.children?.[0] || stats;
const html = Object.fromEntries(
  await Promise.all(
    Object.keys(compilation.entrypoints).map(async (name) => [
      name,
      await fs.readFile(path.join(build, `${name}.html`), 'utf8'),
    ]),
  ),
);
const result = await buildInventory(stats, (file) => fs.readFile(path.join(build, file)), html);
result.buildHash = (await fingerprintDirectory(build)).sha256;
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, JSON.stringify(result, null, 2));
if (baseline) {
  const comparison = compareInventories(JSON.parse(await fs.readFile(baseline, 'utf8')), result);
  await fs.writeFile(`${output}.comparison.json`, JSON.stringify(comparison, null, 2));
  if (!comparison.pass) {
    console.error(JSON.stringify(comparison));
    process.exitCode = 1;
  }
}
console.log(JSON.stringify(result, null, 2));
