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
        compress: 'compress.html',  // ← NEW: add compress page
        drawSignature: 'draw-signature.html',  // ← NEW: add draw signature page
      },
    },
  },
});