import {
  getAllServers,
  insertHealthCheck,
  getLatestHealthCheck,
  ServerRow,
  HealthCheckRow,
} from './database';

export interface HealthResult {
  serverId: number;
  status: 'up' | 'down' | 'timeout' | 'error';
  responseTimeMs: number | null;
  statusCode: number | null;
  errorMessage: string | null;
}

async function pingServer(url: string, timeoutMs = 10000): Promise<HealthResult & { url: string }> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const healthUrl = url.replace(/\/$/, '') + '/health';
    const res = await fetch(healthUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: { 'User-Agent': 'OpenClaw-HealthCheck/1.0' },
    });

    clearTimeout(timer);
    const elapsed = Date.now() - start;

    return {
      serverId: 0,
      url,
      status: res.ok ? 'up' : 'down',
      responseTimeMs: elapsed,
      statusCode: res.status,
      errorMessage: res.ok ? null : `HTTP ${res.status} ${res.statusText}`,
    };
  } catch (err: any) {
    clearTimeout(timer);
    const elapsed = Date.now() - start;

    if (err.name === 'AbortError') {
      return {
        serverId: 0,
        url,
        status: 'timeout',
        responseTimeMs: elapsed,
        statusCode: null,
        errorMessage: `Timeout after ${timeoutMs}ms`,
      };
    }

    return {
      serverId: 0,
      url,
      status: 'error',
      responseTimeMs: elapsed,
      statusCode: null,
      errorMessage: err.message || 'Unknown error',
    };
  }
}

export async function checkAllServers(): Promise<HealthResult[]> {
  const servers = getAllServers.all() as ServerRow[];
  if (servers.length === 0) return [];

  const results: HealthResult[] = [];

  // Check all servers in parallel (batched by 10 to avoid overwhelming)
  const batchSize = 10;
  for (let i = 0; i < servers.length; i += batchSize) {
    const batch = servers.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(async (server) => {
        const result = await pingServer(server.url);
        result.serverId = server.id;

        // Store in database
        insertHealthCheck.run({
          server_id: server.id,
          status: result.status,
          response_time_ms: result.responseTimeMs,
          status_code: result.statusCode,
          error_message: result.errorMessage,
        });

        return {
          serverId: server.id,
          status: result.status,
          responseTimeMs: result.responseTimeMs,
          statusCode: result.statusCode,
          errorMessage: result.errorMessage,
        } as HealthResult;
      })
    );
    results.push(...batchResults);
  }

  return results;
}

export function getServerStatuses(): Array<ServerRow & { latest_check: HealthCheckRow | null }> {
  const servers = getAllServers.all() as ServerRow[];
  return servers.map((server) => {
    const latest = getLatestHealthCheck.get(server.id) as HealthCheckRow | undefined;
    return {
      ...server,
      latest_check: latest || null,
    };
  });
}
