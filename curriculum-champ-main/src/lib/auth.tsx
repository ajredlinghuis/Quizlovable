import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

// We let students log in with just a username + password.
// Internally we map the username to a synthetic email so Supabase Auth is happy.
const AUTH_DOMAIN = "quizmaster.local";
const usernameToEmail = (username: string) =>
  `${username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "")}@${AUTH_DOMAIN}`;

type AuthCtx = {
  session: Session | null;
  username: string | null;
  loading: boolean;
  signUp: (username: string, password: string) => Promise<void>;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const qc = useQueryClient();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      router.invalidate();
      qc.invalidateQueries();
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    return () => subscription.unsubscribe();
  }, [router, qc]);

  const signUp = async (username: string, password: string) => {
    const clean = username.trim();
    if (clean.length < 3) throw new Error("Username must be at least 3 characters.");
    if (password.length < 6) throw new Error("Password must be at least 6 characters.");
    const email = usernameToEmail(clean);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username: clean } },
    });
    if (error) {
      if (error.message.toLowerCase().includes("already")) {
        throw new Error("That username is already taken.");
      }
      throw error;
    }
  };

  const signIn = async (username: string, password: string) => {
    const email = usernameToEmail(username);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error("Invalid username or password.");
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const username =
    (session?.user?.user_metadata?.username as string | undefined) ??
    (session?.user?.email ? session.user.email.split("@")[0] : null);

  return (
    <Ctx.Provider value={{ session, username, loading, signUp, signIn, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
