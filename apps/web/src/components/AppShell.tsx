import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { Cloud, Layers3, ShieldCheck, Workflow } from "lucide-react";

/**
 * The persistent frame around every page except the full-screen designer:
 * brand bar, section navigation and the safety reminder. The designer
 * deliberately does not use this shell, so its canvas can use the whole window.
 */
export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#/" aria-label="CloudPilot home">
          <span className="brand-mark"><Cloud size={20} /></span>
          <span>cloudpilot<span className="brand-ai">.ai</span></span>
        </a>
        <div className="topbar-center"><span className="status-dot" /> Local workspace</div>
        <div className="topbar-actions"><span className="safe-pill"><ShieldCheck size={14} /> Safe mode</span></div>
      </header>

      <section className="workspace">
        <aside className="sidebar">
          <div className="sidebar-label">WORKSPACE</div>
          <NavLink to="/" end className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
            <Workflow size={17} /> Workflows
          </NavLink>
          <NavLink to="/infrastructure" className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
            <Layers3 size={17} /> Infrastructure
          </NavLink>
          <div className="sidebar-bottom"><ShieldCheck size={16} /><span><b>Safety first</b><small>Nothing here runs real commands or touches the cloud yet.</small></span></div>
        </aside>

        <section className="main-panel">
          {children}
        </section>
      </section>
    </main>
  );
}
