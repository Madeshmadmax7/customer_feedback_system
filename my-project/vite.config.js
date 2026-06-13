import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Custom plugin to save feedback to CSV and run python pipeline
function saveFeedbackPlugin() {
  return {
    name: 'save-feedback-plugin',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/api/save-feedback' && req.method === 'POST') {
          console.log('[Vite Server API] Received POST /api/save-feedback');
          console.log('[Vite Server API] Headers:', req.headers);
          
          let body = '';
          req.on('data', chunk => {
            console.log('[Vite Server API] Received data chunk of size:', chunk.length);
            body += chunk.toString();
          });
          req.on('end', () => {
            console.log('[Vite Server API] End of request data. Body length:', body.length);
            try {
              if (!body) {
                console.warn('[Vite Server API] Warning: Request body is empty!');
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'body is empty' }));
                return;
              }
              const { feedback_text, rating } = JSON.parse(body);
              console.log('[Vite Server API] Parsed request body:', { feedback_text, rating });
              if (!feedback_text) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'feedback_text is required' }));
                return;
              }

              const rootDir = path.resolve(__dirname, '..');
              const csvPath = path.join(rootDir, 'data', 'raw', 'customer_feedback_raw.csv');
              console.log('[Vite Server API] CSV Path resolved to:', csvPath);

              if (!fs.existsSync(csvPath)) {
                console.error('[Vite Server API] CSV File not found at:', csvPath);
                res.statusCode = 404;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: `Raw CSV file not found at: ${csvPath}` }));
                return;
              }

              // Execute Python pipeline using spawn with --add option
              console.log('[Vite Server API] Triggering python pipeline --add using spawn...');
              const pyProcess = spawn('python', [
                '-u',
                'main.py',
                '--add',
                feedback_text,
                rating !== null && rating !== undefined ? String(rating) : ''
              ], { 
                cwd: rootDir,
                stdio: ['ignore', 'pipe', 'pipe']
              });
              
              let stdoutData = '';
              let stderrData = '';
              
              pyProcess.stdout.on('data', (data) => {
                const chunk = data.toString();
                console.log('[Vite Server API] Python stdout:', chunk.trim());
                stdoutData += chunk;
              });
              
              pyProcess.stderr.on('data', (data) => {
                const chunk = data.toString();
                console.error('[Vite Server API] Python stderr:', chunk.trim());
                stderrData += chunk;
              });
              
              pyProcess.on('error', (err) => {
                console.error('[Vite Server API] Failed to start python process:', err);
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: `Failed to start pipeline: ${err.message}` }));
              });
              
              pyProcess.on('close', (code) => {
                console.log(`[Vite Server API] Python process exited with code ${code}`);
                if (code !== 0) {
                  console.error(`[Vite Server API] Pipeline failed with code ${code}. Stderr:`, stderrData || stdoutData);
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: `Pipeline failed with code ${code}`, details: stderrData || stdoutData }));
                  return;
                }
                console.log('[Vite Server API] Pipeline completed successfully. React dashboard sync complete.');
                
                // Parse generated ID from output if available, or send generic success
                let generatedId = null;
                const match = stdoutData.match(/Successfully added and processed feedback ID (\d+)/);
                if (match) {
                  generatedId = parseInt(match[1], 10);
                }
                
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: true, newId: generatedId }));
              });
            } catch (err) {
              console.error('[Vite Server API] Error parsing save-feedback:', err);
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: err.message }));
            }
          });
        } else {
          next();
        }
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    saveFeedbackPlugin()
  ],
})
