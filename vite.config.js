import { defineConfig } from 'vite';

// Relative base so the build works at a github.io/<repo>/ URL and at a custom domain root.
export default defineConfig({
  base: './',
});
