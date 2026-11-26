import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'GramDristi — Security & Platform Activity Audit Portal',
  description:
    'Authenticated security and user activity monitoring portal for tracking sign-ins, password changes, sessions, and audit logs.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
