import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import type { Compiler, Stats } from '@rspack/core';

const require = createRequire(import.meta.url);
const report = process.env.STORYBOOK_BUILD_STATS;

export default defineConfig({
  plugins: [pluginReact()],
  tools: {
    rspack(config) {
      if (!report) return;
      config.plugins ??= [];
      config.plugins.push({
        apply(compiler: Compiler) {
          compiler.hooks.done.tapPromise('StorybookPreviewGraph', async (stats: Stats) => {
            await writeFile(
              report,
              JSON.stringify(stats.toJson({ all: false, modules: true, nestedModules: true })),
            );
          });
        },
      });
    },
  },
  resolve: {
    // TypeScript paths supply declarations. The preview renderer uses this install's React.
    aliasStrategy: 'prefer-alias',
    alias: {
      react$: require.resolve('react'),
      'react/jsx-runtime$': require.resolve('react/jsx-runtime'),
      'react/jsx-dev-runtime$': require.resolve('react/jsx-dev-runtime'),
      'react-dom$': require.resolve('react-dom'),
      'react-dom/client$': require.resolve('react-dom/client'),
    },
  },
});
