import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    // Threads, not forks: the agent sandbox does not allow killing child processes.
    pool: 'threads',
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});
