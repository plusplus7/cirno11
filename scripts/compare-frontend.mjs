import fs from 'node:fs/promises';
import path from 'node:path';
import {
  compareInventories,
  compareSamples,
  frontendScenarioNames,
} from './lib/frontendBudgets.mjs';

const args = process.argv.slice(2);
const current = args[0] === '--current-budget';
if (current) args.shift();
const [baselineInventory, candidateInventory, baselineDir, candidateDir, output, ...repeatDirs] =
  args;
if (!output || repeatDirs.length % 2)
  throw new Error(
    'Usage: compare-frontend [--current-budget] <baseline-inventory> <candidate-inventory> <baseline-run> <candidate-run> <report> [<baseline-repeat> <candidate-repeat> ...]',
  );
const read = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));
const baselineRuns = [baselineDir, ...repeatDirs.filter((_, i) => i % 2 === 0)],
  candidateRuns = [candidateDir, ...repeatDirs.filter((_, i) => i % 2 === 1)];
const before = await read(path.join(baselineDir, 'environment.json')),
  after = await read(path.join(candidateDir, 'environment.json'));
const scenarios = frontendScenarioNames.flatMap((name) =>
  ['desktop', 'mobile'].flatMap((profile) =>
    ['cold', 'warm'].map((cache) => `${name}/${profile}/${cache}`),
  ),
);
const environments = await Promise.all(
  [...baselineRuns, ...candidateRuns].map((dir) => read(path.join(dir, 'environment.json'))),
);
const stable = (env) =>
  JSON.stringify({
    node: env.node,
    chrome: env.chrome,
    profiles: env.profiles,
    network: env.network,
    scenarios: env.scenarios,
    scriptHash: env.scriptHash,
    contentHash: env.contentHash,
    collectionScope: env.collectionScope,
    fixtureHash: env.fixtureHash,
  });
const environmentPass =
  environments.every(
    (env) =>
      env.mode === 'controlled' &&
      env.collectionScope === 'frontend-loading-v1' &&
      env.frozenVerified === true &&
      env.paired === true &&
      stable(env) === stable(before),
  ) &&
  baselineRuns.every(
    (_, i) => environments[i].pairId === environments[baselineRuns.length + i].pairId,
  );
const samples = async (dirs) =>
  (await Promise.all(dirs.map((dir) => read(path.join(dir, 'samples.json'))))).flat();
const baseline = await samples(baselineRuns),
  candidate = await samples(candidateRuns);
const inventories = await Promise.all([baselineInventory, candidateInventory].map(read));
const buildPass = environments.every((env, i) => {
  const index = i < baselineRuns.length ? 0 : 1;
  return (
    env.variant === (index ? 'candidate' : 'baseline') &&
    typeof env.buildHash === 'string' &&
    env.buildHash === inventories[index].buildHash
  );
});
const result = {
  budget: current ? 'current-version' : 'historical-strict',
  environmentPass,
  buildPass,
  size: compareInventories(...inventories, { current }),
  loading: compareSamples(baseline, candidate, scenarios, { current }),
};
result.pass = result.environmentPass && result.buildPass && result.size.pass && result.loading.pass;
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;
