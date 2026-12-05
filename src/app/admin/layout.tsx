import type {Metadata, Viewport} from 'next';
import '@fontsource-variable/bricolage-grotesque';
import '../globals.css';

export const metadata: Metadata = {
  title: 'Back-office · Muévete por Andalucía',
  robots: {index: false, follow: false, nocache: true}
};
export const viewport: Viewport = {width: 'device-width', initialScale: 1};

export default function AdminRootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="es">
      <body className="min-h-dvh bg-paper text-ink">{children}</body>
    </html>
  );
}
