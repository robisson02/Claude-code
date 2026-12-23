import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const ici = (chemin: string) => fileURLToPath(new URL(chemin, import.meta.url));

// Le jeu est construit en un seul script classique (pas de modules séparés) : il s'ouvre pareil dans une page
// hébergée, dans un fichier local et dans l'application Android, sans aucune ressource externe.
export default defineConfig({
  base: './',
  resolve: { alias: { '@': ici('./src'), '@donnees': ici('./donnees') } },
  publicDir: 'public',
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    // les polices sont incluses dans la feuille de style : la page publiée n'accepte pas de fichier de police
    assetsInlineLimit: chemin => chemin.endsWith('.woff2'),
    sourcemap: false,
    chunkSizeWarningLimit: 6000,
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
        entryFileNames: 'assets/orvane.js',
        assetFileNames: 'assets/[name][extname]',
        inlineDynamicImports: true
      }
    }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60000
  }
});
