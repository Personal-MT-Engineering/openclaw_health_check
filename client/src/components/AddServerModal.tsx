import { useState } from 'react';
import { api } from '../hooks/useApi';

interface AddServerModalProps {
  onClose: () => void;
  onAdded: () => void;
}

export function AddServerModal({ onClose, onAdded }: AddServerModalProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [useCase, setUseCase] = useState('');
  const [useCaseId, setUseCaseId] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !url.trim()) {
      setError('Name and URL are required');
      return;
    }

    setSaving(true);
    setError('');

    try {
      await api.addServer({
        name: name.trim(),
        url: url.trim(),
        use_case: useCase.trim(),
        use_case_id: useCaseId.trim(),
        description: description.trim(),
      });
      onAdded();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to add server');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2 className="modal-title">Add Server</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Server Name *</label>
            <input
              className="form-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My OpenClaw Server"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Server URL *</label>
            <input
              className="form-input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="http://192.168.1.100:18789"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Use Case ID</label>
            <input
              className="form-input"
              value={useCaseId}
              onChange={(e) => setUseCaseId(e.target.value)}
              placeholder="001"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Use Case</label>
            <input
              className="form-input"
              value={useCase}
              onChange={(e) => setUseCase(e.target.value)}
              placeholder="Personal Assistant"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <input
              className="form-input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Production server for personal assistant"
            />
          </div>

          {error && <div style={{ color: 'var(--red)', fontSize: '13px', marginBottom: '12px' }}>{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Adding...' : 'Add Server'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
