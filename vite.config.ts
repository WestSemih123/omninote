import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'OmniNote — Ultimate Local-First Notebook',
        short_name: 'OmniNote',
        description: 'Hybrid local-first notebook with Markdown, blocks, canvas, office docs & encrypted sync',
        theme_color: '#6366f1',
        background_color: '#0f1117',
        display: 'standalone',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mjs}'],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          pdf: ['pdfjs-dist', 'pdf-lib'],
          office: ['xlsx', 'mammoth', 'docx', 'pptxgenjs', 'jszip'],
          editor: ['@tiptap/react', '@tiptap/starter-kit', 'lowlight', 'katex'],
          mermaid: ['mermaid'],
        },
      },
    },
  },
});
