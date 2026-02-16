export interface Server {
  id: number;
  name: string;
  url: string;
  use_case: string;
  use_case_id: string;
  description: string;
  created_at: string;
  updated_at: string;
  is_active: number;
  latest_status: 'up' | 'down' | 'timeout' | 'error' | 'unknown';
  latest_response_time_ms: number | null;
  latest_checked_at: string | null;
  uptime_24h: number | null;
  avg_response_time_24h: number | null;
}

export interface ServerDetail extends Server {
  uptime_7d: number | null;
  uptime_30d: number | null;
}

export interface HealthCheck {
  id: number;
  server_id: number;
  status: 'up' | 'down' | 'timeout' | 'error';
  response_time_ms: number | null;
  status_code: number | null;
  error_message: string | null;
  checked_at: string;
}

export interface Report {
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

export interface DashboardData {
  total_servers: number;
  up: number;
  down: number;
  unknown: number;
  servers: Array<{
    id: number;
    name: string;
    use_case: string;
    use_case_id: string;
    status: string;
    response_time_ms: number | null;
    checked_at: string | null;
  }>;
}

export interface WsMessage {
  type: 'connected' | 'health_update' | 'server_change';
  timestamp?: string;
  results?: Array<{
    serverId: number;
    status: string;
    responseTimeMs: number | null;
    statusCode: number | null;
    errorMessage: string | null;
  }>;
  action?: 'added' | 'updated' | 'removed';
  serverId?: number;
  message?: string;
}
