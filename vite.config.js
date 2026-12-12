import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Base path matches the GitHub Pages repository URL:
// https://ffsfarhan.github.io/di-sprint-farhan/
export default defineConfig({
  base: '/di-sprint-farhan/',
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
