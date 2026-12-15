export const metadata = {
  title: 'SELENE · Genesis Lab',
  description: '64 trading genomes compete on live Solana memecoins. The fittest one trades, and every mistake rewrites a gene.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/eclipse.svg" />
        <script src="/appearance.js" />
        <script defer src="/filament.js" />
        <script defer src="/neuro.js" />
        <link rel="stylesheet" href="/finish.css" />
        <link rel="stylesheet" href="/selene.css" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          media="(min-width: 1px)" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@200..700&family=Onest:wght@400;500;600&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
