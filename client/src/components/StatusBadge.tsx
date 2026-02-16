interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const statusClass = ['up', 'down', 'timeout', 'error', 'unknown'].includes(status) ? status : 'unknown';

  return (
    <span className={`status-badge ${statusClass}`}>
      <span className="status-dot" />
      {status}
    </span>
  );
}
