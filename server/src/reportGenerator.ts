import {
  getAllServers,
  getHealthChecksSince,
  insertReport,
  ServerRow,
  HealthCheckRow,
} from './database';

function formatDate(date: Date): string {
  return date.toISOString().replace('T', ' ').replace(/\.\d+Z$/, '');
}

export function generateReports(period: 'hourly' | 'daily' | 'weekly' | 'monthly'): void {
  const now = new Date();
  let periodStart: Date;

  switch (period) {
    case 'hourly':
      periodStart = new Date(now.getTime() - 60 * 60 * 1000);
      break;
    case 'daily':
      periodStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      break;
    case 'weekly':
      periodStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case 'monthly':
      periodStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
  }

  const servers = getAllServers.all() as ServerRow[];

  for (const server of servers) {
    const checks = getHealthChecksSince.all(server.id, formatDate(periodStart)) as HealthCheckRow[];

    if (checks.length === 0) continue;

    const totalChecks = checks.length;
    const successfulChecks = checks.filter((c) => c.status === 'up').length;
    const failedChecks = totalChecks - successfulChecks;
    const uptimePercent = (successfulChecks / totalChecks) * 100;

    const responseTimes = checks
      .filter((c) => c.response_time_ms !== null)
      .map((c) => c.response_time_ms!);
    const avgResponseTime =
      responseTimes.length > 0
        ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
        : 0;

    insertReport.run({
      server_id: server.id,
      period,
      uptime_percent: Math.round(uptimePercent * 100) / 100,
      avg_response_time_ms: Math.round(avgResponseTime * 100) / 100,
      total_checks: totalChecks,
      successful_checks: successfulChecks,
      failed_checks: failedChecks,
      period_start: formatDate(periodStart),
      period_end: formatDate(now),
    });
  }
}
