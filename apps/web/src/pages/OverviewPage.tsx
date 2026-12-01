import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Clock3, Copy, GitBranch, Plus, Search, Sparkles, Trash2, Workflow } from "lucide-react";
import { useWorkflowLibrary } from "../workflow/useWorkflowLibrary";
import type { WorkflowTemplate } from "../workflow/templates";
import MiniWorkflowPreview from "../components/MiniWorkflowPreview";

function newWorkflowId(): string {
  return `workflow-${Date.now()}`;
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export default function OverviewPage() {
  const library = useWorkflowLibrary();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const visible = useMemo(
    () => library.summaries.filter((summary) => summary.name.toLowerCase().includes(search.trim().toLowerCase())),
    [library.summaries, search],
  );
  const withIssues = library.summaries.filter((summary) => summary.issueCount > 0).length;

  function createWorkflow(template: WorkflowTemplate) {
    navigate(`/workflows/${newWorkflowId()}/design?template=${template}`);
  }

  function duplicate(id: string) {
    const copyId = library.duplicateWorkflow(id);
    if (copyId) navigate(`/workflows/${copyId}`);
  }

  function remove(id: string, name: string) {
    if (!window.confirm(`Delete "${name}" and all of its saved versions? This cannot be undone.`)) return;
    library.deleteWorkflow(id);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">WORKSPACE <span>•</span> OVERVIEW</div>
          <h1>Workflows</h1>
          <p>Design, organize and validate your deployment pipelines.</p>
        </div>
        <div className="overview-create">
          <button type="button" className="button button-secondary" onClick={() => createWorkflow("blank")}><Plus size={15} /> Blank workflow</button>
          <button type="button" className="button button-primary" onClick={() => createWorkflow("sample")}><Sparkles size={15} /> Start from sample</button>
        </div>
      </div>

      {library.loadNotice && <p className="overview-load-notice">{library.loadNotice}</p>}

      <div className="dashboard-stats">
        <div className="dashboard-stat"><span className="stat-icon purple"><Workflow size={17} /></span><div><small>Workflows</small><b>{library.summaries.length}</b></div></div>
        <div className="dashboard-stat"><span className="stat-icon orange"><AlertTriangle size={17} /></span><div><small>With issues</small><b>{withIssues}</b></div></div>
        <div className="dashboard-stat"><span className="stat-icon green"><CheckCircle2 size={17} /></span><div><small>Ready to run</small><b>{library.summaries.length - withIssues}</b></div></div>
      </div>

      {library.summaries.length > 0 && (
        <label className="dashboard-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search workflows…" /></label>
      )}

      {library.summaries.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon"><Workflow size={28} /></div>
          <h2>No workflows yet</h2>
          <p>Start from the sample deployment pipeline and edit it, or begin with a single Trigger node and build up from there.</p>
          <div className="empty-state-actions">
            <button type="button" className="button button-secondary" onClick={() => createWorkflow("blank")}><Plus size={15} /> Blank workflow</button>
            <button type="button" className="button button-primary" onClick={() => createWorkflow("sample")}><Sparkles size={15} /> Start from sample</button>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <p className="overview-no-results">No workflows match "{search}".</p>
      ) : (
        <div className="workflow-card-grid">
          {visible.map((summary) => (
            <article className="workflow-card" key={summary.id}>
              <div className="workflow-card-top">
                <span className="workflow-card-icon"><GitBranch size={17} /></span>
                {summary.issueCount > 0
                  ? <span className="workflow-card-status issues"><AlertTriangle size={12} /> {summary.issueCount} issue{summary.issueCount === 1 ? "" : "s"}</span>
                  : <span className="workflow-card-status valid"><CheckCircle2 size={12} /> Valid</span>}
              </div>
              <h3>{summary.name}</h3>
              <MiniWorkflowPreview nodes={summary.latest.nodes} />
              <p className="workflow-card-meta-line">{summary.latest.nodes.length} steps · {summary.latest.edges.length} connections</p>
              <div className="workflow-card-meta">
                <span><Clock3 size={13} /> {relativeTime(summary.latest.savedAt)}</span>
                <span>v{summary.latest.version}{summary.versionCount > 1 ? ` of ${summary.versionCount}` : ""}</span>
              </div>
              <div className="workflow-card-actions">
                <button type="button" className="button button-secondary button-compact" onClick={() => navigate(`/workflows/${summary.id}`)}>Details</button>
                <button type="button" className="button button-primary button-compact" onClick={() => navigate(`/workflows/${summary.id}/design`)}>Design</button>
                <button type="button" className="icon-button" title="Duplicate" aria-label={`Duplicate ${summary.name}`} onClick={() => duplicate(summary.id)}><Copy size={15} /></button>
                <button type="button" className="icon-button icon-button-danger" title="Delete" aria-label={`Delete ${summary.name}`} onClick={() => remove(summary.id, summary.name)}><Trash2 size={15} /></button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
