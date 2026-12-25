import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'

const version = String(Date.now())

// Writes src/sw.js to /sw.js with the list of built files, so the whole app opens without a connection,
// and /version.json, by which an open app notices a newer one (src/hooks/useAppUpdate.js).
const serviceWorker = () => ({
  name: 'service-worker',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter((name) => /\.(js|css)$/.test(name)).map((name) => `/${name}`).sort()
    const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
      .replace("'__VERSION__'", JSON.stringify(version))
      .replace('__FILES__', JSON.stringify(files))
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
  },
})

// https://vite.dev/config/
export default defineConfig({
  define: { 'import.meta.env.BUILD_VERSION': JSON.stringify(version) },
  plugins: [
    react(),
    tailwindcss(),
    serviceWorker()
  ],
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-router-dom', 'lucide-react', 'axios', 'socket.io-client', 'react-hot-toast']
  },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // By the name of the package, so that a screen's own libraries stay with that screen.
        manualChunks(id) {
          const name = id.split('node_modules/').at(-1).split('/')[0];
          if (!id.includes('node_modules')) return undefined;
          if (['react', 'react-dom', 'scheduler', 'react-router', 'react-router-dom', 'react-hot-toast', 'goober'].includes(name)) return 'react-vendor';
          if (name === 'axios') return 'api';
          if (/^(socket|engine)\.io/.test(name)) return 'socket';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      },
      '/socket.io': {
        target: 'http://localhost:5000',
        ws: true,
      }
    }
  }
})
