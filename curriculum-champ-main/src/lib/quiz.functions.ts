import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { QuizQuestion } from "./quiz-types";
import { QUESTIONS_PER_QUIZ, FREE_ATTEMPTS_PER_SUBJECT, getSubject } from "@/data/curriculum";

const SubjectGradeTermSchema = z.object({
  subject: z.string().min(1).max(64),
  grade: z.number().int().min(8).max(12),
  term: z.number().int().min(1).max(4),
});

function fingerprint(text: string): string {
  // Simple normalized fingerprint
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 120);
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Randomize the position of the correct answer in ABCD to break placement patterns
function randomizeAnswerPosition(q: {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic?: string;
}): QuizQuestion {
  const tagged = q.options.map((opt, i) => ({ opt, isCorrect: i === q.correctIndex }));
  const shuffled = shuffle(tagged);
  const newCorrectIndex = shuffled.findIndex((t) => t.isCorrect);
  return {
    id: crypto.randomUUID(),
    prompt: q.prompt,
    options: shuffled.map((t) => t.opt),
    correctIndex: newCorrectIndex,
    explanation: q.explanation,
    topic: q.topic,
  };
}

/**
 * Check whether the user can start a new quiz for this subject:
 * - free up to FREE_ATTEMPTS_PER_SUBJECT attempts in that subject (across grades/terms)
 * - after that, requires an entitlement row for that subject
 */
export const checkAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ subject: z.string().min(1).max(64) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const [{ count: attemptCount }, { data: ent }] = await Promise.all([
      supabase
        .from("attempts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("subject", data.subject),
      supabase
        .from("entitlements")
        .select("id")
        .eq("user_id", userId)
        .eq("subject", data.subject)
        .maybeSingle(),
    ]);

    const used = attemptCount ?? 0;
    const unlocked = !!ent;
    const canStart = unlocked || used < FREE_ATTEMPTS_PER_SUBJECT;
    return {
      canStart,
      unlocked,
      attemptsUsed: used,
      freeRemaining: Math.max(0, FREE_ATTEMPTS_PER_SUBJECT - used),
    };
  });

/**
 * Mock "upgrade" — just inserts an entitlement row.
 */
export const upgradeSubject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ subject: z.string().min(1).max(64) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("entitlements")
      .upsert({ user_id: userId, subject: data.subject }, { onConflict: "user_id,subject" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Generate a fresh MCQ (10 questions) via Lovable AI, avoiding any
 * questions the user has previously seen.
 */
export const generateQuiz = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SubjectGradeTermSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const subjectMeta = getSubject(data.subject);
    if (!subjectMeta) throw new Error("Unknown subject");

    // Access gate
    const [{ count: attemptCount }, { data: ent }] = await Promise.all([
      supabase
        .from("attempts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("subject", data.subject),
      supabase
        .from("entitlements")
        .select("id")
        .eq("user_id", userId)
        .eq("subject", data.subject)
        .maybeSingle(),
    ]);
    const used = attemptCount ?? 0;
    const unlocked = !!ent;
    if (!unlocked && used >= FREE_ATTEMPTS_PER_SUBJECT) {
      throw new Error("UPGRADE_REQUIRED");
    }

    // Pull previously seen fingerprints
    const { data: seen } = await supabase
      .from("seen_questions")
      .select("fingerprint")
      .eq("user_id", userId)
      .eq("subject", data.subject)
      .eq("grade", data.grade)
      .eq("term", data.term)
      .limit(500);
    const seenList = (seen ?? []).map((s) => s.fingerprint);

    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    if (!LOVABLE_API_KEY) throw new Error("Quiz generator is not configured");

    const systemPrompt = `You are a senior South African CAPS-curriculum teacher and assessment writer.
You write rigorously CORRECT multiple-choice questions for high-school students.
Strict rules:
- Follow the South African CAPS curriculum exactly for the given subject, grade and term.
- Each question has 4 plausible options. Exactly ONE option is unambiguously correct.
- Double-check every answer for factual and computational accuracy before returning.
- The explanation must briefly say WHY the correct answer is right AND why a common wrong choice is wrong.
- Use age-appropriate, clear language. No trick wording.
- Vary topics across the term's syllabus. Do not repeat any question listed under SEEN.

FORMATTING (CRITICAL — applies to prompt, options and explanation):
- Use LaTeX for ALL mathematical and scientific notation, wrapped in single dollar signs for inline, e.g. $x^2 + 3x - 4 = 0$, $\\frac{a}{b}$, $\\sqrt{2}$, $\\sin\\theta$, $H_2O$, $CO_2$, $1.6 \\times 10^{-19}$, $\\pi$, $\\Delta H$, $5\\,\\text{m/s}^2$.
- NEVER use plain-text caret (^) or underscore (_) for exponents/subscripts outside LaTeX — always wrap in $...$.
- Use markdown **bold** for emphasis and *italics* sparingly. Use <u>text</u> for underline.
- Use proper Unicode for non-math symbols where natural (°, ±, →, ≈, ≤, ≥, ×, ÷).
Return ONLY via the tool call.`;

    const userPrompt = `Subject: ${subjectMeta.name}
Grade: ${data.grade}
Term: ${data.term}
Count: ${QUESTIONS_PER_QUIZ} unique questions.

SEEN (do NOT repeat these or close paraphrases):
${seenList.slice(0, 80).map((s) => "- " + s).join("\n") || "(none yet)"}`;

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "return_quiz",
              description: "Return the multiple choice quiz",
              parameters: {
                type: "object",
                properties: {
                  questions: {
                    type: "array",
                    minItems: QUESTIONS_PER_QUIZ,
                    maxItems: QUESTIONS_PER_QUIZ,
                    items: {
                      type: "object",
                      properties: {
                        prompt: { type: "string" },
                        options: {
                          type: "array",
                          minItems: 4,
                          maxItems: 4,
                          items: { type: "string" },
                        },
                        correctIndex: { type: "integer", minimum: 0, maximum: 3 },
                        explanation: { type: "string" },
                        topic: { type: "string" },
                      },
                      required: ["prompt", "options", "correctIndex", "explanation", "topic"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["questions"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "return_quiz" } },
      }),
    });

    if (!resp.ok) {
      if (resp.status === 429) throw new Error("Service is busy — please try again in a moment.");
      if (resp.status === 402) throw new Error("Quiz credit exhausted. Please try again later.");
      const t = await resp.text();
      console.error("AI error", resp.status, t);
      throw new Error("Failed to generate quiz");
    }

    const payload = (await resp.json()) as {
      choices?: Array<{ message?: { tool_calls?: Array<{ function?: { arguments?: string } }> } }>;
    };
    const argsStr = payload.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!argsStr) throw new Error("No questions returned");
    let parsed: { questions: Array<{ prompt: string; options: string[]; correctIndex: number; explanation: string; topic?: string }> };
    try {
      parsed = JSON.parse(argsStr);
    } catch {
      throw new Error("Malformed questions returned");
    }

    // De-dupe within batch and against seen
    const seenSet = new Set(seenList);
    const uniqueRaw: typeof parsed.questions = [];
    for (const q of parsed.questions) {
      const fp = fingerprint(q.prompt);
      if (seenSet.has(fp)) continue;
      seenSet.add(fp);
      uniqueRaw.push(q);
    }
    if (uniqueRaw.length < QUESTIONS_PER_QUIZ) {
      // Top up from original list (rare) — accept duplicates rather than fail
      for (const q of parsed.questions) {
        if (uniqueRaw.length >= QUESTIONS_PER_QUIZ) break;
        if (!uniqueRaw.includes(q)) uniqueRaw.push(q);
      }
    }
    const finalRaw = uniqueRaw.slice(0, QUESTIONS_PER_QUIZ);

    // Randomize ABCD placement to break positional patterns
    const questions: QuizQuestion[] = finalRaw.map(randomizeAnswerPosition);

    // Record fingerprints
    const rows = finalRaw.map((q) => ({
      user_id: userId,
      subject: data.subject,
      grade: data.grade,
      term: data.term,
      fingerprint: fingerprint(q.prompt),
    }));
    if (rows.length) {
      await supabase.from("seen_questions").upsert(rows, {
        onConflict: "user_id,subject,grade,term,fingerprint",
        ignoreDuplicates: true,
      });
    }

    return { questions };
  });

/**
 * Save a completed quiz attempt.
 */
export const saveAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        subject: z.string().min(1).max(64),
        grade: z.number().int().min(8).max(12),
        term: z.number().int().min(1).max(4),
        questions: z.array(z.any()).min(1).max(50),
        correctCount: z.number().int().min(0).max(50),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const total = data.questions.length;
    const pct = Math.round((data.correctCount / total) * 10000) / 100;
    const { data: row, error } = await supabase
      .from("attempts")
      .insert({
        user_id: userId,
        subject: data.subject,
        grade: data.grade,
        term: data.term,
        total_questions: total,
        correct_count: data.correctCount,
        score_pct: pct,
        questions: data.questions,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id, pct };
  });

/**
 * Stats dashboard data: per-subject totals and overall.
 */
export const getStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: attempts, error } = await supabase
      .from("attempts")
      .select("subject, grade, term, total_questions, correct_count, score_pct, completed_at")
      .eq("user_id", userId)
      .order("completed_at", { ascending: false });
    if (error) throw new Error(error.message);

    const { data: ents } = await supabase
      .from("entitlements")
      .select("subject")
      .eq("user_id", userId);

    const bySubject = new Map<string, { count: number; avg: number; sum: number }>();
    for (const a of attempts ?? []) {
      const cur = bySubject.get(a.subject) ?? { count: 0, avg: 0, sum: 0 };
      cur.count += 1;
      cur.sum += Number(a.score_pct);
      cur.avg = cur.sum / cur.count;
      bySubject.set(a.subject, cur);
    }

    const total = attempts?.length ?? 0;
    const overallAvg =
      total > 0 ? (attempts!.reduce((s, a) => s + Number(a.score_pct), 0) / total) : 0;

    return {
      attempts: attempts ?? [],
      bySubject: Array.from(bySubject.entries()).map(([subject, v]) => ({
        subject,
        count: v.count,
        avg: Math.round(v.avg * 100) / 100,
      })),
      total,
      overallAvg: Math.round(overallAvg * 100) / 100,
      unlockedSubjects: (ents ?? []).map((e) => e.subject),
    };
  });

/**
 * Generate a personalised improvement report for the user's weakest subjects
 * (anything with avg score below 60%). Looks at recently missed topics so the
 * advice is targeted rather than generic.
 */
export const getImprovementReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: attempts } = await supabase
      .from("attempts")
      .select("subject, grade, term, score_pct, questions")
      .eq("user_id", userId)
      .order("completed_at", { ascending: false })
      .limit(50);

    if (!attempts || attempts.length === 0) {
      return { reports: [] as Array<{ subject: string; subjectName: string; avg: number; advice: string; weakTopics: string[] }> };
    }

    // Aggregate per subject
    const bySubject = new Map<string, { sum: number; count: number; missed: Map<string, number>; grades: Set<number> }>();
    for (const a of attempts) {
      const meta = bySubject.get(a.subject) ?? { sum: 0, count: 0, missed: new Map<string, number>(), grades: new Set<number>() };
      meta.sum += Number(a.score_pct);
      meta.count += 1;
      meta.grades.add(a.grade);
      const qs = Array.isArray(a.questions) ? (a.questions as Array<{ topic?: string; isCorrect?: boolean }>) : [];
      for (const q of qs) {
        if (q && q.isCorrect === false) {
          const t = (q.topic || "General").trim();
          meta.missed.set(t, (meta.missed.get(t) ?? 0) + 1);
        }
      }
      bySubject.set(a.subject, meta);
    }

    const weak = Array.from(bySubject.entries())
      .map(([subject, v]) => ({
        subject,
        avg: v.sum / v.count,
        weakTopics: Array.from(v.missed.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([t]) => t),
      }))
      .filter((r) => r.avg < 60)
      .sort((a, b) => a.avg - b.avg);

    if (weak.length === 0) {
      return { reports: [] };
    }

    const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
    if (!LOVABLE_API_KEY) throw new Error("Reports are not configured");

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `You are a kind, practical South African high-school tutor. For each subject the student is struggling with, write a short, motivating improvement plan (3–5 concrete actions) tailored to the topics they got wrong. Reference the CAPS curriculum. Use clear, encouraging language for teenagers. Output via the tool only.`,
          },
          {
            role: "user",
            content: `Student's weak subjects (avg < 60%):\n${weak
              .map(
                (w) =>
                  `- ${getSubject(w.subject)?.name ?? w.subject} — avg ${w.avg.toFixed(1)}%. Frequently missed topics: ${w.weakTopics.join(", ") || "various"}.`,
              )
              .join("\n")}`,
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "return_reports",
              description: "Return improvement plans",
              parameters: {
                type: "object",
                properties: {
                  reports: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        subject: { type: "string", description: "Subject id, exactly as given" },
                        advice: { type: "string", description: "Markdown bullet list of 3–5 concrete actions" },
                      },
                      required: ["subject", "advice"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["reports"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "return_reports" } },
      }),
    });

    if (!resp.ok) {
      if (resp.status === 429) throw new Error("Report service is busy — try again shortly.");
      if (resp.status === 402) throw new Error("Report credit exhausted.");
      throw new Error("Could not build report");
    }
    const payload = (await resp.json()) as {
      choices?: Array<{ message?: { tool_calls?: Array<{ function?: { arguments?: string } }> } }>;
    };
    const argsStr = payload.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!argsStr) throw new Error("Empty report");
    const parsed = JSON.parse(argsStr) as { reports: Array<{ subject: string; advice: string }> };

    const adviceMap = new Map(parsed.reports.map((r) => [r.subject, r.advice]));
    const reports = weak.map((w) => ({
      subject: w.subject,
      subjectName: getSubject(w.subject)?.name ?? w.subject,
      avg: Math.round(w.avg * 100) / 100,
      weakTopics: w.weakTopics,
      advice: adviceMap.get(w.subject) ?? "Review the topics above and re-attempt a quiz.",
    }));
    return { reports };
  });

