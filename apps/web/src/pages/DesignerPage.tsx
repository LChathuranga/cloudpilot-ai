import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ConnectionLineType,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type ReactFlowInstance,
} from "@xyflow/react";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronUp,
  FileUp,
  History,
  Play,
  Redo2,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { MAX_NODE_LABEL_LENGTH, MAX_WORKFLOW_NAME_LENGTH, checkNewConnection, findWorkflowIssues, isWorkflowNodeType, type WorkflowNodeType } from "../workflow/schema";
import { NODE_SPACING_X, WORKFLOW_NODE_TYPE, catalogEntry, defaultNodeConfig, edgeDefaults, nodeAccent, nodeCatalog, nodeSettings, suggestNodesFromScript, toWorkflowGraph, type WorkflowCanvasNode, type WorkflowNodeData } from "../workflow/editor";
import { NodeIssuesContext, nodeTypes } from "../workflow/WorkflowNode";
import { useWorkflowLibrary } from "../workflow/useWorkflowLibrary";
import { latestVersion, type SavedWorkflowVersion, type WorkflowSnapshot } from "../workflow/storage";
import { isWorkflowTemplate, templateEdges, templateNodes, type WorkflowTemplate } from "../workflow/templates";

const DEFAULT_TEMPLATE: WorkflowTemplate = "sample";

function cloneNodes(nodes: WorkflowCanvasNode[]): WorkflowCanvasNode[] {
  return nodes.map((node) => ({ ...node, position: { ...node.position }, data: { ...node.data, config: { ...node.data.config } } }));
}

function cloneEdges(edges: Edge[]): Edge[] {
  return edges.map((edge) => ({ ...edge }));
}

/**
 * The full-screen workflow designer. It is not wrapped in AppShell: the canvas
 * takes the whole window, with a slim top bar, a collapsible catalog, and a
 * bottom drawer instead of the permanent side panels the overview pages use.
 *
 * Remounted (via the `key` below) whenever the workflow or the requested saved
 * version changes, so every hook below can treat its first render as "load".
 */
export default function DesignerPage() {
  const { workflowId } = useParams();
  const [searchParams] = useSearchParams();
  if (!workflowId) return <Navigate to="/" replace />;
  const versionParam = searchParams.get("v");
  return <DesignerCanvas key={`${workflowId}:${versionParam ?? "latest"}`} workflowId={workflowId} versionParam={versionParam} />;
}

function DesignerCanvas({ workflowId, versionParam }: { workflowId: string; versionParam: string | null }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const library = useWorkflowLibrary();

  const existing = library.getWorkflow(workflowId);
  const startingVersion = useMemo((): SavedWorkflowVersion | null => {
    if (!existing) return null;
    if (versionParam) {
      const found = existing.versions.find((version) => String(version.version) === versionParam);
      if (found) return found;
    }
    return latestVersion(existing);
  }, [existing, versionParam]);

  const template: WorkflowTemplate = isWorkflowTemplate(searchParams.get("template")) ? (searchParams.get("template") as WorkflowTemplate) : DEFAULT_TEMPLATE;
  const seedNodes = useMemo(() => (startingVersion ? cloneNodes(startingVersion.nodes) : cloneNodes(templateNodes(template))), [startingVersion, template]);
  const seedEdges = useMemo(() => (startingVersion ? cloneEdges(startingVersion.edges) : cloneEdges(templateEdges(template))), [startingVersion, template]);

  const [nodes, setNodes, onNodesChange] = useNodesState<WorkflowCanvasNode>(seedNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(seedEdges);
  const [workflowName, setWorkflowName] = useState(startingVersion?.name ?? "My deployment workflow");
  const [workflowVersion, setWorkflowVersion] = useState(startingVersion?.version ?? 1);
  const [hasSavedVersion, setHasSavedVersion] = useState(startingVersion !== null);
  const [selectedNode, setSelectedNode] = useState<Node<WorkflowNodeData> | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const undoStack = useRef<WorkflowSnapshot[]>([]);
  const redoStack = useRef<WorkflowSnapshot[]>([]);
  const lastSnapshot = useRef<WorkflowSnapshot>({ nodes: seedNodes, edges: seedEdges });
  const skipHistoryCapture = useRef(false);
  const [notice, setNotice] = useState(startingVersion ? `Opened "${startingVersion.name}" version ${startingVersion.version}.` : "New workflow. Save it to keep a version in this browser.");
  const [isRunning, setIsRunning] = useState(false);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance<Node<WorkflowNodeData>, Edge> | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"issues" | "versions" | "log">("issues");
  const [aiOpen, setAiOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const currentSnapshot: WorkflowSnapshot = { nodes, edges };
    const currentKey = JSON.stringify(currentSnapshot);
    const previousKey = JSON.stringify(lastSnapshot.current);

    if (currentKey === previousKey) {
      if (skipHistoryCapture.current) skipHistoryCapture.current = false;
      return;
    }

    if (skipHistoryCapture.current) {
      skipHistoryCapture.current = false;
      lastSnapshot.current = currentSnapshot;
      setCanUndo(undoStack.current.length > 0);
      setCanRedo(redoStack.current.length > 0);
      return;
    }

    undoStack.current.push(lastSnapshot.current);
    if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = [];
    lastSnapshot.current = currentSnapshot;
    setCanUndo(undoStack.current.length > 0);
    setCanRedo(false);
  }, [nodes, edges]);

  function undoWorkflowChange() {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push({ nodes, edges });
    skipHistoryCapture.current = true;
    lastSnapshot.current = previous;
    setNodes(previous.nodes);
    setEdges(previous.edges);
    setSelectedNode(null);
    setSelectedEdgeId(null);
    setCanUndo(undoStack.current.length > 0);
    setCanRedo(true);
    setNotice("Undid the last workflow change.");
  }

  function redoWorkflowChange() {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push({ nodes, edges });
    skipHistoryCapture.current = true;
    lastSnapshot.current = next;
    setNodes(next.nodes);
    setEdges(next.edges);
    setSelectedNode(null);
    setSelectedEdgeId(null);
    setCanUndo(true);
    setCanRedo(redoStack.current.length > 0);
    setNotice("Redid the workflow change.");
  }

  const graphIssues = useMemo(
    () => findWorkflowIssues(toWorkflowGraph({ id: workflowId, name: workflowName, version: workflowVersion }, nodes, edges)),
    [nodes, edges, workflowId, workflowName, workflowVersion],
  );
  const graphErrors = useMemo(() => [...new Set(graphIssues.map((issue) => issue.message))], [graphIssues]);
  const issuesByNode = useMemo(() => {
    const byNode = new Map<string, string[]>();
    for (const issue of graphIssues) {
      if (issue.nodeId) byNode.set(issue.nodeId, [...(byNode.get(issue.nodeId) ?? []), issue.message]);
    }
    return byNode;
  }, [graphIssues]);

  const onConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target) {
      setNotice("A connection must have both a source and a target node.");
      return;
    }
    if (connection.source === connection.target) {
      setNotice("A node cannot connect to itself.");
      return;
    }
    if (edges.some((edge) => edge.source === connection.source && edge.target === connection.target)) {
      setNotice("That connection already exists.");
      return;
    }
    const sourceNode = nodes.find((node) => node.id === connection.source);
    const targetNode = nodes.find((node) => node.id === connection.target);
    if (!sourceNode || !targetNode) return;
    const limitProblem = checkNewConnection(
      { type: sourceNode.data.kind, outgoing: edges.filter((edge) => edge.source === sourceNode.id).length },
      { type: targetNode.data.kind, incoming: edges.filter((edge) => edge.target === targetNode.id).length },
    );
    if (limitProblem) {
      setNotice(limitProblem);
      return;
    }
    const adjacency = new Map<string, string[]>();
    for (const edge of edges) adjacency.set(edge.source, [...(adjacency.get(edge.source) ?? []), edge.target]);
    const stack = [connection.target];
    const visited = new Set<string>();
    while (stack.length) {
      const current = stack.pop()!;
      if (current === connection.source) {
        setNotice("That connection would create a cycle. Cycles are not supported in this MVP.");
        return;
      }
      if (visited.has(current)) continue;
      visited.add(current);
      stack.push(...(adjacency.get(current) ?? []));
    }
    setEdges((current) => addEdge({ ...connection, ...edgeDefaults }, current));
    setNotice("Connection added.");
  }, [nodes, edges, setEdges]);

  function createNode(kind: WorkflowNodeType, position?: { x: number; y: number }) {
    const definition = catalogEntry(kind);
    const id = `node-${kind}-${Date.now()}`;
    setNodes((current) => [...current, {
      id,
      type: WORKFLOW_NODE_TYPE,
      position: position ?? { x: (current.length % 4) * NODE_SPACING_X, y: 170 + Math.floor(current.length / 4) * 130 },
      data: {
        label: definition.label,
        kind: definition.kind,
        config: defaultNodeConfig(definition.kind),
        description: definition.kind === "deploy" ? "Simulate deployment; no cloud changes" : definition.description,
      },
    }]);
    setNotice(`Added ${definition.label}. Connect it to the workflow and configure it.`);
  }

  function handleCatalogDragStart(event: DragEvent<HTMLButtonElement>, kind: WorkflowNodeType) {
    event.dataTransfer.setData("application/cloudpilot-node", kind);
    event.dataTransfer.effectAllowed = "move";
  }

  function handleCanvasDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function handleCanvasDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const kind = event.dataTransfer.getData("application/cloudpilot-node");
    if (!isWorkflowNodeType(kind) || !reactFlowInstance) return;
    const position = reactFlowInstance.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    createNode(kind, position);
  }

  function deleteConnection(edgeId: string) {
    const target = edges.find((edge) => edge.id === edgeId);
    if (!target) return;
    setEdges((current) => current.filter((edge) => edge.id !== edgeId));
    setSelectedEdgeId(null);
    setNotice("Connection removed. Other nodes and connections were left unchanged.");
  }

  function deleteNode(nodeId: string) {
    const target = nodes.find((node) => node.id === nodeId);
    if (!target) return;
    setNodes((current) => current.filter((node) => node.id !== nodeId));
    setEdges((current) => current.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
    setSelectedNode((current) => (current?.id === nodeId ? null : current));
    setSelectedEdgeId(null);
    setNotice(`Deleted "${target.data.label}" and its connected edges. Review the remaining graph before running.`);
  }

  function removeImportedNodes() {
    const importedIds = new Set(nodes.filter((node) => node.data.importBatchId).map((node) => node.id));
    if (importedIds.size === 0) return;
    if (!window.confirm(`Remove all ${importedIds.size} nodes imported from deployment files? The original files will not be deleted.`)) return;
    setNodes((current) => current.filter((node) => !node.data.importBatchId));
    setEdges((current) => current.filter((edge) => !importedIds.has(edge.source) && !importedIds.has(edge.target)));
    setSelectedNode((current) => (current && importedIds.has(current.id) ? null : current));
    setNotice(`Removed ${importedIds.size} imported nodes and their connections. Original uploaded files were not changed.`);
  }

  function clearWorkflow() {
    if (!window.confirm("Clear the entire workflow canvas? This removes all nodes and connections from the current unsaved graph.")) return;
    setNodes([]);
    setEdges([]);
    setSelectedNode(null);
    setSelectedEdgeId(null);
    setNotice("Workflow cleared. Add nodes or import a deployment file to start again.");
  }

  function applyPrompt() {
    if (!prompt.trim()) {
      setNotice("Describe the workflow you want first.");
      return;
    }
    setNotice("AI workflow generation is the next milestone. For now, edit the graph or import a script for safe analysis.");
  }

  async function importScript(file?: File) {
    if (!file) return;
    const allowed = /\.(bat|cmd|ps1|yml|yaml|sh)$/i.test(file.name);
    if (!allowed) {
      setNotice("Unsupported file type. Choose a .bat, .cmd, .ps1, .sh, .yml, or .yaml file.");
      return;
    }
    if (file.size > 256_000) {
      setNotice("File is too large. The prototype accepts files up to 256 KB.");
      return;
    }

    const suggestions = suggestNodesFromScript(await file.text());

    if (suggestions.length === 0) {
      setNotice("No recognizable build, test, security, deployment, or health-check commands were found. Nothing was executed.");
      return;
    }

    const importBatchId = `import-batch-${Date.now()}`;
    const importY = nodes.reduce((lowest, node) => Math.max(lowest, node.position.y), 0) + 170;
    const importedNodes: Node<WorkflowNodeData>[] = suggestions.map((item, index) => ({
      id: `${importBatchId}-${index}`,
      type: WORKFLOW_NODE_TYPE,
      position: { x: index * NODE_SPACING_X, y: importY },
      data: {
        label: catalogEntry(item.kind).label,
        kind: item.kind,
        config: item.config,
        description: `Suggested from: ${item.line.slice(0, 100)}`,
        importBatchId,
      },
    }));
    const importedEdges: Edge[] = importedNodes.slice(1).map((node, index) => ({
      id: `${importBatchId}-edge-${index}`,
      source: importedNodes[index].id,
      target: node.id,
      ...edgeDefaults,
    }));
    setNodes((current) => [...current, ...importedNodes]);
    setEdges((current) => [...current, ...importedEdges]);
    window.setTimeout(() => void reactFlowInstance?.fitView({ padding: 0.12, maxZoom: 1, duration: 300 }), 50);
    setNotice(`Analyzed ${file.name}: suggested ${suggestions.length} nodes. The file was read as text only; it was not executed. Settings were pre-filled from the matching lines. The suggested chain is not connected yet: review every suggestion, then connect it into your workflow.`);
  }

  function saveWorkflow() {
    const current = library.getWorkflow(workflowId);
    const nextVersion = (current ? latestVersion(current)?.version ?? 0 : 0) + 1;
    const snapshot: SavedWorkflowVersion = {
      workflowId,
      name: workflowName.trim() || "Untitled workflow",
      version: nextVersion,
      savedAt: new Date().toISOString(),
      nodes: cloneNodes(nodes),
      edges: cloneEdges(edges),
    };
    if (!library.saveVersion(workflowId, snapshot)) {
      setNotice("Could not save this workflow in browser storage. Check available storage space or browser privacy settings.");
      return;
    }
    setWorkflowName(snapshot.name);
    setWorkflowVersion(nextVersion);
    setHasSavedVersion(true);
    setNotice(`Saved "${snapshot.name}" as version ${nextVersion}. This is a local browser save; no cloud commands were executed.`);
  }

  function runMock() {
    if (graphErrors.length > 0) {
      setNotice(`Cannot simulate yet: ${graphErrors[0]}`);
      setDrawerOpen(true);
      setDrawerTab("issues");
      return;
    }
    setIsRunning(true);
    setNotice("Mock run complete: workflow graph passed basic validation. No commands were run and no cloud resources were changed.");
    window.setTimeout(() => setIsRunning(false), 500);
  }

  function goBack() {
    navigate(hasSavedVersion ? `/workflows/${workflowId}` : "/");
  }

  function openDrawer(tab: "issues" | "versions" | "log") {
    setDrawerTab(tab);
    setDrawerOpen(true);
  }

  const hasImportedNodes = nodes.some((node) => node.data.importBatchId);
  const workflowVersions = (library.getWorkflow(workflowId)?.versions ?? []).slice().sort((a, b) => b.version - a.version);

  return (
    <main className="designer-shell">
      <header className="designer-topbar">
        <button type="button" className="icon-button" onClick={goBack} title="Back" aria-label="Back"><ArrowLeft size={17} /></button>
        <input className="designer-name-input" maxLength={MAX_WORKFLOW_NAME_LENGTH} value={workflowName} onChange={(event) => setWorkflowName(event.target.value)} aria-label="Workflow name" />
        <span className="version-pill">v{workflowVersion}{!hasSavedVersion ? " · unsaved" : ""}</span>
        <span className="designer-topbar-spacer" />
        <div className="toolbar-group">
          <button type="button" className="button button-secondary button-icon" onClick={undoWorkflowChange} disabled={!canUndo} title="Undo" aria-label="Undo"><Undo2 size={15} /></button>
          <button type="button" className="button button-secondary button-icon" onClick={redoWorkflowChange} disabled={!canRedo} title="Redo" aria-label="Redo"><Redo2 size={15} /></button>
        </div>
        <button type="button" className="button button-secondary button-compact" onClick={runMock} disabled={isRunning || graphErrors.length > 0} title={graphErrors.length ? "Fix validation issues before running" : "Validate workflow graph (mock only)"}>
          <Play size={14} /> {isRunning ? "Running…" : "Run mock"}
        </button>
        <button type="button" className="button button-primary button-compact" onClick={saveWorkflow}>Save</button>
      </header>

      <div className="designer-body">
        <aside className={sidebarCollapsed ? "designer-sidebar is-collapsed" : "designer-sidebar"}>
          <button type="button" className="sidebar-collapse-toggle" onClick={() => setSidebarCollapsed((value) => !value)} aria-label={sidebarCollapsed ? "Expand catalog" : "Collapse catalog"}>
            {sidebarCollapsed ? "»" : "«"}
          </button>
          <button type="button" className="nav-item" onClick={() => fileInput.current?.click()} title="Import deployment file">
            <FileUp size={17} /> {!sidebarCollapsed && "Import file"}
          </button>
          <input ref={fileInput} type="file" accept=".bat,.cmd,.ps1,.sh,.yml,.yaml" hidden onChange={(event) => { void importScript(event.target.files?.[0]); event.currentTarget.value = ""; }} />
          {!sidebarCollapsed && <div className="sidebar-label node-label">NODE CATALOG</div>}
          {nodeCatalog.map((item) => (
            <button key={item.kind} type="button" className="catalog-item" draggable onDragStart={(event) => handleCatalogDragStart(event, item.kind)} onClick={() => createNode(item.kind)} title={`Drag ${item.label} onto the canvas, or click to add it`}>
              <span className={`catalog-icon ${item.iconClass}`}>{item.icon}</span>
              {!sidebarCollapsed && <span><b>{item.label}</b><small>{item.description}</small></span>}
            </button>
          ))}
        </aside>

        <div className="designer-canvas-area">
          {(selectedEdgeId || hasImportedNodes) && (
            <div className="designer-context-bar">
              {selectedEdgeId && edges.some((edge) => edge.id === selectedEdgeId) && (
                <button type="button" className="button button-danger button-compact" onClick={() => deleteConnection(selectedEdgeId)}><Trash2 size={13} /> Delete connection</button>
              )}
              {hasImportedNodes && (
                <button type="button" className="button button-secondary button-compact" onClick={removeImportedNodes}><Trash2 size={13} /> Remove suggested</button>
              )}
            </div>
          )}

          <div className="flow-canvas designer-flow-canvas" onDragOver={handleCanvasDragOver} onDrop={handleCanvasDrop}>
            <NodeIssuesContext.Provider value={issuesByNode}>
              <ReactFlow<Node<WorkflowNodeData>, Edge>
                onInit={setReactFlowInstance}
                nodeTypes={nodeTypes}
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                connectionLineType={ConnectionLineType.SmoothStep}
                connectionLineStyle={{ stroke: "#6978ed", strokeWidth: 2.5 }}
                defaultEdgeOptions={edgeDefaults}
                onNodeClick={(_, node) => { setSelectedNode(node as Node<WorkflowNodeData>); setSelectedEdgeId(null); }}
                onEdgeClick={(_, edge) => { setSelectedEdgeId(edge.id); setSelectedNode(null); }}
                onPaneClick={() => { setSelectedNode(null); setSelectedEdgeId(null); }}
                deleteKeyCode={["Backspace", "Delete"]}
                fitView
                fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
                minZoom={0.2}
                maxZoom={1.5}
              >
                <Background gap={20} size={1} color="#dfe5ee" />
                <Controls position="bottom-left" />
                <MiniMap<WorkflowCanvasNode> position="bottom-right" pannable zoomable style={{ width: 150, height: 96 }} nodeColor={(node) => nodeAccent[node.data.kind]} nodeStrokeWidth={0} nodeBorderRadius={8} maskColor="rgba(232, 236, 246, 0.6)" />
              </ReactFlow>
            </NodeIssuesContext.Provider>

            <button type="button" className="designer-ai-button" onClick={() => setAiOpen((value) => !value)} aria-expanded={aiOpen} aria-label="Ask AI to draft a workflow">
              <Bot size={18} />
            </button>
            {aiOpen && (
              <form className="designer-ai-popover" onSubmit={(event) => { event.preventDefault(); applyPrompt(); }}>
                <button type="button" className="inspector-close" onClick={() => setAiOpen(false)} aria-label="Close"><X size={14} /></button>
                <label htmlFor="workflow-prompt">Tell CloudPilot what you want to deploy</label>
                <input id="workflow-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="e.g. Build my Node app, run tests, scan it, then deploy…" />
                <small>AI generation is planned next. No AI-generated commands are executed.</small>
                <button type="submit" className="button button-primary button-compact">Draft flow</button>
              </form>
            )}

            {selectedNode && (
              <div className="node-inspector">
                <button className="inspector-close" onClick={() => setSelectedNode(null)} aria-label="Close node inspector"><X size={15} /></button>
                <div className="eyebrow">NODE SETTINGS</div>
                <h3>{selectedNode.data.label}</h3>
                <p>{selectedNode.data.description}</p>
                <label htmlFor="node-label">Display name</label>
                <input
                  id="node-label"
                  maxLength={MAX_NODE_LABEL_LENGTH}
                  value={selectedNode.data.label}
                  onChange={(event) => {
                    const label = event.target.value;
                    setNodes((current) => current.map((node) => (node.id === selectedNode.id ? { ...node, data: { ...node.data, label } } : node)));
                    setSelectedNode((current) => (current ? { ...current, data: { ...current.data, label } } : current));
                  }}
                />
                <div className="settings-divider" />
                <div className="settings-section-title">NODE CONFIGURATION</div>
                {nodeSettings[selectedNode.data.kind].map((field) => (
                  <div className="setting-field" key={field.key}>
                    <label htmlFor={`setting-${selectedNode.id}-${field.key}`}>{field.label}</label>
                    <small>{field.description}</small>
                    {field.input === "checkbox" ? (
                      <label className="setting-checkbox">
                        <input
                          id={`setting-${selectedNode.id}-${field.key}`}
                          type="checkbox"
                          checked={Boolean(selectedNode.data.config[field.key])}
                          onChange={(event) => {
                            const config = { ...selectedNode.data.config, [field.key]: event.target.checked };
                            setNodes((current) => current.map((node) => (node.id === selectedNode.id ? { ...node, data: { ...node.data, config } } : node)));
                            setSelectedNode((current) => (current ? { ...current, data: { ...current.data, config } } : current));
                          }}
                        /> Enabled
                      </label>
                    ) : field.input === "select" ? (
                      <select
                        id={`setting-${selectedNode.id}-${field.key}`}
                        value={String(selectedNode.data.config[field.key] ?? "")}
                        onChange={(event) => {
                          const config = { ...selectedNode.data.config, [field.key]: event.target.value };
                          setNodes((current) => current.map((node) => (node.id === selectedNode.id ? { ...node, data: { ...node.data, config } } : node)));
                          setSelectedNode((current) => (current ? { ...current, data: { ...current.data, config } } : current));
                        }}
                      >
                        {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    ) : field.input === "textarea" ? (
                      <textarea
                        id={`setting-${selectedNode.id}-${field.key}`}
                        rows={3}
                        value={String(selectedNode.data.config[field.key] ?? "")}
                        onChange={(event) => {
                          const config = { ...selectedNode.data.config, [field.key]: event.target.value };
                          setNodes((current) => current.map((node) => (node.id === selectedNode.id ? { ...node, data: { ...node.data, config } } : node)));
                          setSelectedNode((current) => (current ? { ...current, data: { ...current.data, config } } : current));
                        }}
                      />
                    ) : (
                      <input
                        id={`setting-${selectedNode.id}-${field.key}`}
                        value={String(selectedNode.data.config[field.key] ?? "")}
                        onChange={(event) => {
                          const config = { ...selectedNode.data.config, [field.key]: event.target.value };
                          setNodes((current) => current.map((node) => (node.id === selectedNode.id ? { ...node, data: { ...node.data, config } } : node)));
                          setSelectedNode((current) => (current ? { ...current, data: { ...current.data, config } } : current));
                        }}
                      />
                    )}
                  </div>
                ))}
                <button className="button button-danger delete-node-button" onClick={() => deleteNode(selectedNode.id)}><Trash2 size={14} /> Delete node</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <footer className={drawerOpen ? "designer-drawer is-open" : "designer-drawer"}>
        <div className="designer-drawer-bar">
          <button type="button" className="designer-drawer-segment" onClick={() => (drawerOpen && drawerTab === "issues" ? setDrawerOpen(false) : openDrawer("issues"))}>
            {graphErrors.length > 0
              ? <span className="issue-count"><AlertTriangle size={12} /> {graphErrors.length} issue{graphErrors.length === 1 ? "" : "s"}</span>
              : <span className="success-count"><CheckCircle2 size={12} /> No issues</span>}
          </button>
          <button type="button" className="designer-drawer-segment designer-drawer-log" onClick={() => (drawerOpen && drawerTab === "log" ? setDrawerOpen(false) : openDrawer("log"))}>{notice}</button>
          <button type="button" className="designer-drawer-segment" onClick={() => (drawerOpen && drawerTab === "versions" ? setDrawerOpen(false) : openDrawer("versions"))}>
            <History size={13} /> {workflowVersions.length} saved version{workflowVersions.length === 1 ? "" : "s"}
          </button>
          <button type="button" className="icon-button designer-drawer-toggle" onClick={() => setDrawerOpen((value) => !value)} aria-label={drawerOpen ? "Collapse" : "Expand"}>
            <ChevronUp size={15} style={{ transform: drawerOpen ? "rotate(180deg)" : undefined }} />
          </button>
        </div>
        {drawerOpen && (
          <div className="designer-drawer-panel">
            {drawerTab === "issues" && (
              graphErrors.length === 0
                ? <p className="status-message"><CheckCircle2 size={15} /> Workflow passed validation. Run mock checks the graph only; it does not run shell commands or provision infrastructure.</p>
                : graphErrors.map((error) => <p className="validation-error" key={error}>{error}</p>)
            )}
            {drawerTab === "log" && <p className="status-message"><CheckCircle2 size={15} /> {notice}</p>}
            {drawerTab === "versions" && (
              <div className="designer-versions-panel">
                {workflowVersions.length === 0
                  ? <p className="status-message">No saved versions yet. Save to create version 1.</p>
                  : (
                    <ul className="details-versions">
                      {workflowVersions.map((version) => (
                        <li key={version.version}>
                          <span>v{version.version}</span>
                          <span className="details-version-date">{new Date(version.savedAt).toLocaleString()}</span>
                          <button type="button" className="button button-secondary button-compact" onClick={() => navigate(`/workflows/${workflowId}/design?v=${version.version}`)}>Open</button>
                        </li>
                      ))}
                    </ul>
                  )}
                {nodes.length > 0 && <button type="button" className="button button-secondary button-compact" onClick={clearWorkflow}><X size={13} /> Clear canvas</button>}
              </div>
            )}
          </div>
        )}
      </footer>
    </main>
  );
}
