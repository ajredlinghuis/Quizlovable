import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getStats, getImprovementReport } from "@/lib/quiz.functions";
import { getSubject, SUBJECTS } from "@/data/curriculum";
import { Trophy, Target, BarChart3, Lightbulb, Loader2, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/progress")({
  component: ProgressPage,
});

function ProgressPage() {
  const fetchStats = useServerFn(getStats);
  const fetchReport = useServerFn(getImprovementReport);
  const { data, isLoading } = useQuery({ queryKey: ["stats"], queryFn: () => fetchStats() });

  const reportMut = useMutation({
    mutationFn: () => fetchReport(),
    onError: (e) => toast.error((e as Error).message),
  });

  const weakSubjects = (data?.bySubject ?? []).filter((s) => s.avg < 60);

  if (isLoading || !data) {
    return <div className="font-mono text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-cyan">Your stats</p>
        <h1 className="mt-2 text-4xl sm:text-5xl font-display font-bold">
          Progress <span className="text-aurora">report.</span>
        </h1>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <Stat icon={<Trophy className="h-5 w-5 text-cyan" />} label="MCQs completed" value={String(data.total)} />
        <Stat icon={<Target className="h-5 w-5 text-mint" />} label="Overall average" value={`${data.overallAvg}%`} />
        <Stat icon={<BarChart3 className="h-5 w-5 text-lilac" />} label="Subjects practised" value={String(data.bySubject.length)} />
      </section>

      <section className="glass rounded-3xl p-6">
        <h2 className="font-display font-bold text-xl">By subject</h2>
        {data.bySubject.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No quizzes yet. Go take one!</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {data.bySubject.map((row) => {
              const meta = getSubject(row.subject) ?? SUBJECTS[0];
              return (
                <li key={row.subject} className="flex items-center gap-4">
                  <span className="text-2xl">{meta.emoji}</span>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{meta.name}</span>
                      <span className="font-mono text-sm text-aurora font-bold">{row.avg}%</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-foreground/10 overflow-hidden">
                      <div className="h-full bg-aurora" style={{ width: `${Math.min(100, row.avg)}%` }} />
                    </div>
                    <div className="mt-1 font-mono text-xs text-muted-foreground">
                      {row.count} attempt{row.count === 1 ? "" : "s"}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {weakSubjects.length > 0 && (
        <section className="glass rounded-3xl p-6 border border-lilac/30">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-lilac" />
              <h2 className="font-display font-bold text-xl">Improvement report</h2>
            </div>
            <Button
              size="sm"
              onClick={() => reportMut.mutate()}
              disabled={reportMut.isPending}
              className="bg-aurora text-primary-foreground shadow-glow"
            >
              {reportMut.isPending ? (
                <><Loader2 className="h-4 w-4 mr-1 animate-spin" /> Building…</>
              ) : reportMut.data ? (
                <><TrendingUp className="h-4 w-4 mr-1" /> Refresh tips</>
              ) : (
                <><TrendingUp className="h-4 w-4 mr-1" /> Get study tips</>
              )}
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            These subjects are below 60%. Get a personalised plan to lift your marks.
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {weakSubjects.map((s) => {
              const meta = getSubject(s.subject);
              return (
                <li key={s.subject} className="font-mono text-xs px-3 py-1 rounded-full bg-lilac/15 text-lilac border border-lilac/30">
                  {meta?.emoji} {meta?.name} · {s.avg}%
                </li>
              );
            })}
          </ul>

          {reportMut.data && reportMut.data.reports.length > 0 && (
            <div className="mt-5 space-y-4">
              {reportMut.data.reports.map((r) => (
                <div key={r.subject} className="rounded-2xl border border-border/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold">
                      {getSubject(r.subject)?.emoji} {r.subjectName}
                    </h3>
                    <span className="font-mono text-xs text-lilac">{r.avg}% avg</span>
                  </div>
                  {r.weakTopics.length > 0 && (
                    <div className="mt-1 font-mono text-xs text-muted-foreground">
                      Weak topics: {r.weakTopics.join(", ")}
                    </div>
                  )}
                  <div className="mt-3 prose prose-sm prose-invert max-w-none text-sm text-foreground/90 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_strong]:text-foreground [&_strong]:font-semibold">
                    <ReactMarkdown>{r.advice}</ReactMarkdown>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}



      <section className="glass rounded-3xl p-6">
        <h2 className="font-display font-bold text-xl">Recent attempts</h2>
        {data.attempts.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border/30">
            {data.attempts.slice(0, 20).map((a, i) => {
              const meta = getSubject(a.subject);
              return (
                <li key={i} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{meta?.emoji}</span>
                    <div>
                      <div className="font-medium">{meta?.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        Grade {a.grade} · Term {a.term} · {new Date(a.completed_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-sm">
                    <span className="text-aurora font-bold">{a.score_pct}%</span>
                    <span className="text-muted-foreground"> · {a.correct_count}/{a.total_questions}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="glass rounded-3xl p-5">
      <div className="flex items-center gap-2">
        {icon}
        <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{label}</span>
      </div>
      <div className="mt-2 text-3xl font-display font-bold text-aurora">{value}</div>
    </div>
  );
}
