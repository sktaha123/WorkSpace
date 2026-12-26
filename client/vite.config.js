import { defineConfig, loadEnv } from 'vite'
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
    const files = Object.keys(bundle).filter((name) => /\.(js|css)$|\/(lexend|newsreader)-(?!ext)[^/]*\.woff2$/.test(name)).map((name) => `/${name}`).sort()
    const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
      .replace("'__VERSION__'", JSON.stringify(version))
      .replace('__FILES__', JSON.stringify(files))
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
  },
})

// Opens the line to our server while the app is still arriving, so its first question does not wait for that.
const earlyConnection = () => ({
  name: 'early-connection',
  transformIndexHtml: (_, { bundle }) => {
    const server = loadEnv('production', process.cwd()).VITE_BACKEND_URL;
    return bundle && server ? [{ tag: 'link', attrs: { rel: 'preconnect', href: new URL(server).origin, crossorigin: 'use-credentials' }, injectTo: 'head-prepend' }] : [];
  },
})

// Fetches the first screen together with the app instead of after it: a line in the page finds the files of its address.
const FIRST = {
  '': 'LandingPage', login: 'AuthLayout', register: 'AuthLayout', dashboard: 'Home', tasks: 'Tasks', chat: 'RealtimeChat',
  notifications: 'NotificationsPage', okrs: 'Okrs', projects: 'Projects', calendar: 'CalendarPage', join: 'JoinPage', r: 'ReceiptPage', d: 'DayPage',
}
const firstScreen = () => ({
  name: 'first-screen',
  transformIndexHtml: {
    order: 'post',
    handler(_, { bundle, chunk }) {
      if (!bundle || !chunk) return []
      const filesOf = (file, found = new Set()) => {
        if (found.has(file) || !bundle[file]) return found
        found.add(file)
        bundle[file].imports.forEach((next) => filesOf(next, found))
        return found
      }
      const already = filesOf(chunk.fileName)
      const files = Object.fromEntries(Object.entries(FIRST).map(([address, screen]) => {
        const page = Object.values(bundle).find((c) => c.type === 'chunk' && new RegExp(`/(pages|layouts)/${screen}\\.jsx$`).test(c.facadeModuleId || ''))
        if (!page) throw new Error(`first-screen: ${screen} is not a screen of its own`)
        return [address, [...filesOf(page.fileName)].filter((file) => !already.has(file))]
      }))
      // Someone signed in goes from the website straight to Home.
      const script = `(function(f){try{var a=location.pathname.split('/')[1];if(!a&&Object.keys(localStorage).some(function(k){return /^sb-.+-auth-token$/.test(k)}))a='dashboard';(f[a]||[]).forEach(function(n){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href='/'+n;document.head.appendChild(l)})}catch(e){}})(${JSON.stringify(files)})`
      return [{ tag: 'script', children: script, injectTo: 'head' }]
    },
  },
})

// https://vite.dev/config/
export default defineConfig({
  define: { 'import.meta.env.BUILD_VERSION': JSON.stringify(version) },
  plugins: [
    react(),
    tailwindcss(),
    serviceWorker(),
    earlyConnection(),
    firstScreen()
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
