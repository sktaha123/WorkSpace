import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { parts } from './src/website/parts.js'

const version = String(Date.now())

// Writes src/sw.js to /sw.js with the list of built files, so the whole app opens without a connection,
// and /version.json, by which an open app notices a newer one (src/hooks/useAppUpdate.js).
const serviceWorker = () => ({
  name: 'service-worker',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter((name) => /\.(js|css)$|\/(lexend|newsreader)-(?!ext|site)[^/]*\.woff2$/.test(name)).map((name) => `/${name}`).sort()
    const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
      .replace("'__VERSION__'", JSON.stringify(version))
      .replace('__FILES__', JSON.stringify(files))
    this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
  },
})

// There are two pages: the website (index.html, only at "/") and the app (app.html, every other address; vercel.json).
const forApp = (name, transform) => ({ name, transformIndexHtml: { order: 'post', handler: (html, ctx) => (ctx.path === '/app.html' ? transform(html, ctx) : undefined) } })

// The website arrives as one file: its drawn parts, its style and its script are written into the page.
const website = () => {
  const toApp = (server) => server.middlewares.use((req, _, next) => {
    if (req.method === 'GET' && req.headers.accept?.includes('text/html') && !/^\/(\?|$|api|socket|index\.html)|\.\w+(\?|$)/.test(req.url)) req.url = '/app.html'
    next()
  })
  return {
    name: 'website',
    configureServer: toApp,
    configurePreviewServer: toApp,
    transformIndexHtml: {
      order: 'pre',
      handler: (html, { path }) => (path === '/index.html' ? html.replace(/<!-- (\w+) -->/g, (all, name) => parts[name] || all) : undefined),
    },
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html']
      const app = Object.values(bundle).find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith('app.html'))
      if (!page || !app) throw new Error('website: a page is missing')
      const first = Object.values(bundle).find((c) => c.type === 'chunk' && /\/layouts\/AuthLayout\.jsx$/.test(c.facadeModuleId || ''))
      const files = [...new Set([app, first].flatMap((c) => [c.fileName, ...c.imports, ...(c.viteMetadata?.importedCss || [])]))].map((name) => `/${name}`)
      page.source = String(page.source)
        .replace(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/, (all, name) => {
          const css = bundle[name].source
          delete bundle[name]
          return `<style>${css}</style>`
        })
        .replace(/<script type="module"[^>]*src="\/(assets\/[^"]+\.js)"[^>]*><\/script>/, (all, name) => {
          // The only thing it may import is Vite's stand-in for preloading, which this page has no use for.
          if (bundle[name].imports.some((n) => !n.includes('modulepreload-polyfill'))) throw new Error('website: its script has to stand alone')
          const code = bundle[name].code.replace(/^\s*import\s*['"][^'"]+['"];?/, '')
          delete bundle[name]
          return `<script type="module">window.APP_FILES=${JSON.stringify(files)};${code}</script>`
        })
        .replace(/<link rel="modulepreload"[^>]*>/g, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/\n\s+/g, '\n')
    },
  }
}

// Opens the line to our server while the app is still arriving, so its first question does not wait for that.
const earlyConnection = () => forApp('early-connection', (_, { bundle }) => {
  const server = loadEnv('production', process.cwd()).VITE_BACKEND_URL;
  return bundle && server ? [{ tag: 'link', attrs: { rel: 'preconnect', href: new URL(server).origin, crossorigin: 'use-credentials' }, injectTo: 'head-prepend' }] : [];
})

// Fetches the first screen together with the app instead of after it: a line in the page finds the files of its address.
const FIRST = {
  login: 'AuthLayout', register: 'AuthLayout', dashboard: 'Home', tasks: 'Tasks', chat: 'RealtimeChat',
  notifications: 'NotificationsPage', okrs: 'Okrs', projects: 'Projects', calendar: 'CalendarPage', join: 'JoinPage', r: 'ReceiptPage', d: 'DayPage',
}
const firstScreen = () => forApp('first-screen', (_, { bundle, chunk }) => {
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
  const script = `(function(f){try{(f[location.pathname.split('/')[1]]||[]).forEach(function(n){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href='/'+n;document.head.appendChild(l)})}catch(e){}})(${JSON.stringify(files)})`
  return [{ tag: 'script', children: script, injectTo: 'head' }]
})

// https://vite.dev/config/
export default defineConfig({
  define: { 'import.meta.env.BUILD_VERSION': JSON.stringify(version) },
  plugins: [
    react(),
    tailwindcss(),
    earlyConnection(),
    firstScreen(),
    website(),
    serviceWorker()
  ],
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-router-dom', 'lucide-react', 'axios', 'socket.io-client', 'react-hot-toast']
  },
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      input: ['index.html', 'app.html'],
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
