"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { restoreSession, signOut } from "./auth";
import { Session } from "./types";

interface ClientState {
  session: Session | null;
  setSession: (session: Session | null) => void;
  ready: boolean;
  dark: boolean;
  theme: "system" | "light" | "dark";
  setTheme: (theme: "system" | "light" | "dark") => void;
  toggleTheme: () => void;
  endSession: () => void;
}

const Context = createContext<ClientState | null>(null);

function storedTheme(): "system" | "light" | "dark" {
  if (typeof window === "undefined") return "system";
  const saved = localStorage.getItem("moneystream-theme");
  return saved === "light" || saved === "dark" ? saved : "system";
}

export function ClientStateProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [theme, setThemeState] = useState<"system" | "light" | "dark">(storedTheme);
  const [dark, setDark] = useState(() => theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches));

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    document.documentElement.classList.toggle("dark", dark);
    const onSystemThemeChange = () => {
      if (theme === "system") {
        setDark(media.matches);
        document.documentElement.classList.toggle("dark", media.matches);
      }
    };
    media.addEventListener("change", onSystemThemeChange);
    return () => media.removeEventListener("change", onSystemThemeChange);
  }, [dark, theme]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/MoneyStream/sw.js", { scope: "/MoneyStream/" }).catch((error) => console.error("Offline support could not be enabled:", error));
    }
    restoreSession().then((restored) => setSession(restored)).catch(() => setSession(null)).finally(() => setReady(true));
  }, []);

  function setTheme(nextTheme: "system" | "light" | "dark") {
    setThemeState(nextTheme);
    localStorage.setItem("moneystream-theme", nextTheme);
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const nextDark = nextTheme === "dark" || (nextTheme === "system" && systemDark);
    setDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
  }

  function toggleTheme() {
    setTheme(dark ? "light" : "dark");
  }

  return <Context.Provider value={{ session, setSession, ready, dark, theme, setTheme, toggleTheme, endSession: () => { signOut(); setSession(null); } }}>{children}</Context.Provider>;
}

export function useClientState() {
  const value = useContext(Context);
  if (!value) throw new Error("ClientStateProvider is missing.");
  return value;
}
