import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { caseTitle, stories, widths } from './matrix.mjs';

export default class CoverageReporter {
  constructor({ artifacts }) {
    this.artifacts = artifacts;
    this.results = new Map();
  }

  onTestEnd(test, result) {
    this.results.set(test.title, this.readResult(result));
  }

  async readResult(result) {
    const evidence = await Promise.all(
      result.attachments
        .filter(({ name }) => name === 'coverage' || name.startsWith('axe-'))
        .map(async (attachment) => ({
          ...JSON.parse(attachment.body ?? (await readFile(attachment.path))),
        })),
    );
    return {
      status: result.status,
      assertionErrors: result.errors.map(({ message }) => message),
      ...evidence.find(({ story }) => story),
      scans: evidence.filter(({ state }) => state),
    };
  }

  async onEnd(result) {
    const required = await Promise.all(
      stories.flatMap((story) =>
        widths.map(async (width) => {
          const title = caseTitle(story, width);
          const check = await this.results.get(title);
          const missingStates = story.states.filter(
            (state) => !check?.scans.some((scan) => scan.state === state),
          );
          return {
            title,
            story: story.id,
            scope: story.scope,
            width,
            status: 'missing',
            ...check,
            missingStates,
          };
        }),
      ),
    );
    const passed = required.filter(
      ({ status, missingStates }) => status === 'passed' && missingStates.length === 0,
    ).length;
    const status = passed === required.length ? result.status : 'failed';
    await mkdir(this.artifacts, { recursive: true });
    await writeFile(
      resolve(this.artifacts, 'coverage.json'),
      JSON.stringify(
        {
          status,
          node: process.version,
          platform: process.platform,
          required: required.length,
          passed,
          checks: required,
        },
        null,
        2,
      ),
    );
    if (status === 'failed') return { status };
  }
}
