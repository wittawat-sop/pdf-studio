import { defineConfig } from 'vite';

// GitHub Pages: set base to '/pdf-studio/' if hosted under a subpath,
// or keep '/' for a custom domain / user page at root.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        index: 'index.html',
        merge: 'merge.html',
        split: 'split.html',
        convert: 'convert.html',
        batch: 'batch.html',
        editor: 'editor.html',
        sign: 'sign.html',
        compress: 'compress.html',
        drawSignature: 'draw-signature.html',
      },
    },
    // Add i18n module explicitly to ensure it's bundled
    commonjsOptions: { ignoreDynamicImports: false }
  },
});