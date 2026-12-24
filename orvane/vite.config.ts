import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ici = (chemin: string) => fileURLToPath(new URL(chemin, import.meta.url));

// Le jeu est construit en un seul script classique (pas de modules séparés) : il s'ouvre pareil dans une page
// hébergée, dans un fichier local et dans l'application Android, sans aucune ressource externe.
export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(readFileSync(ici('./VERSION'), 'utf8').trim()) },
  plugins: [{
    name: 'script-classique',
    enforce: 'post',
    // Un script ordinaire, pas un module : il se charge aussi depuis un fichier local et dans l'application Android
    transformIndexHtml: { order: 'post', handler: (html: string) => html.replace(/<script type="module" crossorigin src="(\.\/assets\/[^"]+)"/, '<script defer src="$1"').replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"') }
  }],
  resolve: { alias: { '@': ici('./src'), '@donnees': ici('./donnees') } },
  publicDir: 'public',
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    // une seule feuille de style, à part : la page est habillée avant que le jeu démarre
    cssCodeSplit: false,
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
        assetFileNames: 'assets/[name][extname]'
      }
    }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60000
  }
});
