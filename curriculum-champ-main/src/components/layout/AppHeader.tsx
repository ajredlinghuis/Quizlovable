import { Link, useRouter } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Sparkles, LogOut } from "lucide-react";

export function AppHeader() {
  const { username, signOut } = useAuth();
  const router = useRouter();

  return (
    <header className="sticky top-0 z-40 glass border-b border-border/40">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/dashboard" className="flex items-center gap-2 font-display font-bold tracking-tight">
          <Sparkles className="h-5 w-5 text-aurora" />
          <span className="text-aurora text-lg">QuizMaster</span>
          <span className="text-xs font-mono text-muted-foreground hidden sm:inline">/CAPS</span>
        </Link>
        <nav className="flex items-center gap-2">
          <Link
            to="/dashboard"
            activeProps={{ className: "text-foreground" }}
            inactiveProps={{ className: "text-muted-foreground" }}
            className="text-sm px-3 py-1.5 rounded-full hover:text-foreground transition-colors"
          >
            Subjects
          </Link>
          <Link
            to="/progress"
            activeProps={{ className: "text-foreground" }}
            inactiveProps={{ className: "text-muted-foreground" }}
            className="text-sm px-3 py-1.5 rounded-full hover:text-foreground transition-colors"
          >
            Progress
          </Link>
          <div className="hidden sm:flex items-center gap-2 ml-2 px-3 py-1.5 rounded-full glass">
            <span className="h-2 w-2 rounded-full bg-mint shadow-glow" />
            <span className="text-sm font-mono">{username}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await signOut();
              router.navigate({ to: "/login" });
            }}
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </nav>
      </div>
    </header>
  );
}
