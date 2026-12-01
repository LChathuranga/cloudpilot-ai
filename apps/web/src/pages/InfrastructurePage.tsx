import { Layers3 } from "lucide-react";

/**
 * Infrastructure design is Phase 3 of the roadmap (see docs/architecture/high-level-design.md).
 * This placeholder exists so the navigation and overview reflect the real product shape
 * now, without pretending the visual infrastructure canvas already works.
 */
export default function InfrastructurePage() {
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">WORKSPACE <span>•</span> INFRASTRUCTURE</div>
          <h1>Infrastructure</h1>
          <p>Design cloud resources visually and generate Terraform/OpenTofu from them.</p>
        </div>
      </div>
      <div className="empty-state">
        <div className="empty-state-icon"><Layers3 size={28} /></div>
        <h2>Coming later</h2>
        <p>
          The infrastructure canvas is planned for a later phase, after the CI/CD workflow designer is stable.
          A workflow step will be able to reference an infrastructure design once this exists, but nothing here
          will provision real cloud resources until that work is reviewed separately.
        </p>
      </div>
    </>
  );
}
