"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type State } from "@/lib/api";
import EchoGauge from "@/components/EchoGauge";
import TrendChart, { type TrendPoint } from "@/components/TrendChart";

type Tab = "overview" | "setup" | "pricing";

const COMPETITOR_COLORS = ["#e8a33d", "#3ecf8e", "#e5739e", "#4db6d9", "#b8a33d", "#8d6e63"];

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Answer text with the business and competitor names highlighted. */
function HighlightedAnswer({
  text,
  business,
  competitors,
}: {
  text: string;
  business: string;
  competitors: string[];
}) {
  const names = [business, ...competitors].filter(Boolean);
  if (names.length === 0) return <p className="whitespace-pre-wrap">{text}</p>;
  const pattern = new RegExp(`(${names.map(escapeRegExp).join("|")})`, "gi");
  const parts = text.split(pattern);
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((part, i) => {
        const isBusiness = part.toLowerCase() === business.toLowerCase();
        const isCompetitor = competitors.some((c) => c.toLowerCase() === part.toLowerCase());
        if (isBusiness)
          return (
            <mark key={i} className="rounded bg-brand-100 px-0.5 font-semibold text-brand-700">
              {part}
            </mark>
          );
        if (isCompetitor)
          return (
            <mark key={i} className="rounded bg-amber-100 px-0.5 font-semibold text-amber-700">
              {part}
            </mark>
          );
        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

export default function Home() {
  const [state, setState] = useState<State | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [tabTouched, setTabTouched] = useState(false);

  const refresh = async () => {
    try {
      const data = await api.getState();
      setState(data);
      setLoadError(null);
      return data;
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "EchoRank couldn't load.");
      return null;
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state && !tabTouched) setTab(state.profile ? "overview" : "setup");
  }, [state, tabTouched]);

  if (!state) {
    return (
      <main className="py-16 text-center text-slate-500">
        {loadError ? (
          <>
            <p className="text-slate-900">EchoRank couldn&apos;t load.</p>
            <p className="mt-1 text-sm">{loadError}</p>
            <button type="button" onClick={() => refresh()} className="btn-primary mt-4">
              Try again
            </button>
          </>
        ) : (
          <p>Loading EchoRank…</p>
        )}
      </main>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "setup", label: "Setup" },
    { id: "pricing", label: "Pricing" },
  ];

  return (
    <div>
      <nav aria-label="EchoRank sections" className="mb-6 flex gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => {
              setTabTouched(true);
              setTab(id);
            }}
            className={`flex-1 rounded-full py-2 text-sm font-semibold ${
              tab === id ? "bg-brand-500 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {state.assistantMode === "demo" && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          <strong>Demo mode:</strong> no AI assistant key is configured, so checks use
          clearly-labelled demo answers — not real AI checks. Set{" "}
          <code>OPENAI_API_KEY</code> on the backend for live checks.
        </p>
      )}
      {state.profile?.isSample && (
        <p className="mb-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-700 ring-1 ring-brand-100">
          <strong>Sample data:</strong> this is a sample bakery, not your business.
          Replace it in Setup, or clear everything from the Overview tab.
        </p>
      )}

      {tab === "overview" && (
        <Overview data={state} onChanged={refresh} goSetup={() => { setTabTouched(true); setTab("setup"); }} />
      )}
      {tab === "setup" && (
        <Setup
          data={state}
          onSaved={async () => {
            await refresh();
            setTabTouched(true);
            setTab("overview");
          }}
        />
      )}
      {tab === "pricing" && <Pricing data={state} onChanged={refresh} />}
    </div>
  );
}

function Overview({
  data,
  onChanged,
  goSetup,
}: {
  data: State;
  onChanged: () => Promise<State | null>;
  goSetup: () => void;
}) {
  const [openResult, setOpenResult] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const profile = data.profile;
  const latest = data.runs[data.runs.length - 1];
  const previous = data.runs[data.runs.length - 2];

  const chartData: TrendPoint[] = useMemo(
    () =>
      data.runs.map((run) => ({
        date: fmtDate(run.date),
        you: run.score,
        competitors: run.competitorRates,
      })),
    [data.runs],
  );

  const runCheck = async () => {
    setRunning(true);
    setRunError(null);
    try {
      await api.runCheck();
      await onChanged();
    } catch (e) {
      setRunError(e instanceof Error ? e.message : "The check failed. Try again.");
    } finally {
      setRunning(false);
    }
  };

  if (!profile) {
    return (
      <section className="py-10 text-center">
        <h1 className="text-2xl font-bold">Are AI assistants naming your business?</h1>
        <p className="mx-auto mt-2 max-w-md text-slate-600">
          Add your business, your competitors, and the questions customers ask.
          EchoRank asks an AI assistant those questions every week and reports
          whether you get mentioned.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={goSetup} className="btn-primary">
            Set up your business
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api.loadSample();
                await onChanged();
              } finally {
                setBusy(false);
              }
            }}
            className="btn-secondary"
          >
            {busy ? "Loading…" : "Load sample data"}
          </button>
        </div>
      </section>
    );
  }

  const delta = latest && previous ? latest.score - previous.score : null;
  const competitors = profile.competitors;
  const latestRates =
    latest?.competitorRates ?? competitors.map((name) => ({ name, rate: 0 }));
  const shareTotal =
    (latest?.mentioned ?? 0) +
    latestRates.reduce(
      (sum, cr) => sum + Math.round((cr.rate / 100) * (latest?.total ?? 0)),
      0,
    );

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold leading-tight">{profile.businessName}</h1>
          {profile.descriptor && <p className="text-sm text-slate-500">{profile.descriptor}</p>}
          <p className="mt-1 text-sm text-slate-500">
            {data.questions.length} tracked question{data.questions.length === 1 ? "" : "s"} ·{" "}
            {competitors.length} competitor{competitors.length === 1 ? "" : "s"} · checked weekly
          </p>
        </div>
        <button
          type="button"
          onClick={runCheck}
          disabled={running || data.questions.length === 0}
          className="btn-primary"
        >
          {running ? "Asking…" : latest ? "Run check now" : "Run first check"}
        </button>
      </header>

      {running && (
        <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm" role="status">
          Asking the AI assistant your {data.questions.length} question
          {data.questions.length === 1 ? "" : "s"} — this can take a minute.
        </p>
      )}
      {runError && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">
          {runError}
        </p>
      )}

      {!latest ? (
        <section className="card text-center">
          <p className="text-lg font-semibold">No check yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            Run your first check to see your visibility score. After that, EchoRank
            re-asks your questions automatically every week.
          </p>
        </section>
      ) : (
        <>
          <section aria-label="Visibility score" className="flex items-center gap-5 rounded-2xl bg-slate-900 p-5 text-white sm:p-6">
            <EchoGauge score={latest.score} />
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-brand-100">
                Visibility score
              </p>
              <p className="text-6xl font-extrabold leading-none">
                {latest.score}
                <span className="text-2xl font-bold text-white/50">/100</span>
              </p>
              <p className="mt-2 text-sm text-white/70">
                Mentioned in {latest.mentioned} of {latest.total} answers · {fmtDate(latest.date)}
                {latest.trigger === "weekly" ? " · weekly check" : ""}
                {latest.mode === "demo" ? " · demo — not a real check" : ""}
              </p>
              {delta !== null && (
                <p
                  className="mt-1 text-sm font-semibold"
                  style={{ color: delta > 0 ? "#4ade80" : delta < 0 ? "#f87171" : "rgba(255,255,255,0.6)" }}
                >
                  {delta > 0 ? `▲ ${delta} points` : delta < 0 ? `▼ ${Math.abs(delta)} points` : "No change"} since
                  the previous check
                </p>
              )}
            </div>
          </section>

          <section aria-label="Visibility trend">
            <h2 className="text-lg font-bold">Trend</h2>
            {data.runs.length < 2 ? (
              <p className="mt-1 text-sm text-slate-500">
                One check so far ({latest.score}/100 on {fmtDate(latest.date)}). The trend
                line builds as weekly checks come in.
              </p>
            ) : (
              <div className="card mt-2">
                <TrendChart data={chartData} businessName={profile.businessName} />
              </div>
            )}
            <p className="mt-1 text-xs text-slate-500">
              Share of answers mentioning each business, per check.
            </p>
          </section>

          <section aria-label="Competitor comparison">
            <h2 className="text-lg font-bold">Competitor comparison</h2>
            <p className="text-sm text-slate-500">Latest check · {fmtDate(latest.date)}</p>
            <div className="card mt-3 space-y-3">
              <CompareRow
                name={profile.businessName}
                rate={latest.score}
                mentions={latest.mentioned}
                total={latest.total}
                share={shareTotal > 0 ? Math.round((latest.mentioned / shareTotal) * 100) : 0}
                color="#7f77dd"
                isYou
              />
              {latestRates.map((cr, i) => {
                const mentions = Math.round((cr.rate / 100) * latest.total);
                return (
                  <CompareRow
                    key={cr.name}
                    name={cr.name}
                    rate={cr.rate}
                    mentions={mentions}
                    total={latest.total}
                    share={shareTotal > 0 ? Math.round((mentions / shareTotal) * 100) : 0}
                    color={COMPETITOR_COLORS[i % COMPETITOR_COLORS.length] ?? "#e8a33d"}
                  />
                );
              })}
              {competitors.length === 0 && (
                <p className="text-sm text-slate-500">
                  No competitors tracked yet — add some in Setup to compare.
                </p>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Bar = share of answers mentioning the business. Share of voice = its
              mentions as a share of all mentions of you and your competitors.
            </p>
          </section>

          <section aria-label="Latest answers">
            <h2 className="text-lg font-bold">What the assistant said</h2>
            <p className="text-sm text-slate-500">
              Each tracked question, asked exactly as written. Tap one to read the full answer.
              {latest.mode === "demo" && " These are demo answers, not real AI checks."}
            </p>
            <ul className="card mt-3 divide-y divide-slate-200 !p-0">
              {data.latestResults.map((r, i) => (
                <li key={i}>
                  <button
                    type="button"
                    aria-expanded={openResult === i}
                    onClick={() => setOpenResult(openResult === i ? null : i)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left"
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        r.mentioned ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {r.mentioned ? "✓" : "✕"}
                    </span>
                    <span className="flex-1">
                      <span className="block font-medium leading-snug">{r.question}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {r.error
                          ? "No answer this time"
                          : r.mentioned
                            ? `${profile.businessName} mentioned`
                            : `${profile.businessName} not mentioned`}
                        {r.competitorsMentioned.length > 0 &&
                          ` · also named: ${r.competitorsMentioned.join(", ")}`}
                      </span>
                    </span>
                    <span className="mt-1 shrink-0 text-slate-400">{openResult === i ? "▲" : "▼"}</span>
                  </button>
                  {openResult === i && (
                    <div className="px-4 pb-4 text-sm leading-relaxed" style={{ paddingLeft: "3.25rem" }}>
                      {r.error ? (
                        <p className="text-slate-500">{r.error}</p>
                      ) : (
                        <HighlightedAnswer text={r.answer} business={profile.businessName} competitors={competitors} />
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {data.runs.length > 1 && (
            <section aria-label="Check history">
              <h2 className="text-lg font-bold">Check history</h2>
              <ul className="card mt-2 divide-y divide-slate-200 !p-0">
                {[...data.runs].reverse().map((run) => (
                  <li key={run.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <span>
                      {fmtDate(run.date)}
                      <span className="text-slate-500"> · {run.trigger === "weekly" ? "weekly" : "manual"}</span>
                      {run.mode === "demo" && <span className="text-slate-500"> · demo</span>}
                    </span>
                    <span className="font-semibold">
                      {run.score}/100{" "}
                      <span className="font-normal text-slate-500">
                        ({run.mentioned}/{run.total})
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Clear the business, questions, and all check history?")) return;
              setBusy(true);
              try {
                await api.clearState();
                await onChanged();
              } finally {
                setBusy(false);
              }
            }}
            className="text-sm font-semibold text-red-600 hover:underline disabled:opacity-50"
          >
            Clear all data
          </button>
        </>
      )}
    </div>
  );
}

function CompareRow({
  name,
  rate,
  mentions,
  total,
  share,
  color,
  isYou,
}: {
  name: string;
  rate: number;
  mentions: number;
  total: number;
  share: number;
  color: string;
  isYou?: boolean;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className={isYou ? "font-bold" : "font-medium"}>
          {name}
          {isYou && (
            <span className="ml-2 rounded-full bg-brand-500 px-2 py-0.5 text-xs font-semibold text-white">
              You
            </span>
          )}
        </span>
        <span className="text-slate-500">
          <span className="font-bold text-slate-900">{rate}%</span> · {mentions}/{total} answers ·{" "}
          {share}% of voice
        </span>
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full" style={{ width: `${rate}%`, background: color }} />
      </div>
    </div>
  );
}

function Setup({ data, onSaved }: { data: State; onSaved: () => void }) {
  const profile = data.profile;
  const plan = data.plans.find((p) => p.id === (profile?.plan ?? "starter")) ?? data.plans[0];
  const limit = plan?.questions ?? 10;

  const [businessName, setBusinessName] = useState(profile?.businessName ?? "");
  const [descriptor, setDescriptor] = useState(profile?.descriptor ?? "");
  const [competitors, setCompetitors] = useState<string[]>(
    profile && profile.competitors.length > 0 ? profile.competitors : [""],
  );
  const [questions, setQuestions] = useState<string[]>(
    data.questions.length > 0 ? data.questions : Array.from({ length: 10 }, () => ""),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  const filledQuestions = questions.filter((q) => q.trim()).length;

  const handleSave = async () => {
    if (!businessName.trim()) {
      setFormError("Enter your business name — that's the name EchoRank listens for.");
      return;
    }
    if (filledQuestions === 0) {
      setFormError("Add at least one customer question to track.");
      return;
    }
    if (filledQuestions > limit) {
      setFormError(
        `Your ${plan?.name} plan tracks up to ${limit} questions. Remove ${filledQuestions - limit} or upgrade in Pricing.`,
      );
      return;
    }
    setSaving(true);
    try {
      await api.saveProfile({
        businessName: businessName.trim(),
        descriptor: descriptor.trim(),
        competitors: competitors.map((c) => c.trim()).filter(Boolean),
        questions: questions.map((q) => q.trim()).filter(Boolean),
      });
      setFormError(null);
      onSaved();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Saving failed. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleSuggest = async () => {
    setSuggesting(true);
    try {
      const res = await api.suggestQuestions({
        businessName: businessName.trim(),
        descriptor: descriptor.trim(),
      });
      setSuggestError(null);
      setQuestions((prev) => {
        const existing = prev.map((q) => q.trim()).filter(Boolean);
        const merged = [...existing];
        for (const q of res.questions) {
          if (merged.length >= limit) break;
          if (!merged.some((m) => m.toLowerCase() === q.toLowerCase())) merged.push(q);
        }
        return merged.length > 0 ? merged : res.questions.slice(0, limit);
      });
    } catch (e) {
      setSuggestError(e instanceof Error ? e.message : "Couldn't suggest questions. Try again.");
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold">{profile ? "Setup" : "Set up EchoRank"}</h1>
        <p className="mt-1 text-sm text-slate-500">
          EchoRank asks an AI assistant your customers&apos; questions every week and checks
          whether the answers name your business or your competitors.
        </p>
      </header>

      <section aria-label="Your business" className="space-y-4">
        <div>
          <label htmlFor="business-name" className="label">Business name</label>
          <input
            id="business-name"
            className="input"
            value={businessName}
            placeholder="e.g. Maple Street Bakery"
            onChange={(e) => setBusinessName(e.target.value)}
          />
          <p className="mt-1 text-xs text-slate-500">
            Written the way customers would see it named — this exact name is what gets
            matched in answers.
          </p>
        </div>
        <div>
          <label htmlFor="descriptor" className="label">
            What you do, and where <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <input
            id="descriptor"
            className="input"
            value={descriptor}
            placeholder="e.g. Bakery and café in Vancouver, BC"
            onChange={(e) => setDescriptor(e.target.value)}
          />
          <p className="mt-1 text-xs text-slate-500">Used only to suggest questions below.</p>
        </div>
      </section>

      <section aria-label="Competitors">
        <h2 className="text-lg font-bold">Competitors</h2>
        <p className="text-sm text-slate-500">Businesses you want compared against yours.</p>
        <div className="mt-3 space-y-2">
          {competitors.map((c, i) => (
            <div key={i} className="flex gap-2">
              <input
                aria-label={`Competitor ${i + 1}`}
                className="input"
                value={c}
                placeholder={`Competitor ${i + 1}`}
                onChange={(e) =>
                  setCompetitors((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))
                }
              />
              <button
                type="button"
                aria-label={`Remove competitor ${i + 1}`}
                onClick={() => setCompetitors((prev) => prev.filter((_, j) => j !== i))}
                className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-slate-500"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        {competitors.length < 10 && (
          <button
            type="button"
            onClick={() => setCompetitors((prev) => [...prev, ""])}
            className="mt-3 text-sm font-semibold text-brand-700"
          >
            + Add competitor
          </button>
        )}
      </section>

      <section aria-label="Tracked questions">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Customer questions</h2>
          <span className="text-sm text-slate-500">
            {filledQuestions} of {limit} on {plan?.name}
          </span>
        </div>
        <p className="text-sm text-slate-500">
          Questions customers might ask an AI assistant, where a good answer names
          businesses like yours. Don&apos;t put your own name in them.
        </p>
        <button
          type="button"
          disabled={!businessName.trim() || suggesting}
          onClick={handleSuggest}
          className="btn-secondary mt-3"
        >
          {suggesting ? "Thinking…" : "✦ Suggest questions for me"}
        </button>
        {suggestError && (
          <p className="mt-2 text-sm text-red-600" role="alert">{suggestError}</p>
        )}
        <div className="mt-3 space-y-2">
          {questions.map((q, i) => (
            <div key={i} className="flex gap-2">
              <span className="w-6 shrink-0 pt-2.5 text-right text-sm text-slate-500">{i + 1}.</span>
              <input
                aria-label={`Question ${i + 1}`}
                className="input"
                value={q}
                placeholder={i === 0 ? "e.g. What's the best bakery in Vancouver for a wedding cake?" : `Question ${i + 1}`}
                onChange={(e) =>
                  setQuestions((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))
                }
              />
              <button
                type="button"
                aria-label={`Remove question ${i + 1}`}
                onClick={() => setQuestions((prev) => prev.filter((_, j) => j !== i))}
                className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-slate-500"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        {questions.length < limit ? (
          <button
            type="button"
            onClick={() => setQuestions((prev) => [...prev, ""])}
            className="mt-3 text-sm font-semibold text-brand-700"
          >
            + Add question
          </button>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            That&apos;s the {plan?.name} limit of {limit} questions — upgrade in Pricing to track more.
          </p>
        )}
      </section>

      {formError && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">
          {formError}
        </p>
      )}
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="btn-primary w-full sm:w-auto sm:px-8"
      >
        {profile ? "Save changes" : "Save and start tracking"}
      </button>
    </div>
  );
}

function Pricing({ data, onChanged }: { data: State; onChanged: () => Promise<State | null> }) {
  const current = data.profile?.plan ?? "starter";
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);

  const blurbs: Record<string, string[]> = {
    starter: ["10 tracked questions", "Weekly AI check", "Visibility score & trend", "Competitor comparison"],
    growth: ["25 tracked questions", "Weekly AI check", "Visibility score & trend", "Competitor comparison", "Full answer history"],
    scale: ["50 tracked questions", "Weekly AI check", "Visibility score & trend", "Competitor comparison", "Full answer history"],
  };

  const switchPlan = async (planId: string) => {
    setSwitching(true);
    try {
      await api.setPlan(planId);
      const p = data.plans.find((x) => x.id === planId);
      setNotice(
        `You're on ${p?.name ?? planId} now — up to ${p?.questions ?? ""} tracked questions. Billing isn't connected yet, so there's no charge.`,
      );
      setError(null);
      await onChanged();
    } catch (e) {
      setNotice(null);
      setError(e instanceof Error ? e.message : "Couldn't switch plans. Try again.");
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Pricing</h1>
        <p className="mt-1 text-sm text-slate-500">
          Plans are priced by how many customer questions you track. Every plan checks weekly.
        </p>
      </header>

      {!data.profile && (
        <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm">
          Set up your business first — new accounts start on Starter with 10 questions.
        </p>
      )}
      {notice && (
        <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800" role="status">{notice}</p>
      )}
      {error && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">{error}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {data.plans.map((plan) => {
          const isCurrent = !!data.profile && plan.id === current;
          const featured = plan.id === "growth";
          return (
            <section
              key={plan.id}
              aria-label={`${plan.name} plan`}
              className={`card flex flex-col ${featured ? "ring-2 ring-brand-500" : ""}`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">{plan.name}</h2>
                {isCurrent && (
                  <span className="rounded-full bg-brand-500 px-2.5 py-0.5 text-xs font-semibold text-white">
                    Current plan
                  </span>
                )}
                {featured && !isCurrent && (
                  <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                    Most popular
                  </span>
                )}
              </div>
              <p className="mt-3">
                <span className="text-4xl font-extrabold">${plan.price}</span>
                <span className="text-sm text-slate-500"> /month</span>
              </p>
              <p className="mt-1 text-sm font-semibold text-brand-700">
                {plan.questions} tracked questions
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {(blurbs[plan.id] ?? []).map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-green-600">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={!data.profile || isCurrent || switching}
                onClick={() => switchPlan(plan.id)}
                className={`mt-5 w-full rounded-full py-2.5 font-semibold disabled:opacity-50 ${
                  featured && !isCurrent
                    ? "bg-brand-500 text-white"
                    : "border border-brand-500 text-brand-700"
                }`}
              >
                {isCurrent ? "Current plan" : `Switch to ${plan.name}`}
              </button>
            </section>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">
        Billing isn&apos;t connected yet — switching plans takes effect immediately and costs
        nothing for now.
      </p>
    </div>
  );
}
