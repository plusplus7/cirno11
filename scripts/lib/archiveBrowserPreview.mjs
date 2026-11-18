import { createRsbuild, loadConfig } from '@rsbuild/core';
import express from 'express';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Compile the normal client with a test entry, keeping fixtures out of the shipping bundle.
export async function startArchivePreview() {
  const build = await fs.mkdtemp(path.join(os.tmpdir(), 'archive-browser-'));
  const { content: config } = await loadConfig();
  config.source.entry = { index: path.resolve('tests/fixtures/archiveBrowserEntry.ts') };
  config.output.distPath = { root: build };
  config.server.publicDir = false;
  let server;
  try {
    const rsbuild = await createRsbuild({ rsbuildConfig: config });
    await rsbuild.build();
    const app = express();
    app.use(express.static(build), express.static('public'));
    app.get('*', (_request, response) => response.sendFile(path.join(build, 'index.html')));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { origin: `http://127.0.0.1:${server.address().port}`, close };
  } catch (error) {
    await close();
    throw error;
  }
  async function close() {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await fs.rm(build, { recursive: true, force: true });
  }
}
