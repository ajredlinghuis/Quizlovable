import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>) => ({
    mode: (s.mode as string) === "signup" ? "signup" : "login",
  }),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const { signIn, signUp, session, loading } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">(search.mode as "login" | "signup");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && session) navigate({ to: "/dashboard" });
  }, [session, loading, navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const schema = z.object({
        username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/, "Letters, numbers, _ . - only"),
        password: z.string().min(6).max(72),
      });
      const parsed = schema.parse({ username, password });
      if (mode === "signup") {
        await signUp(parsed.username, parsed.password);
        toast.success("Account created!");
      } else {
        await signIn(parsed.username, parsed.password);
        toast.success("Welcome back!");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center px-4 overflow-hidden">
      <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-aurora blur-3xl opacity-40 animate-float" />
      <div className="pointer-events-none absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-aurora blur-3xl opacity-30 animate-float" style={{ animationDelay: "2s" }} />
      <div className="absolute inset-0 grid-bg opacity-30" />

      <div className="relative w-full max-w-md glass rounded-3xl p-8 shadow-glow">
        <div className="flex items-center gap-2 font-display font-bold">
          <Sparkles className="h-5 w-5 text-aurora" />
          <span className="text-aurora text-lg">QuizMaster</span>
        </div>
        <h1 className="mt-6 text-3xl font-display font-bold">
          {mode === "signup" ? "Make your account" : "Welcome back"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "signup" ? "Pick a unique username — no email needed." : "Sign in with your username."}
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. thabo_2026"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={busy} className="w-full bg-aurora text-primary-foreground hover:opacity-90 shadow-glow">
            {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
          </Button>
        </form>

        <button
          onClick={() => setMode(mode === "signup" ? "login" : "signup")}
          className="mt-6 text-sm text-muted-foreground hover:text-foreground w-full text-center"
        >
          {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
        </button>
      </div>
    </div>
  );
}
