import { Router, Request, Response } from 'express';
import {
  getAllServers,
  getServerById,
  getServerByUrl,
  insertServer,
  updateServer,
  deleteServer,
  getHealthChecks,
  getHealthChecksSince,
  getReports,
  getLatestReport,
  getUptimeStats,
  getLatestHealthCheck,
  ServerRow,
  HealthCheckRow,
  ReportRow,
} from './database';
import { checkAllServers } from './healthChecker';
import { broadcastServerChange } from './wsHandler';

const router = Router();

// ---- Servers ----

// GET /api/servers — list all active servers with latest status
router.get('/servers', (_req: Request, res: Response) => {
  const servers = getAllServers.all() as ServerRow[];
  const result = servers.map((server) => {
    const latest = getLatestHealthCheck.get(server.id) as HealthCheckRow | undefined;
    const last24h = getUptimeStats.get(server.id, new Date(Date.now() - 86400000).toISOString()) as any;
    return {
      ...server,
      latest_status: latest?.status || 'unknown',
      latest_response_time_ms: latest?.response_time_ms || null,
      latest_checked_at: latest?.checked_at || null,
      uptime_24h: last24h?.total > 0 ? Math.round((last24h.up_count / last24h.total) * 10000) / 100 : null,
      avg_response_time_24h: last24h?.avg_response_time ? Math.round(last24h.avg_response_time) : null,
    };
  });
  res.json(result);
});

// GET /api/servers/:id — single server details
router.get('/servers/:id', (req: Request, res: Response) => {
  const server = getServerById.get(req.params.id) as ServerRow | undefined;
  if (!server) return res.status(404).json({ error: 'Server not found' });

  const latest = getLatestHealthCheck.get(server.id) as HealthCheckRow | undefined;
  const last24h = getUptimeStats.get(server.id, new Date(Date.now() - 86400000).toISOString()) as any;
  const last7d = getUptimeStats.get(server.id, new Date(Date.now() - 7 * 86400000).toISOString()) as any;
  const last30d = getUptimeStats.get(server.id, new Date(Date.now() - 30 * 86400000).toISOString()) as any;

  res.json({
    ...server,
    latest_status: latest?.status || 'unknown',
    latest_response_time_ms: latest?.response_time_ms || null,
    latest_checked_at: latest?.checked_at || null,
    uptime_24h: last24h?.total > 0 ? Math.round((last24h.up_count / last24h.total) * 10000) / 100 : null,
    uptime_7d: last7d?.total > 0 ? Math.round((last7d.up_count / last7d.total) * 10000) / 100 : null,
    uptime_30d: last30d?.total > 0 ? Math.round((last30d.up_count / last30d.total) * 10000) / 100 : null,
    avg_response_time_24h: last24h?.avg_response_time ? Math.round(last24h.avg_response_time) : null,
  });
});

// POST /api/servers — add a new server
router.post('/servers', (req: Request, res: Response) => {
  const { name, url, use_case, use_case_id, description } = req.body;
  if (!name || !url) return res.status(400).json({ error: 'name and url are required' });

  try {
    const result = insertServer.run({
      name: name.trim(),
      url: url.trim().replace(/\/$/, ''),
      use_case: use_case || '',
      use_case_id: use_case_id || '',
      description: description || '',
    });
    const server = getServerById.get(result.lastInsertRowid) as ServerRow;
    broadcastServerChange('added', server.id);
    res.status(201).json(server);
  } catch (err: any) {
    if (err.message?.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Server with this URL already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/servers/:id — update a server
router.put('/servers/:id', (req: Request, res: Response) => {
  const server = getServerById.get(req.params.id) as ServerRow | undefined;
  if (!server) return res.status(404).json({ error: 'Server not found' });

  const { name, url, use_case, use_case_id, description } = req.body;
  updateServer.run({
    id: server.id,
    name: (name || server.name).trim(),
    url: (url || server.url).trim().replace(/\/$/, ''),
    use_case: use_case ?? server.use_case,
    use_case_id: use_case_id ?? server.use_case_id,
    description: description ?? server.description,
  });

  const updated = getServerById.get(server.id) as ServerRow;
  broadcastServerChange('updated', server.id);
  res.json(updated);
});

// DELETE /api/servers/:id — soft delete a server
router.delete('/servers/:id', (req: Request, res: Response) => {
  const server = getServerById.get(req.params.id) as ServerRow | undefined;
  if (!server) return res.status(404).json({ error: 'Server not found' });

  deleteServer.run(server.id);
  broadcastServerChange('removed', server.id);
  res.json({ message: 'Server removed' });
});

// ---- Registration endpoint (called by installers) ----

// POST /api/register — auto-register from install script
router.post('/register', (req: Request, res: Response) => {
  const { name, url, use_case, use_case_id, description } = req.body;
  if (!url) return res.status(400).json({ error: 'url is required' });

  const serverUrl = url.trim().replace(/\/$/, '');
  const existing = getServerByUrl.get(serverUrl) as ServerRow | undefined;

  if (existing) {
    // Update existing
    updateServer.run({
      id: existing.id,
      name: (name || existing.name).trim(),
      url: serverUrl,
      use_case: use_case ?? existing.use_case,
      use_case_id: use_case_id ?? existing.use_case_id,
      description: description ?? existing.description,
    });
    const updated = getServerById.get(existing.id) as ServerRow;
    broadcastServerChange('updated', existing.id);
    return res.json({ message: 'Server updated', server: updated });
  }

  try {
    const result = insertServer.run({
      name: (name || `OpenClaw @ ${serverUrl}`).trim(),
      url: serverUrl,
      use_case: use_case || '',
      use_case_id: use_case_id || '',
      description: description || '',
    });
    const server = getServerById.get(result.lastInsertRowid) as ServerRow;
    broadcastServerChange('added', server.id);
    res.status(201).json({ message: 'Server registered', server });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ---- Health Check History ----

// GET /api/servers/:id/health?limit=100
router.get('/servers/:id/health', (req: Request, res: Response) => {
  const server = getServerById.get(req.params.id) as ServerRow | undefined;
  if (!server) return res.status(404).json({ error: 'Server not found' });

  const limit = Math.min(parseInt(req.query.limit as string) || 100, 1000);
  const checks = getHealthChecks.all(server.id, limit) as HealthCheckRow[];
  res.json(checks);
});

// GET /api/servers/:id/health/since?date=2024-01-01
router.get('/servers/:id/health/since', (req: Request, res: Response) => {
  const server = getServerById.get(req.params.id) as ServerRow | undefined;
  if (!server) return res.status(404).json({ error: 'Server not found' });

  const since = req.query.date as string;
  if (!since) return res.status(400).json({ error: 'date query param required' });

  const checks = getHealthChecksSince.all(server.id, since) as HealthCheckRow[];
  res.json(checks);
});

// ---- Reports ----

// GET /api/servers/:id/reports?period=daily&limit=30
router.get('/servers/:id/reports', (req: Request, res: Response) => {
  const server = getServerById.get(req.params.id) as ServerRow | undefined;
  if (!server) return res.status(404).json({ error: 'Server not found' });

  const period = (req.query.period as string) || 'daily';
  if (!['hourly', 'daily', 'weekly', 'monthly'].includes(period)) {
    return res.status(400).json({ error: 'period must be hourly, daily, weekly, or monthly' });
  }

  const limit = Math.min(parseInt(req.query.limit as string) || 30, 365);
  const reports = getReports.all(server.id, period, limit) as ReportRow[];
  res.json(reports);
});

// ---- Trigger manual check ----

// POST /api/check — run health check for all servers now
router.post('/check', async (_req: Request, res: Response) => {
  const results = await checkAllServers();
  res.json({ checked: results.length, results });
});

// ---- Dashboard summary ----

// GET /api/dashboard — overview stats
router.get('/dashboard', (_req: Request, res: Response) => {
  const servers = getAllServers.all() as ServerRow[];
  let totalUp = 0;
  let totalDown = 0;
  let totalUnknown = 0;

  const serverStatuses = servers.map((server) => {
    const latest = getLatestHealthCheck.get(server.id) as HealthCheckRow | undefined;
    const status = latest?.status || 'unknown';
    if (status === 'up') totalUp++;
    else if (status === 'unknown') totalUnknown++;
    else totalDown++;

    return {
      id: server.id,
      name: server.name,
      use_case: server.use_case,
      use_case_id: server.use_case_id,
      status,
      response_time_ms: latest?.response_time_ms || null,
      checked_at: latest?.checked_at || null,
    };
  });

  res.json({
    total_servers: servers.length,
    up: totalUp,
    down: totalDown,
    unknown: totalUnknown,
    servers: serverStatuses,
  });
});

export default router;
