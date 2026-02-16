import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import cron from 'node-cron';
import routes from './routes';
import { setupWebSocket, broadcastHealthResults } from './wsHandler';
import { checkAllServers } from './healthChecker';
import { generateReports } from './reportGenerator';
import { cleanupOldChecks } from './database';

const app = express();
const PORT = parseInt(process.env.PORT || '4400', 10);
const CHECK_INTERVAL = process.env.CHECK_INTERVAL || '*/1 * * * *'; // every 1 minute

// Middleware
app.use(cors());
app.use(express.json());

// API routes
app.use('/api', routes);

// Serve React client in production
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
app.use(express.static(clientDist));
app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

// Create HTTP server
const server = http.createServer(app);

// Setup WebSocket
setupWebSocket(server);

// Start server
server.listen(PORT, () => {
  console.log(`[HealthCheck] Server running on http://localhost:${PORT}`);
  console.log(`[HealthCheck] WebSocket on ws://localhost:${PORT}/ws`);
  console.log(`[HealthCheck] Check interval: ${CHECK_INTERVAL}`);
});

// ---- Scheduled health checks ----
cron.schedule(CHECK_INTERVAL, async () => {
  console.log(`[HealthCheck] Running scheduled check at ${new Date().toISOString()}`);
  try {
    const results = await checkAllServers();
    broadcastHealthResults(results);
    console.log(`[HealthCheck] Checked ${results.length} servers`);
  } catch (err) {
    console.error('[HealthCheck] Check failed:', err);
  }
});

// Generate hourly reports every hour
cron.schedule('0 * * * *', () => {
  console.log('[HealthCheck] Generating hourly reports...');
  generateReports('hourly');
});

// Generate daily reports at midnight
cron.schedule('0 0 * * *', () => {
  console.log('[HealthCheck] Generating daily reports...');
  generateReports('daily');
});

// Generate weekly reports on Sunday at midnight
cron.schedule('0 0 * * 0', () => {
  console.log('[HealthCheck] Generating weekly reports...');
  generateReports('weekly');
});

// Generate monthly reports on 1st of month
cron.schedule('0 0 1 * *', () => {
  console.log('[HealthCheck] Generating monthly reports...');
  generateReports('monthly');
});

// Cleanup old health checks weekly
cron.schedule('0 3 * * 0', () => {
  console.log('[HealthCheck] Cleaning up old health checks...');
  cleanupOldChecks.run();
});

// Run initial check on startup
setTimeout(async () => {
  console.log('[HealthCheck] Running initial health check...');
  try {
    const results = await checkAllServers();
    broadcastHealthResults(results);
    console.log(`[HealthCheck] Initial check: ${results.length} servers`);
  } catch (err) {
    console.error('[HealthCheck] Initial check failed:', err);
  }
}, 3000);
