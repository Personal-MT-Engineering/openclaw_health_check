import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import { HealthResult } from './healthChecker';

let wss: WebSocketServer;

export function setupWebSocket(server: Server): void {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'connected', message: 'Health check WebSocket connected' }));
  });
}

export function broadcastHealthResults(results: HealthResult[]): void {
  if (!wss) return;

  const message = JSON.stringify({
    type: 'health_update',
    timestamp: new Date().toISOString(),
    results,
  });

  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

export function broadcastServerChange(action: 'added' | 'updated' | 'removed', serverId: number): void {
  if (!wss) return;

  const message = JSON.stringify({
    type: 'server_change',
    action,
    serverId,
    timestamp: new Date().toISOString(),
  });

  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}
