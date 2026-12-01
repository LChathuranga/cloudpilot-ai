import type { Edge } from "@xyflow/react";
import { NODE_SPACING_X, WORKFLOW_NODE_TYPE, defaultNodeConfig, edgeDefaults, type WorkflowCanvasNode } from "./editor";

/** What a brand-new workflow starts from, chosen on the overview page before the designer opens. */
export const workflowTemplates = ["blank", "sample"] as const;
export type WorkflowTemplate = (typeof workflowTemplates)[number];

export const sampleWorkflowNodes: WorkflowCanvasNode[] = [
  { id: "trigger", type: WORKFLOW_NODE_TYPE, position: { x: 0 * NODE_SPACING_X, y: 0 }, data: { label: "Start", kind: "trigger", description: "Workflow entry point", config: defaultNodeConfig("trigger") } },
  { id: "source", type: WORKFLOW_NODE_TYPE, position: { x: 1 * NODE_SPACING_X, y: 0 }, data: { label: "Checkout source", kind: "source", description: "Prepare source code", config: defaultNodeConfig("source") } },
  { id: "build", type: WORKFLOW_NODE_TYPE, position: { x: 2 * NODE_SPACING_X, y: 0 }, data: { label: "Build application", kind: "build", description: "Build the project artifact", config: defaultNodeConfig("build") } },
  { id: "test", type: WORKFLOW_NODE_TYPE, position: { x: 3 * NODE_SPACING_X, y: 0 }, data: { label: "Run tests", kind: "test", description: "Run the configured test suite", config: defaultNodeConfig("test") } },
  { id: "approval", type: WORKFLOW_NODE_TYPE, position: { x: 4 * NODE_SPACING_X, y: 0 }, data: { label: "Manual approval", kind: "approval", description: "Human review before deployment", config: defaultNodeConfig("approval") } },
  { id: "deploy", type: WORKFLOW_NODE_TYPE, position: { x: 5 * NODE_SPACING_X, y: 0 }, data: { label: "Deploy (mock)", kind: "deploy", description: "Simulate deployment; no cloud changes", config: defaultNodeConfig("deploy") } },
];

export const sampleWorkflowEdges: Edge[] = [
  { id: "e-trigger-source", source: "trigger", target: "source", ...edgeDefaults },
  { id: "e-source-build", source: "source", target: "build", ...edgeDefaults },
  { id: "e-build-test", source: "build", target: "test", ...edgeDefaults },
  { id: "e-test-approval", source: "test", target: "approval", ...edgeDefaults },
  { id: "e-approval-deploy", source: "approval", target: "deploy", ...edgeDefaults },
];

export const blankWorkflowNodes: WorkflowCanvasNode[] = [
  { id: "trigger", type: WORKFLOW_NODE_TYPE, position: { x: 0, y: 0 }, data: { label: "Start", kind: "trigger", description: "Workflow entry point", config: defaultNodeConfig("trigger") } },
];

export const blankWorkflowEdges: Edge[] = [];

export function templateNodes(template: WorkflowTemplate): WorkflowCanvasNode[] {
  return template === "blank" ? blankWorkflowNodes : sampleWorkflowNodes;
}

export function templateEdges(template: WorkflowTemplate): Edge[] {
  return template === "blank" ? blankWorkflowEdges : sampleWorkflowEdges;
}

export function isWorkflowTemplate(value: string | null): value is WorkflowTemplate {
  return value !== null && (workflowTemplates as readonly string[]).includes(value);
}
