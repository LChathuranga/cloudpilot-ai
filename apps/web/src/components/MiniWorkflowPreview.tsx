import { nodeAccent, type WorkflowCanvasNode } from "../workflow/editor";

const MAX_DOTS = 8;

/** A small read-only glance at a workflow's steps, left to right. Not an editable canvas. */
export default function MiniWorkflowPreview({ nodes }: { nodes: WorkflowCanvasNode[] }) {
  if (nodes.length === 0) {
    return <div className="mini-preview mini-preview-empty">No steps yet</div>;
  }

  const ordered = [...nodes].sort((a, b) => a.position.x - b.position.x);
  const shown = ordered.slice(0, MAX_DOTS);
  const hidden = ordered.length - shown.length;

  return (
    <div className="mini-preview" role="img" aria-label={`${ordered.length} step${ordered.length === 1 ? "" : "s"}: ${ordered.map((node) => node.data.label).join(", ")}`}>
      {shown.map((node, index) => (
        <span className="mini-preview-step" key={node.id}>
          <span className="mini-preview-dot" style={{ background: nodeAccent[node.data.kind] }} />
          {(index < shown.length - 1 || hidden > 0) && <span className="mini-preview-line" />}
        </span>
      ))}
      {hidden > 0 && <span className="mini-preview-more">+{hidden}</span>}
    </div>
  );
}
