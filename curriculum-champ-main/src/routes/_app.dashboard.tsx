import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { GRADES, TERMS, SUBJECTS, FREE_ATTEMPTS_PER_SUBJECT } from "@/data/curriculum";
import { getStats, upgradeSubject, checkAccess } from "@/lib/quiz.functions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Lock, Zap, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { username } = useAuth();
  const navigate = useNavigate();
  const [grade, setGrade] = useState<number>(10);
  const [term, setTerm] = useState<number>(1);
  const [upgradeFor, setUpgradeFor] = useState<string | null>(null);

  const fetchStats = useServerFn(getStats);
  const callCheckAccess = useServerFn(checkAccess);
  const callUpgrade = useServerFn(upgradeSubject);

  const statsQ = useQuery({ queryKey: ["stats"], queryFn: () => fetchStats() });

  const startMut = useMutation({
    mutationFn: async (subject: string) => {
      const access = await callCheckAccess({ data: { subject } });
      if (!access.canStart) {
        setUpgradeFor(subject);
        throw new Error("UPGRADE");
      }
      return subject;
    },
    onSuccess: (subject) => {
      navigate({ to: "/quiz", search: { subject, grade, term } });
    },
    onError: (e) => {
      if ((e as Error).message !== "UPGRADE") toast.error((e as Error).message);
    },
  });

  const upgradeMut = useMutation({
    mutationFn: (subject: string) => callUpgrade({ data: { subject } }),
    onSuccess: (_d, subject) => {
      toast.success("Subject unlocked! 🎉");
      setUpgradeFor(null);
      statsQ.refetch();
      navigate({ to: "/quiz", search: { subject, grade, term } });
    },
  });

  const stats = statsQ.data;
  const visibleSubjects = SUBJECTS.filter((s) => s.grades.includes(grade));
  const isUnlocked = (s: string) => stats?.unlockedSubjects.includes(s);
  const attemptsForSubject = (s: string) =>
    stats?.attempts.filter((a) => a.subject === s).length ?? 0;
  const avgForSubject = (s: string) =>
    stats?.bySubject.find((b) => b.subject === s)?.avg ?? null;

  return (
    <div className="space-y-8">
      <section>
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-cyan">Hi {username} 👋</p>
        <h1 className="mt-2 text-4xl sm:text-5xl font-display font-bold">
          Pick your <span className="text-aurora">vibe.</span>
        </h1>
        <p className="mt-2 text-muted-foreground">Choose grade and term, then tap a subject to start a 10-question MCQ.</p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Picker label="Grade" value={grade} options={GRADES as unknown as number[]} onChange={setGrade} formatter={(g) => `Grade ${g}`} />
        <Picker label="Term" value={term} options={TERMS as unknown as number[]} onChange={setTerm} formatter={(t) => `Term ${t}`} />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleSubjects.map((s) => {
          const unlocked = isUnlocked(s.id);
          const attempts = attemptsForSubject(s.id);
          const avg = avgForSubject(s.id);
          const freeUsed = attempts >= FREE_ATTEMPTS_PER_SUBJECT && !unlocked;
          return (
            <button
              key={s.id}
              onClick={() => startMut.mutate(s.id)}
              disabled={startMut.isPending}
              className="group relative text-left glass rounded-3xl p-6 hover:scale-[1.02] transition-transform overflow-hidden"
            >
              <div className="absolute -top-12 -right-12 h-32 w-32 rounded-full bg-aurora opacity-0 group-hover:opacity-30 blur-2xl transition-opacity" />
              <div className="flex items-start justify-between">
                <span className="text-4xl">{s.emoji}</span>
                {unlocked ? (
                  <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-1 rounded-full bg-mint/20 text-mint border border-mint/30">
                    Unlocked
                  </span>
                ) : freeUsed ? (
                  <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-1 rounded-full bg-lilac/20 text-lilac border border-lilac/30 flex items-center gap-1">
                    <Lock className="h-3 w-3" /> Upgrade
                  </span>
                ) : (
                  <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-1 rounded-full bg-cyan/20 text-cyan border border-cyan/30">
                    Free
                  </span>
                )}
              </div>
              <h3 className="mt-4 font-display font-bold text-xl">{s.name}</h3>
              <p className="text-sm text-muted-foreground">{s.blurb}</p>
              <div className="mt-4 flex items-center justify-between font-mono text-xs text-muted-foreground">
                <span>{attempts} attempt{attempts === 1 ? "" : "s"}</span>
                <span>{avg !== null ? `${avg}% avg` : "—"}</span>
              </div>
            </button>
          );
        })}
      </section>

      <Dialog open={!!upgradeFor} onOpenChange={(o) => !o && setUpgradeFor(null)}>
        <DialogContent className="glass border-border/50">
          <DialogHeader>
            <div className="mx-auto h-12 w-12 rounded-full bg-aurora flex items-center justify-center shadow-glow">
              <Zap className="h-6 w-6 text-primary-foreground" />
            </div>
            <DialogTitle className="text-center text-2xl font-display">Unlock unlimited MCQs</DialogTitle>
            <DialogDescription className="text-center">
              You've used your free quiz for{" "}
              <span className="text-foreground font-semibold">
                {SUBJECTS.find((s) => s.id === upgradeFor)?.name}
              </span>
              . Upgrade for unlimited fresh quizzes in this subject.
            </DialogDescription>
          </DialogHeader>
          <div className="my-2 rounded-2xl glass p-5 text-center">
            <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Pro Pass</div>
            <div className="mt-1 text-4xl font-display font-bold text-aurora">R29</div>
            <div className="text-xs text-muted-foreground">one-time · per subject</div>
            <ul className="mt-4 space-y-1 text-sm text-left">
              <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-cyan" /> Unlimited fresh MCQs</li>
              <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-cyan" /> No repeated questions</li>
              <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-cyan" /> All grades & terms</li>
            </ul>
          </div>
          <DialogFooter className="sm:justify-center">
            <Button variant="ghost" onClick={() => setUpgradeFor(null)}>Maybe later</Button>
            <Button
              className="bg-aurora text-primary-foreground shadow-glow"
              disabled={upgradeMut.isPending}
              onClick={() => upgradeFor && upgradeMut.mutate(upgradeFor)}
            >
              {upgradeMut.isPending ? "Unlocking…" : "Unlock now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Picker<T extends number>({
  label,
  value,
  options,
  onChange,
  formatter,
}: {
  label: string;
  value: T;
  options: T[];
  onChange: (v: T) => void;
  formatter: (v: T) => string;
}) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onChange(o)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
              value === o
                ? "bg-aurora text-primary-foreground shadow-glow"
                : "glass hover:bg-foreground/5"
            }`}
          >
            {formatter(o)}
          </button>
        ))}
      </div>
    </div>
  );
}
