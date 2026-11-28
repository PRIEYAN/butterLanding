import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'butterDB — storage that stays yours',
  description: 'Self-hosted S3-compatible object storage backed by your own Telegram account.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
