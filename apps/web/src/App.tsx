import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import OverviewPage from "./pages/OverviewPage";
import WorkflowDetailsPage from "./pages/WorkflowDetailsPage";
import InfrastructurePage from "./pages/InfrastructurePage";
import DesignerPage from "./pages/DesignerPage";

/**
 * Route map:
 *  /                          overview (inside the persistent app shell)
 *  /infrastructure            placeholder for the Phase 3 infrastructure canvas
 *  /workflows/:workflowId     read-only workflow details
 *  /workflows/:workflowId/design  full-screen canvas; deliberately outside AppShell
 *
 * A static host serving the production build needs an SPA fallback (any unknown
 * path serves index.html) for these routes to work on a hard refresh or a shared link.
 */
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AppShell><OverviewPage /></AppShell>} />
        <Route path="/infrastructure" element={<AppShell><InfrastructurePage /></AppShell>} />
        <Route path="/workflows/:workflowId" element={<AppShell><WorkflowDetailsPage /></AppShell>} />
        <Route path="/workflows/:workflowId/design" element={<DesignerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
