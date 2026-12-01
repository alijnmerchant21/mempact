import { Shell } from "@/components/shell";

// The console loads the signed-in person in the browser (demo sign-in uses a
// local token), so its pages can't be prerendered as instant. Revisit when real
// auth moves the session into cookies.
export const instant = false;

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}
