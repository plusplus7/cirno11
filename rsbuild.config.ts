import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Compiler, Stats } from '@rspack/core';

export default defineConfig({
  plugins: [pluginReact()],
  tools: {
    rspack(config) {
      // Both owner photography and radio validation consume this pure module.
      // Keep it asynchronous and reuse one copy rather than duplicating bytes.
      const splitting = config.optimization?.splitChunks;
      if (splitting && typeof splitting === 'object') {
        splitting.cacheGroups ??= {};
        splitting.cacheGroups.azurePhotoValidation = {
          test: /[\\/]src[\\/]shared[\\/]azurePhoto\.ts$/,
          chunks: 'async',
          minChunks: 2,
          enforce: true,
          name: false,
          priority: 30,
          reuseExistingChunk: true,
        };
      }
      const report = process.env.FRONTEND_BUILD_STATS;
      if (!report) return;
      config.plugins ??= [];
      config.plugins.push({
        apply(compiler: Compiler) {
          compiler.hooks.done.tapPromise('FrontendBudgetGraph', async (stats: Stats) => {
            await fs.mkdir(path.dirname(report), { recursive: true });
            const graph = stats.toJson({
              all: false,
              ids: true,
              entrypoints: true,
              chunks: true,
              chunkRelations: true,
              chunkModules: true,
              nestedModules: true,
              dependentModules: true,
              cachedModules: true,
            });
            await fs.writeFile(report, JSON.stringify(graph));
          });
        },
      });
    },
  },
  source: {
    entry: {
      index: './src/client/main.tsx',
    },
  },
  html: {
    title: '+7 | 加七',
  },
  output: {
    distPath: {
      root: 'dist',
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api/guestbook': { target: 'http://127.0.0.1:4001', changeOrigin: true },
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/media': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
