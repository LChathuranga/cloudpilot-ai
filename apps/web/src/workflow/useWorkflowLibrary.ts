import { useCallback, useState } from "react";
import { findWorkflowIssues } from "./schema";
import { toWorkflowGraph } from "./editor";
import {
  latestVersion,
  loadSavedWorkflows,
  storeSavedWorkflows,
  type SavedWorkflow,
  type SavedWorkflowVersion,
} from "./storage";

/** A workflow as shown in lists: its latest version plus a couple of derived facts. */
export type WorkflowSummary = {
  id: string;
  name: string;
  latest: SavedWorkflowVersion;
  versionCount: number;
  issueCount: number;
};

function summarize(workflow: SavedWorkflow): WorkflowSummary | null {
  const latest = latestVersion(workflow);
  if (!latest) return null;
  const graph = toWorkflowGraph({ id: workflow.id, name: latest.name, version: latest.version }, latest.nodes, latest.edges);
  return {
    id: workflow.id,
    name: workflow.name,
    latest,
    versionCount: workflow.versions.length,
    issueCount: findWorkflowIssues(graph).length,
  };
}

/**
 * The saved-workflow list, shared by the overview, details and designer pages.
 * Reads once on mount and keeps itself in sync with every change it makes;
 * it does not notice changes made by another browser tab.
 */
export function useWorkflowLibrary() {
  const [initial] = useState(loadSavedWorkflows);
  const [workflows, setWorkflows] = useState<SavedWorkflow[]>(initial.workflows);
  const [loadNotice] = useState<string | null>(() => {
    if (initial.unreadable) return "Saved workflows in this browser could not be read and were ignored. Saving again will replace them.";
    if (initial.skippedVersions > 0) return `Skipped ${initial.skippedVersions} saved workflow version(s) that were damaged or from an older format.`;
    return null;
  });

  const persist = useCallback((next: SavedWorkflow[]) => {
    const ok = storeSavedWorkflows(next);
    if (ok) setWorkflows(next);
    return ok;
  }, []);

  const refresh = useCallback(() => {
    setWorkflows(loadSavedWorkflows().workflows);
  }, []);

  const getWorkflow = useCallback((id: string) => workflows.find((workflow) => workflow.id === id), [workflows]);

  const duplicateWorkflow = useCallback((id: string): string | null => {
    const source = workflows.find((workflow) => workflow.id === id);
    const sourceLatest = source ? latestVersion(source) : null;
    if (!source || !sourceLatest) return null;
    const newId = `workflow-${Date.now()}`;
    const name = `${source.name} (copy)`;
    const copy: SavedWorkflow = {
      id: newId,
      name,
      versions: [{
        workflowId: newId,
        name,
        version: 1,
        savedAt: new Date().toISOString(),
        nodes: sourceLatest.nodes.map((node) => ({ ...node, position: { ...node.position }, data: { ...node.data, config: { ...node.data.config } } })),
        edges: sourceLatest.edges.map((edge) => ({ ...edge })),
      }],
    };
    return persist([...workflows, copy]) ? newId : null;
  }, [workflows, persist]);

  const deleteWorkflow = useCallback((id: string): boolean => {
    return persist(workflows.filter((workflow) => workflow.id !== id));
  }, [workflows, persist]);

  /** Appends a new version to a workflow, creating the workflow entry if this is its first save. */
  const saveVersion = useCallback((id: string, version: SavedWorkflowVersion): boolean => {
    const existing = workflows.find((workflow) => workflow.id === id);
    const next: SavedWorkflow[] = existing
      ? workflows.map((workflow) => (workflow.id === id ? { ...workflow, name: version.name, versions: [...workflow.versions, version] } : workflow))
      : [...workflows, { id, name: version.name, versions: [version] }];
    return persist(next);
  }, [workflows, persist]);

  const summaries = workflows
    .map(summarize)
    .filter((summary): summary is WorkflowSummary => summary !== null)
    .sort((a, b) => b.latest.savedAt.localeCompare(a.latest.savedAt));

  return { workflows, summaries, loadNotice, getWorkflow, duplicateWorkflow, deleteWorkflow, saveVersion, refresh };
}
