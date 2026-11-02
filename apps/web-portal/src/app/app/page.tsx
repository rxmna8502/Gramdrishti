/*
 * Purpose: Provides the protected role-aware workspace route.
 * Why it exists: Authenticated users require a hard-gated application entry point separate from public content.
 * Architecture fit: Reuses the existing portal workflows while deriving presentation from backend RBAC claims.
 */
import WebPortalSprintOnePage from '../page';

export default function ProtectedWorkspacePage() {
  return <WebPortalSprintOnePage initialExperience="workspace" />;
}
