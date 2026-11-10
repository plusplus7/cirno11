import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Deployment validation copies are artifacts, not a second project suite.
    exclude: [...configDefaults.exclude, 'output/**'],
  },
});
