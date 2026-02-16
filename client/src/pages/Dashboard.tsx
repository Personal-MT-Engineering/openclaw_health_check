import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../hooks/useApi';
import { useWebSocket } from '../hooks/useWebSocket';
import { ServerCard } from '../components/ServerCard';
import { AddServerModal } from '../components/AddServerModal';
import { Server, WsMessage } from '../types';

export function Dashboard() {
  const navigate = useNavigate();
  const [servers, setServers] = useState<Server[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [checking, setChecking] = useState(false);

  const loadServers = useCallback(async () => {
    try {
      const data = await api.getServers();
      setServers(data);
    } catch (err) {
      console.error('Failed to load servers:', err);
    }
  }, []);

  useEffect(() => {
    loadServers();
  }, [loadServers]);

  const onWsMessage = useCallback(
    (msg: WsMessage) => {
      if (msg.type === 'health_update' || msg.type === 'server_change') {
        loadServers();
      }
    },
    [loadServers]
  );

  const { connected } = useWebSocket(onWsMessage);

  const handleCheck = async () => {
    setChecking(true);
    try {
      await api.triggerCheck();
      await loadServers();
    } catch (err) {
      console.error('Check failed:', err);
    } finally {
      setChecking(false);
    }
  };

  const filtered = servers.filter((s) => {
    const matchSearch =
      search === '' ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.url.toLowerCase().includes(search.toLowerCase()) ||
      s.use_case.toLowerCase().includes(search.toLowerCase()) ||
      s.use_case_id.toLowerCase().includes(search.toLowerCase());

    const matchStatus = statusFilter === 'all' || s.latest_status === statusFilter;
    return matchSearch && matchStatus;
  });

  const totalUp = servers.filter((s) => s.latest_status === 'up').length;
  const totalDown = servers.filter((s) => ['down', 'error', 'timeout'].includes(s.latest_status)).length;
  const totalUnknown = servers.filter((s) => s.latest_status === 'unknown').length;

  return (
    <>
      <header className="header">
        <div className="header-left">
          <div className="header-logo">
            Open<span>Claw</span> Health Check
          </div>
        </div>
        <div className="header-right">
          <div className="ws-indicator">
            <span className={`ws-dot ${connected ? 'connected' : ''}`} />
            {connected ? 'Live' : 'Disconnected'}
          </div>
          <button className="btn" onClick={handleCheck} disabled={checking}>
            {checking ? 'Checking...' : 'Check Now'}
          </button>
          <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
            + Add Server
          </button>
        </div>
      </header>

      <main className="main">
        <div className="stats-row">
          <div className="stat-card">
            <div className="stat-label">Total Servers</div>
            <div className="stat-value blue">{servers.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Online</div>
            <div className="stat-value green">{totalUp}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Offline</div>
            <div className="stat-value red">{totalDown}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Unknown</div>
            <div className="stat-value yellow">{totalUnknown}</div>
          </div>
        </div>

        <div className="toolbar">
          <div className="toolbar-left">
            <input
              className="search-input"
              placeholder="Search servers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="up">Online</option>
              <option value="down">Down</option>
              <option value="timeout">Timeout</option>
              <option value="error">Error</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
            {filtered.length} of {servers.length} servers
          </div>
        </div>

        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
            {servers.length === 0
              ? 'No servers registered yet. Add a server or let your OpenClaw installers auto-register.'
              : 'No servers match your filters.'}
          </div>
        ) : (
          <div className="server-grid">
            {filtered.map((server) => (
              <ServerCard
                key={server.id}
                server={server}
                onClick={() => navigate(`/server/${server.id}`)}
              />
            ))}
          </div>
        )}
      </main>

      {showAddModal && (
        <AddServerModal onClose={() => setShowAddModal(false)} onAdded={loadServers} />
      )}
    </>
  );
}
