import "./globals.css";

export const metadata = {
  title: "NexoraMeet — Your AI. Your Team. Your Rules.",
  description: "A private multi-agent AI council platform. One Owner, a team of AI agents, real meetings, tasks and shared memory.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased min-h-screen bg-base text-ink">{children}</body>
    </html>
  );
}
