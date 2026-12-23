import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces/full.css";
import "./style.css";
export const metadata = { title: "Twiggy Genie • Your food companion" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
