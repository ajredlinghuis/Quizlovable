import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { generateQuiz, saveAttempt } from "@/lib/quiz.functions";
import type { QuizQuestion, AnsweredQuestion } from "@/lib/quiz-types";
import { getSubject } from "@/data/curriculum";
import { Button } from "@/components/ui/button";
import { MathText } from "@/components/MathText";
import { Check, X, ChevronRight, Loader2, Sparkles, Trophy } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/quiz")({
  validateSearch: (s: Record<string, unknown>) => ({
    subject: String(s.subject ?? ""),
    grade: Number(s.grade ?? 10),
    term: Number(s.term ?? 1),
  }),
  component: QuizPage,
});

type Stage = "loading" | "playing" | "done";

function QuizPage() {
  const { subject, grade, term } = Route.useSearch();
  const navigate = useNavigate();
  const subjectMeta = getSubject(subject);

  const callGenerate = useServerFn(generateQuiz);
  const callSave = useServerFn(saveAttempt);

  const [stage, setStage] = useState<Stage>("loading");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<AnsweredQuestion[]>([]);

  const startMut = useMutation({
    mutationFn: () => callGenerate({ data: { subject, grade, term } }),
    onSuccess: (d) => {
      setQuestions(d.questions);
      setStage("playing");
    },
    onError: (e) => {
      const msg = (e as Error).message;
      if (msg === "UPGRADE_REQUIRED") {
        toast.error("Upgrade required for more MCQs in this subject.");
        navigate({ to: "/dashboard" });
      } else {
        toast.error(msg);
      }
    },
  });

  useEffect(() => {
    if (!subjectMeta) {
      navigate({ to: "/dashboard" });
      return;
    }
    startMut.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveMut = useMutation({
    mutationFn: (payload: { correctCount: number; answered: AnsweredQuestion[] }) =>
      callSave({
        data: {
          subject,
          grade,
          term,
          correctCount: payload.correctCount,
          questions: payload.answered,
        },
      }),
  });

  const current = questions[idx];
  const isAnswered = selected !== null;
  const isCorrect = isAnswered && selected === current?.correctIndex;
  const correctCount = answers.filter((a) => a.isCorrect).length;
  const pct = answers.length > 0 ? Math.round((correctCount / answers.length) * 100) : 0;

  const pickAnswer = (i: number) => {
    if (selected !== null || !current) return; // lock after first click
    setSelected(i);
    const answered: AnsweredQuestion = {
      ...current,
      selectedIndex: i,
      isCorrect: i === current.correctIndex,
    };
    setAnswers((a) => [...a, answered]);
  };

  const nextQuestion = () => {
    if (idx + 1 >= questions.length) {
      // Finalize using the freshly-updated answers array
      const finalCorrect = answers.filter((a) => a.isCorrect).length;
      setStage("done");
      saveMut.mutate({ correctCount: finalCorrect, answered: answers });
      return;
    }
    setIdx((i) => i + 1);
    setSelected(null);
  };


  if (stage === "loading") {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-aurora" />
        <p className="mt-6 font-display text-xl">Loading your quiz…</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Preparing fresh CAPS-aligned questions for {subjectMeta?.name} · Grade {grade} · Term {term}.
        </p>
      </div>
    );
  }

  if (stage === "done") {
    return <Results pct={pct} correct={correctCount} total={answers.length} subjectId={subject} answers={answers} />;
  }

  if (!current) return null;

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-cyan">
            {subjectMeta?.name} · Grade {grade} · Term {term}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold">
            Question {idx + 1} <span className="text-muted-foreground">/ {questions.length}</span>
          </h1>
        </div>
        <div className="font-mono text-sm glass px-4 py-2 rounded-full">
          Score: <span className="text-aurora font-bold">{correctCount}/{answers.length}</span>
        </div>
      </header>

      <div className="h-2 w-full rounded-full bg-foreground/10 overflow-hidden">
        <div className="h-full bg-aurora transition-all" style={{ width: `${((idx + (isAnswered ? 1 : 0)) / questions.length) * 100}%` }} />
      </div>

      <div className="glass rounded-3xl p-6 sm:p-8">
        <div className="font-display text-xl leading-relaxed"><MathText>{current.prompt}</MathText></div>

        <div className="mt-6 space-y-3">
          {current.options.map((opt, i) => {
            const letter = "ABCD"[i];
            let className = "glass hover:bg-foreground/5 border-border/50";
            if (isAnswered) {
              if (i === current.correctIndex) {
                className = "bg-success/20 border-success/60 text-foreground";
              } else if (i === selected) {
                className = "bg-destructive/20 border-destructive/60 text-foreground";
              } else {
                className = "glass opacity-60 border-border/30";
              }
            } else if (selected === i) {
              className = "bg-primary/20 border-primary/60";
            }
            return (
              <button
                key={i}
                disabled={isAnswered}
                onClick={() => pickAnswer(i)}
                className={`w-full text-left rounded-2xl border p-4 transition-all flex items-start gap-3 ${className}`}
              >
                <span className="flex-none h-8 w-8 rounded-full bg-foreground/10 flex items-center justify-center font-mono text-sm font-bold">
                  {letter}
                </span>
                <span className="pt-1 flex-1"><MathText>{opt}</MathText></span>
                {isAnswered && i === current.correctIndex && (
                  <Check className="flex-none h-5 w-5 text-success mt-1.5" />
                )}
                {isAnswered && i === selected && i !== current.correctIndex && (
                  <X className="flex-none h-5 w-5 text-destructive mt-1.5" />
                )}
              </button>
            );
          })}
        </div>

        {isAnswered && (
          <div
            className={`mt-6 rounded-2xl p-4 border ${
              isCorrect ? "bg-success/10 border-success/40" : "bg-destructive/10 border-destructive/40"
            }`}
          >
            <div className={`flex items-center gap-2 font-bold ${isCorrect ? "text-success" : "text-destructive"}`}>
              {isCorrect ? <Check className="h-5 w-5" /> : <X className="h-5 w-5" />}
              {isCorrect ? "Correct!" : "Not quite."}
            </div>
            <div className="mt-2 text-sm text-foreground/90"><MathText>{current.explanation}</MathText></div>
            {!isCorrect && (
              <div className="mt-2 text-xs font-mono text-muted-foreground">
                Correct answer: <span className="text-success">{"ABCD"[current.correctIndex]}</span> ·{" "}
                <MathText>{current.options[current.correctIndex]}</MathText>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end">
        {isAnswered && (
          <Button onClick={nextQuestion} className="bg-aurora text-primary-foreground shadow-glow">
            {idx + 1 >= questions.length ? "See results" : "Next question"}
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        )}
      </div>
    </div>
  );
}

function Results({
  pct,
  correct,
  total,
  subjectId,
  answers,
}: {
  pct: number;
  correct: number;
  total: number;
  subjectId: string;
  answers: AnsweredQuestion[];
}) {
  const subjectMeta = getSubject(subjectId);
  const grade = pct >= 80 ? "🏆" : pct >= 60 ? "🚀" : pct >= 40 ? "💪" : "🌱";
  const message = useMemo(() => {
    if (pct >= 80) return "Absolute legend.";
    if (pct >= 60) return "Solid work — push that average up.";
    if (pct >= 40) return "Halfway there. Review the misses below.";
    return "Don't stress. Read the explanations and try again.";
  }, [pct]);

  return (
    <div className="space-y-6">
      <div className="glass rounded-3xl p-8 text-center shadow-glow">
        <div className="text-6xl">{grade}</div>
        <h1 className="mt-2 font-display text-3xl font-bold">You scored</h1>
        <div className="mt-2 text-7xl font-display font-bold text-aurora">{pct}%</div>
        <p className="mt-1 text-sm text-muted-foreground">{correct} of {total} · {subjectMeta?.name}</p>
        <p className="mt-4 font-display text-lg">{message}</p>
        <div className="mt-6 flex justify-center gap-3 flex-wrap">
          <Link
            to="/dashboard"
            className="rounded-full glass px-5 py-2.5 text-sm font-semibold"
          >
            Back to subjects
          </Link>
          <Link
            to="/progress"
            className="rounded-full bg-aurora px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow"
          >
            <Trophy className="h-4 w-4 inline mr-1" /> View progress
          </Link>
        </div>
      </div>

      <div className="glass rounded-3xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="h-4 w-4 text-cyan" />
          <h2 className="font-display font-bold">Review</h2>
        </div>
        <ol className="space-y-3">
          {answers.map((a, i) => (
            <li key={a.id} className="rounded-2xl border border-border/40 p-4">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs text-muted-foreground pt-1">{i + 1}.</span>
                <div className="flex-1">
                  <div className="font-medium"><MathText>{a.prompt}</MathText></div>
                  <div className="mt-1 text-sm">
                    <span className={a.isCorrect ? "text-success" : "text-destructive"}>
                      Your answer: {a.selectedIndex !== null ? <MathText>{a.options[a.selectedIndex]}</MathText> : "—"}
                    </span>
                  </div>
                  {!a.isCorrect && (
                    <div className="text-sm text-success">Correct: <MathText>{a.options[a.correctIndex]}</MathText></div>
                  )}
                  <div className="mt-2 text-xs text-muted-foreground"><MathText>{a.explanation}</MathText></div>
                </div>
                {a.isCorrect ? (
                  <Check className="h-5 w-5 text-success" />
                ) : (
                  <X className="h-5 w-5 text-destructive" />
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
