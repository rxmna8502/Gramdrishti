/*
 * Purpose: Provides the dedicated civic sign-in route.
 * Why it exists: Public content and protected workspace authentication must remain visibly separate.
 * Architecture fit: Reuses the existing portal authentication adapter without changing backend contracts.
 */
import WebPortalSprintOnePage from '../page';

export default function SignInPage() {
  return <WebPortalSprintOnePage initialExperience="signin" />;
}
