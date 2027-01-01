/**
 * ReportIssueModal — Safe, opt-in diagnostic preview linking to GitHub Issues.
 * Never includes artwork, filenames, project IDs, private routes, or personal data.
 */
import { useState } from 'react';

const REPO_ISSUE_URL = 'https://github.com/Harsha754-ml/kairo-studio/issues/new?template=bug_report.yml';

export function ReportIssueModal({
  open,
  onClose,
  tool,
  exportFormat,
}: {
  open: boolean;
  onClose: () => void;
  tool?: string;
  exportFormat?: string;
}) {
  const [incBrowser, setIncBrowser] = useState(true);
  const [incTool, setIncTool] = useState(Boolean(tool));
  const [incFormat, setIncFormat] = useState(Boolean(exportFormat));

  if (!open) return null;

  const browserLine =
    typeof navigator !== 'undefined'
      ? `${navigator.platform || 'unknown'} · ${navigator.userAgent.match(/(Chrome|Firefox|Safari|Edg)\/[\d.]+/)?.[0] ?? 'Browser'}`
      : 'unknown';

  const lines: string[] = [];
  if (incBrowser) lines.push(`Browser: ${browserLine}`);
  if (incTool && tool) lines.push(`Tool: ${tool}`);
  if (incFormat && exportFormat) lines.push(`Export format: ${exportFormat}`);
  const preview = lines.length ? lines.join('\n') : '(No diagnostics attached)';

  const openUrl = () => {
    const params = new URLSearchParams();
    params.set('template', 'bug_report.yml');
    if (lines.length) params.set('diagnostics', preview);
    window.open(`${REPO_ISSUE_URL.split('?')[0]}?${params.toString()}`, '_blank', 'noreferrer');
    onClose();
  };

  return (
    <div
      className="pr-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pr-dialog" role="dialog" aria-modal="true" aria-labelledby="ri-title">
        <div className="pr-dialog-head">
          <h2 id="ri-title">Report a problem</h2>
          <button type="button" className="ui-btn" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="pr-dialog-body">
          <p>
            Choose any non-personal diagnostics to prefill in a new GitHub issue. Artwork, filenames, project IDs, and local logs are never included automatically.
          </p>
          <div className="pr-card">
            <label className="pr-toggle">
              <input type="checkbox" checked={incBrowser} onChange={(e) => setIncBrowser(e.target.checked)} />
              <span>Include browser &amp; OS summary</span>
            </label>
            {tool && (
              <label className="pr-toggle">
                <input type="checkbox" checked={incTool} onChange={(e) => setIncTool(e.target.checked)} />
                <span>Include active tool ({tool})</span>
              </label>
            )}
            {exportFormat && (
              <label className="pr-toggle">
                <input type="checkbox" checked={incFormat} onChange={(e) => setIncFormat(e.target.checked)} />
                <span>Include export format ({exportFormat})</span>
              </label>
            )}
          </div>
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: 10,
              fontSize: 11,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-xs)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {preview}
          </pre>
        </div>
        <div className="pr-dialog-foot">
          <span className="pr-meta">Attachments are added manually on GitHub.</span>
          <div className="pr-foot-actions">
            <button type="button" className="pr-btn-equal" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="pr-btn-equal" style={{ background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' }} onClick={openUrl}>
              Open GitHub Issue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
