import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../hooks/useApi';
import { useWebSocket } from '../hooks/useWebSocket';
import { StatusBadge } from '../components/StatusBadge';
import { ServerDetail as ServerDetailType, HealthCheck, Report, WsMessage } from '../types';

export function ServerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [server, setServer] = useState<ServerDetailType | null>(null);
  const [healthHistory, setHealthHistory] = useState<HealthCheck[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [reportPeriod, setReportPeriod] = useState('daily');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      const [srv, health, rep] = await Promise.all([
        api.getServer(parseInt(id)),
        api.getHealthHistory(parseInt(id), 200),
        api.getReports(parseInt(id), reportPeriod, 30),
      ]);
      setServer(srv);
      setHealthHistory(health);
      setReports(rep);
    } catch (err) {
      console.error('Failed to load server:', err);
    } finally {
      setLoading(false);
    }
  }, [id, reportPeriod]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onWsMessage = useCallback(
    (msg: WsMessage) => {
      if (msg.type === 'health_update') {
        loadData();
      }
    },
    [loadData]
  );

  const { connected } = useWebSocket(onWsMessage);

  const handleDelete = async () => {
    if (!server) return;
    if (!window.confirm(`Remove "${server.name}" from monitoring?`)) return;
    try {
      await api.deleteServer(server.id);
      navigate('/');
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '80px', color: 'var(--text-muted)' }}>
        Loading...
      </div>
    );
  }

  if (!server) {
    return (
      <div style={{ textAlign: 'center', padding: '80px', color: 'var(--text-muted)' }}>
        Server not found.{' '}
        <button className="btn btn-sm" onClick={() => navigate('/')}>
          Go Back
        </button>
      </div>
    );
  }

  // Build timeline bars from health history (last 90 entries)
  const timelineBars = healthHistory.slice(0, 90).reverse();

  return (
    <>
      <header className="header">
        <div className="header-left">
          <button className="back-btn" onClick={() => navigate('/')}>
            &larr;
          </button>
          <div className="header-logo">
            Open<span>Claw</span> Health Check
          </div>
        </div>
        <div className="header-right">
          <div className="ws-indicator">
            <span className={`ws-dot ${connected ? 'connected' : ''}`} />
            {connected ? 'Live' : 'Disconnected'}
          </div>
        </div>
      </header>

      <main className="main">
        <div className="detail-header">
          <div style={{ flex: 1 }}>
            <h1 className="detail-title">{server.name}</h1>
            <div style={{ color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: '4px' }}>
              {server.url}
            </div>
            {server.use_case && (
              <span className="use-case-tag" style={{ marginTop: '8px' }}>
                {server.use_case_id} {server.use_case}
              </span>
            )}
            {server.description && (
              <div style={{ color: 'var(--text-muted)', marginTop: '8px', fontSize: '14px' }}>
                {server.description}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <StatusBadge status={server.latest_status} />
            <button className="btn btn-danger btn-sm" onClick={handleDelete}>
              Remove
            </button>
          </div>
        </div>

        <div className="detail-stats">
          <div className="stat-card">
            <div className="stat-label">Response Time</div>
            <div className="stat-value blue">
              {server.latest_response_time_ms !== null ? `${server.latest_response_time_ms}ms` : '-'}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Uptime (24h)</div>
            <div className="stat-value" style={{ color: getUptimeColor(server.uptime_24h) }}>
              {server.uptime_24h !== null ? `${server.uptime_24h}%` : '-'}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Uptime (7d)</div>
            <div className="stat-value" style={{ color: getUptimeColor(server.uptime_7d) }}>
              {server.uptime_7d !== null ? `${server.uptime_7d}%` : '-'}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Uptime (30d)</div>
            <div className="stat-value" style={{ color: getUptimeColor(server.uptime_30d) }}>
              {server.uptime_30d !== null ? `${server.uptime_30d}%` : '-'}
            </div>
          </div>
        </div>

        {/* Health Timeline */}
        <div className="health-timeline">
          <div className="timeline-title">Health Timeline (last {timelineBars.length} checks)</div>
          {timelineBars.length > 0 ? (
            <div className="timeline-bars">
              {timelineBars.map((check, i) => {
                const maxTime = Math.max(...timelineBars.filter(c => c.response_time_ms).map(c => c.response_time_ms!), 1);
                const height = check.response_time_ms
                  ? Math.max(10, (check.response_time_ms / maxTime) * 100)
                  : 100;
                return (
                  <div
                    key={i}
                    className={`timeline-bar ${check.status}`}
                    style={{ height: `${height}%` }}
                    title={`${check.status} - ${check.response_time_ms || 0}ms - ${check.checked_at}`}
                  />
                );
              })}
            </div>
          ) : (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>
              No health check data yet
            </div>
          )}
        </div>

        {/* Reports */}
        <div className="health-timeline">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div className="timeline-title" style={{ margin: 0 }}>Reports</div>
            <select
              className="filter-select"
              value={reportPeriod}
              onChange={(e) => setReportPeriod(e.target.value)}
            >
              <option value="hourly">Hourly</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          {reports.length > 0 ? (
            <div className="report-grid">
              {reports.map((report) => (
                <div key={report.id} className="report-card">
                  <div className="report-period">
                    {new Date(report.period_start + 'Z').toLocaleString()} &mdash;{' '}
                    {new Date(report.period_end + 'Z').toLocaleString()}
                  </div>
                  <div className="report-uptime" style={{ color: getUptimeColor(report.uptime_percent) }}>
                    {report.uptime_percent}%
                  </div>
                  <div className="uptime-bar">
                    <div
                      className="uptime-fill"
                      style={{
                        width: `${report.uptime_percent}%`,
                        background: getUptimeColor(report.uptime_percent),
                      }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginTop: '12px' }}>
                    <div className="mini-stat">
                      <div className="mini-stat-label">Checks</div>
                      <div className="mini-stat-value">{report.total_checks}</div>
                    </div>
                    <div className="mini-stat">
                      <div className="mini-stat-label">OK</div>
                      <div className="mini-stat-value" style={{ color: 'var(--green)' }}>{report.successful_checks}</div>
                    </div>
                    <div className="mini-stat">
                      <div className="mini-stat-label">Fail</div>
                      <div className="mini-stat-value" style={{ color: 'var(--red)' }}>{report.failed_checks}</div>
                    </div>
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '8px' }}>
                    Avg response: {report.avg_response_time_ms}ms
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>
              No reports generated yet. Reports are created automatically (hourly/daily/weekly/monthly).
            </div>
          )}
        </div>

        {/* Recent Health Checks Table */}
        <div className="health-timeline">
          <div className="timeline-title">Recent Health Checks</div>
          {healthHistory.length > 0 ? (
            <table className="health-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Response Time</th>
                  <th>HTTP Code</th>
                  <th>Error</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {healthHistory.slice(0, 50).map((check) => (
                  <tr key={check.id}>
                    <td><StatusBadge status={check.status} /></td>
                    <td>{check.response_time_ms !== null ? `${check.response_time_ms}ms` : '-'}</td>
                    <td>{check.status_code || '-'}</td>
                    <td style={{ color: 'var(--red)', fontSize: '12px' }}>{check.error_message || '-'}</td>
                    <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {new Date(check.checked_at + 'Z').toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>
              No health checks recorded yet
            </div>
          )}
        </div>
      </main>
    </>
  );
}

function getUptimeColor(uptime: number | null): string {
  if (uptime === null) return 'var(--text-muted)';
  if (uptime >= 99) return 'var(--green)';
  if (uptime >= 95) return 'var(--yellow)';
  return 'var(--red)';
}
