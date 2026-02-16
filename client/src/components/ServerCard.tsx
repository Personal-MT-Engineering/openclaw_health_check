import { Server } from '../types';
import { StatusBadge } from './StatusBadge';

interface ServerCardProps {
  server: Server;
  onClick: () => void;
}

export function ServerCard({ server, onClick }: ServerCardProps) {
  return (
    <div className="server-card" onClick={onClick}>
      <div className="server-card-header">
        <div>
          <div className="server-name">{server.name}</div>
          <div className="server-url">{server.url}</div>
          {server.use_case && <span className="use-case-tag">{server.use_case_id} {server.use_case}</span>}
        </div>
        <StatusBadge status={server.latest_status} />
      </div>

      <div className="server-card-stats">
        <div className="mini-stat">
          <div className="mini-stat-label">Uptime 24h</div>
          <div className="mini-stat-value" style={{ color: getUptimeColor(server.uptime_24h) }}>
            {server.uptime_24h !== null ? `${server.uptime_24h}%` : '-'}
          </div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-label">Avg Response</div>
          <div className="mini-stat-value">
            {server.avg_response_time_24h !== null ? `${server.avg_response_time_24h}ms` : '-'}
          </div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-label">Last Check</div>
          <div className="mini-stat-value" style={{ fontSize: '12px' }}>
            {server.latest_checked_at ? formatTimeAgo(server.latest_checked_at) : 'Never'}
          </div>
        </div>
      </div>
    </div>
  );
}

function getUptimeColor(uptime: number | null): string {
  if (uptime === null) return 'var(--text-muted)';
  if (uptime >= 99) return 'var(--green)';
  if (uptime >= 95) return 'var(--yellow)';
  return 'var(--red)';
}

function formatTimeAgo(dateStr: string): string {
  const date = new Date(dateStr + 'Z');
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}
