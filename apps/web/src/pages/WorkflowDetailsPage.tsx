import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Clock3, Copy, History, Trash2 } from "lucide-react";
import { useWorkflowLibrary } from "../workflow/useWorkflowLibrary";
import { toWorkflowGraph, catalogEntry, nodeSummary } from "../workflow/editor";
import { findWorkflowIssues } from "../workflow/schema";
import { latestVersion } from "../workflow/storage";
import MiniWorkflowPreview from "../components/MiniWorkflowPreview";

export default function WorkflowDetailsPage() {
  const { workflowId = "" } = useParams();
  const navigate = useNavigate();
  const library = useWorkflowLibrary();
  const workflow = library.getWorkflow(workflowId);
  const latest = workflow ? latestVersion(workflow) : null;

  const issues = useMemo(() => {
    if (!workflow || !latest) return [];
    const graph = toWorkflowGraph({ id: workflow.id, name: latest.name, version: latest.version }, latest.nodes, latest.edges);
    return findWorkflowIssues(graph);
  }, [workflow, latest]);

  if (!workflow || !latest) {
    return (
      <>
        <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to workflows</Link>
        <div className="empty-state">
          <h2>Workflow not found</h2>
          <p>It may have been deleted, or the link is out of date.</p>
        </div>
      </>
    );
  }

  function duplicate() {
    const copyId = library.duplicateWorkflow(workflowId);
    if (copyId) navigate(`/workflows/${copyId}`);
  }

  function remove() {
    if (!window.confirm(`Delete "${workflow!.name}" and all of its saved versions? This cannot be undone.`)) return;
    library.deleteWorkflow(workflowId);
    navigate("/");
  }

  const orderedNodes = [...latest.nodes].sort((a, b) => a.position.x - b.position.x);
  const orderedVersions = [...workflow.versions].sort((a, b) => b.version - a.version);

  return (
    <>
      <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to workflows</Link>

      <div className="page-heading">
        <div>
          <div className="eyebrow">WORKFLOW <span>•</span> v{latest.version}</div>
          <h1>{workflow.name}</h1>
          <p>Saved {new Date(latest.savedAt).toLocaleString()}</p>
        </div>
        <div className="overview-create">
          <button type="button" className="icon-button" title="Duplicate" aria-label="Duplicate workflow" onClick={duplicate}><Copy size={15} /></button>
          <button type="button" className="icon-button icon-button-danger" title="Delete" aria-label="Delete workflow" onClick={remove}><Trash2 size={15} /></button>
          <button type="button" className="button button-primary" onClick={() => navigate(`/workflows/${workflowId}/design`)}>Open in designer</button>
        </div>
      </div>

      <div className="details-grid">
        <section className="details-panel details-panel-pipeline">
          <div className="panel-heading"><b>Pipeline</b><span className="canvas-meta">{latest.nodes.length} steps · {latest.edges.length} connections</span></div>
          <MiniWorkflowPreview nodes={latest.nodes} />
          <ol className="details-steps">
            {orderedNodes.map((node) => {
              const entry = catalogEntry(node.data.kind);
              const summary = nodeSummary(node.data.kind, node.data.config);
              return (
                <li key={node.id}>
                  <span className={`catalog-icon ${entry.iconClass}`}>{entry.icon}</span>
                  <div>
                    <b>{node.data.label || "Untitled step"}</b>
                    <small className={summary.missing ? "details-step-summary is-missing" : "details-step-summary"}>{summary.text}</small>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="details-panel details-panel-validation">
          <div className="panel-heading"><b>Validation</b><span className={issues.length ? "issue-count" : "success-count"}>{issues.length ? `${issues.length} issues` : "No issues"}</span></div>
          {issues.length === 0
            ? <p className="status-message"><CheckCircle2 size={15} /> This workflow passes validation and can run as a mock.</p>
            : issues.map((issue, index) => <p className="validation-error" key={index}>{issue.message}</p>)}
        </section>

        <section className="details-panel details-panel-versions">
          <div className="panel-heading"><History size={15} /><b>Saved versions</b></div>
          <ul className="details-versions">
            {orderedVersions.map((version) => (
              <li key={version.version}>
                <span>v{version.version}</span>
                <span className="details-version-date"><Clock3 size={12} /> {new Date(version.savedAt).toLocaleString()}</span>
                <Link to={`/workflows/${workflowId}/design?v=${version.version}`} className="button button-secondary button-compact">Open</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
