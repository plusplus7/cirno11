import type { StorybookConfig } from 'storybook-react-rsbuild';

const config: StorybookConfig = {
  framework: {
    name: 'storybook-react-rsbuild',
    options: { builder: { rsbuildConfigPath: 'rsbuild.config.ts' } },
  },
  stories: ['../storybook/*.stories.tsx'],
  addons: ['@storybook/addon-a11y'],
  staticDirs: [],
  typescript: { reactDocgen: false },
  core: { disableTelemetry: true },
};

export default config;
