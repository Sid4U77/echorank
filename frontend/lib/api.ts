// Typed client for the EchoRank FastAPI backend.
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface Plan {
  id: string;
  name: string;
  questions: number;
  price: number;
}

export interface Profile {
  businessName: string;
  descriptor: string;
  competitors: string[];
  plan: string;
  isSample: boolean;
}

export interface CompetitorRate {
  name: string;
  rate: number;
}

export interface Run {
  id: number;
  date: string;
  score: number;
  mentioned: number;
  total: number;
  trigger: string;
  mode: string;
  competitorRates: CompetitorRate[];
}

export interface LatestResult {
  question: string;
  answer: string;
  mentioned: boolean;
  competitorsMentioned: string[];
  error: string | null;
}

export interface State {
  profile: Profile | null;
  questions: string[];
  plans: Plan[];
  runs: Run[];
  latestResults: LatestResult[];
  assistantMode: string;
}

export interface Health {
  status: string;
  assistantMode: string;
  database: string;
  weeklyJob: string | null;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...((options.headers as Record<string, string> | undefined) || {}),
    },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // keep the generic message
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<Health>("/health"),
  getState: () => request<State>("/api/state"),
  saveProfile: (body: {
    businessName: string;
    descriptor: string;
    competitors: string[];
    questions: string[];
  }) =>
    request<{ ok: boolean }>("/api/profile", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  setPlan: (plan: string) =>
    request<{ ok: boolean; plan: string }>("/api/plan", {
      method: "POST",
      body: JSON.stringify({ plan }),
    }),
  suggestQuestions: (body: { businessName: string; descriptor: string }) =>
    request<{ questions: string[]; mode: string }>("/api/suggest", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  runCheck: () =>
    request<{ runId: number; score: number; mentioned: number; total: number; mode: string }>(
      "/api/check",
      { method: "POST" },
    ),
  loadSample: () =>
    request<{ ok: boolean; sample: boolean; runId: number; score: number }>("/api/sample", {
      method: "POST",
    }),
  clearState: () =>
    request<{ ok: boolean }>("/api/state", { method: "DELETE" }),
};
