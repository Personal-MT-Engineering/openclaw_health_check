import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, 'healthcheck.db'));

// Enable WAL mode for better concurrent performance
db.pragma('journal_mode = WAL');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS servers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    use_case TEXT DEFAULT '',
    use_case_id TEXT DEFAULT '',
    description TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    is_active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS health_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('up', 'down', 'timeout', 'error')),
    response_time_ms INTEGER DEFAULT NULL,
    status_code INTEGER DEFAULT NULL,
    error_message TEXT DEFAULT NULL,
    checked_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id INTEGER NOT NULL,
    period TEXT NOT NULL CHECK(period IN ('hourly', 'daily', 'weekly', 'monthly')),
    uptime_percent REAL DEFAULT 0,
    avg_response_time_ms REAL DEFAULT 0,
    total_checks INTEGER DEFAULT 0,
    successful_checks INTEGER DEFAULT 0,
    failed_checks INTEGER DEFAULT 0,
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_health_checks_server_id ON health_checks(server_id);
  CREATE INDEX IF NOT EXISTS idx_health_checks_checked_at ON health_checks(checked_at);
  CREATE INDEX IF NOT EXISTS idx_reports_server_id ON reports(server_id);
  CREATE INDEX IF NOT EXISTS idx_reports_period ON reports(period);
`);

export default db;

// ---- Server CRUD ----

export interface ServerRow {
  id: number;
  name: string;
  url: string;
  use_case: string;
  use_case_id: string;
  description: string;
  created_at: string;
  updated_at: string;
  is_active: number;
}

export interface HealthCheckRow {
  id: number;
  server_id: number;
  status: string;
  response_time_ms: number | null;
  status_code: number | null;
  error_message: string | null;
  checked_at: string;
}

export interface ReportRow {
  id: number;
  server_id: number;
  period: string;
  uptime_percent: number;
  avg_response_time_ms: number;
  total_checks: number;
  successful_checks: number;
  failed_checks: number;
  period_start: string;
  period_end: string;
  created_at: string;
}

// Servers
export const getAllServers = db.prepare('SELECT * FROM servers WHERE is_active = 1 ORDER BY use_case_id, name');
export const getServerById = db.prepare('SELECT * FROM servers WHERE id = ?');
export const getServerByUrl = db.prepare('SELECT * FROM servers WHERE url = ?');

export const insertServer = db.prepare(`
  INSERT INTO servers (name, url, use_case, use_case_id, description)
  VALUES (@name, @url, @use_case, @use_case_id, @description)
`);

export const updateServer = db.prepare(`
  UPDATE servers SET name = @name, url = @url, use_case = @use_case,
    use_case_id = @use_case_id, description = @description, updated_at = datetime('now')
  WHERE id = @id
`);

export const deleteServer = db.prepare('UPDATE servers SET is_active = 0, updated_at = datetime(\'now\') WHERE id = ?');
export const hardDeleteServer = db.prepare('DELETE FROM servers WHERE id = ?');

// Health Checks
export const insertHealthCheck = db.prepare(`
  INSERT INTO health_checks (server_id, status, response_time_ms, status_code, error_message)
  VALUES (@server_id, @status, @response_time_ms, @status_code, @error_message)
`);

export const getHealthChecks = db.prepare(`
  SELECT * FROM health_checks WHERE server_id = ? ORDER BY checked_at DESC LIMIT ?
`);

export const getHealthChecksSince = db.prepare(`
  SELECT * FROM health_checks WHERE server_id = ? AND checked_at >= ? ORDER BY checked_at ASC
`);

// Reports
export const insertReport = db.prepare(`
  INSERT INTO reports (server_id, period, uptime_percent, avg_response_time_ms,
    total_checks, successful_checks, failed_checks, period_start, period_end)
  VALUES (@server_id, @period, @uptime_percent, @avg_response_time_ms,
    @total_checks, @successful_checks, @failed_checks, @period_start, @period_end)
`);

export const getReports = db.prepare(`
  SELECT * FROM reports WHERE server_id = ? AND period = ? ORDER BY period_start DESC LIMIT ?
`);

export const getLatestReport = db.prepare(`
  SELECT * FROM reports WHERE server_id = ? AND period = ? ORDER BY period_end DESC LIMIT 1
`);

// Aggregations
export const getLatestHealthCheck = db.prepare(`
  SELECT * FROM health_checks WHERE server_id = ? ORDER BY checked_at DESC LIMIT 1
`);

export const getUptimeStats = db.prepare(`
  SELECT
    COUNT(*) as total,
    SUM(CASE WHEN status = 'up' THEN 1 ELSE 0 END) as up_count,
    AVG(CASE WHEN response_time_ms IS NOT NULL THEN response_time_ms END) as avg_response_time
  FROM health_checks
  WHERE server_id = ? AND checked_at >= ?
`);

// Cleanup old health checks (keep last 30 days)
export const cleanupOldChecks = db.prepare(`
  DELETE FROM health_checks WHERE checked_at < datetime('now', '-30 days')
`);
