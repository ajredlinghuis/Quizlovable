import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { Sparkles, Zap, Trophy, Brain } from "lucide-react";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && session) navigate({ to: "/dashboard" });
  }, [session, loading, navigate]);

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Decorative blobs */}
      <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-aurora blur-3xl opacity-40 animate-float" />
      <div className="pointer-events-none absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-aurora blur-3xl opacity-30 animate-float" style={{ animationDelay: "2s" }} />
      <div className="absolute inset-0 grid-bg opacity-30" />

      <div className="relative mx-auto max-w-5xl px-6 py-20">
        <div className="flex items-center gap-2 font-display font-bold">
          <Sparkles className="h-5 w-5 text-aurora" />
          <span className="text-aurora text-lg">QuizMaster</span>
          <span className="font-mono text-xs text-muted-foreground">v1.0</span>
        </div>

        <div className="mt-24 max-w-3xl">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-cyan">South African · CAPS Aligned</p>
          <h1 className="mt-4 text-5xl sm:text-7xl font-display font-bold leading-[1.05]">
            Level up your <span className="text-aurora">marks.</span>
            <br />
            One MCQ at a time.
          </h1>
          <p className="mt-6 text-lg text-muted-foreground max-w-xl">
            Pick your grade, term and subject. We'll spin up fresh, CAPS-aligned multiple-choice quizzes
            with instant feedback — and a little glow.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link
              to="/login"
              className="rounded-full bg-aurora px-6 py-3 text-sm font-semibold text-primary-foreground shadow-glow hover:scale-[1.02] transition-transform"
            >
              Start practising →
            </Link>
            <Link
              to="/login"
              search={{ mode: "signup" } as never}
              className="rounded-full glass px-6 py-3 text-sm font-semibold"
            >
              Create an account
            </Link>
          </div>
        </div>

        <div className="mt-28 grid gap-4 sm:grid-cols-3">
          {[
            { icon: Brain, title: "Smart questions", body: "Fresh, unique MCQs — no two quizzes feel the same." },
            { icon: Zap, title: "Instant feedback", body: "Wrong answers glow red. Correct ones shine green. With explanations." },
            { icon: Trophy, title: "Track progress", body: "See your scores per subject and watch your average climb." },
          ].map((c) => (
            <div key={c.title} className="glass rounded-3xl p-6">
              <c.icon className="h-6 w-6 text-cyan" />
              <h3 className="mt-3 font-display font-bold text-lg">{c.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{c.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
