import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Middleware de desarrollo local que monta /api/parse-workout-image en Node
// leyendo GEMINI_API_KEY desde .env.local en servidor (NUNCA expuesta al cliente ni a define)
function localApiMiddlewarePlugin(serverEnv) {
  return {
    name: 'hift-local-api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (pathname !== '/api/parse-workout-image') {
          return next();
        }
        try {
          if (!process.env.GEMINI_API_KEY && serverEnv.GEMINI_API_KEY) {
            process.env.GEMINI_API_KEY = serverEnv.GEMINI_API_KEY;
          }
          if (!process.env.GEMINI_MODEL && serverEnv.GEMINI_MODEL) {
            process.env.GEMINI_MODEL = serverEnv.GEMINI_MODEL;
          }
          if (!process.env.VITE_SUPABASE_URL && serverEnv.VITE_SUPABASE_URL) {
            process.env.VITE_SUPABASE_URL = serverEnv.VITE_SUPABASE_URL;
          }
          if (!process.env.VITE_SUPABASE_ANON_KEY && serverEnv.VITE_SUPABASE_ANON_KEY) {
            process.env.VITE_SUPABASE_ANON_KEY = serverEnv.VITE_SUPABASE_ANON_KEY;
          }
          const mod = await import('./api/parse-workout-image.js');
          await mod.default(req, res);
        } catch {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Error ejecutando endpoint local de visión IA.' }));
        }
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const serverEnv = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), localApiMiddlewarePlugin(serverEnv)],
    server: {
      open: true
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('pdfjs-dist')) {
              return 'pdf-engine';
            }
            if (id.includes('mammoth')) {
              return 'docx-engine';
            }
            if (id.includes('lucide-react')) {
              return 'icons';
            }
          }
        }
      }
    }
  };
})
