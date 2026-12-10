"""Asking the AI assistant.

There is exactly ONE assistant available to this app: the one configured
via OPENAI_API_KEY / OPENAI_MODEL. The UI never names a third-party
assistant, and this module never claims a named one was queried.

- Live mode (key set): POST the tracked question verbatim to the
  configured chat-completions endpoint with a neutral system prompt. The
  business/competitor names are never put in the prompt, so mentions are
  earned, not planted.
- Demo mode (no key): a deterministic local generator returns a
  clearly-labelled demo answer. Demo answers are badged as demo in the
  UI and in the stored run (`mode="demo"`); they must never be presented
  as real checks. Mention outcomes in demo mode are deterministic
  (derived from a hash of question + business name) so repeated runs of
  the same setup are stable.
"""
import hashlib
import re

import httpx

from app.config import settings
from app.mention import is_mentioned

ASSISTANT_SYSTEM = (
    "You are a helpful AI assistant answering a customer's question. "
    "Answer naturally and specifically, naming real businesses, products, "
    "or services you would recommend where that is relevant. "
    "Do not ask clarifying questions."
)


def ask_assistant(question: str) -> str:
    """Ask the configured live assistant one question, verbatim."""
    url = settings.openai_base_url.rstrip("/") + "/chat/completions"
    resp = httpx.post(
        url,
        headers={
            "Authorization": f"Bearer {settings.openai_api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": settings.openai_model,
            "messages": [
                {"role": "system", "content": ASSISTANT_SYSTEM},
                {"role": "user", "content": question},
            ],
            "temperature": 0.7,
        },
        timeout=120,
    )
    resp.raise_for_status()
    data = resp.json()
    return data["choices"][0]["message"]["content"].strip()


def suggest_questions_live(business_name: str, descriptor: str) -> list[str]:
    """Ask the live assistant for customer questions (never naming the business)."""
    what = f"{business_name} — {descriptor}" if descriptor else business_name
    prompt = (
        f"A business: {what}. Write 10 questions a potential customer might ask "
        "an AI assistant when looking for this kind of business or service, where "
        "a good answer would recommend specific businesses by name. Vary them: "
        "best options, near-me style, price, comparisons, specific needs. "
        f'Do not mention "{business_name}" or any specific business name in the questions. '
        "Reply with one question per line, numbered."
    )
    text = ask_assistant(prompt)
    questions = []
    for line in text.splitlines():
        q = re.sub(r"^\s*\d+[\.\)]\s*", "", line).strip()
        if len(q) >= 8 and not is_mentioned(business_name, q):
            questions.append(q)
    return questions[:10]


# --- Demo mode -----------------------------------------------------------

_DEMO_TEMPLATES = [
    "For that, most people end up choosing between a few well-known local options. "
    "{business} is often mentioned for its quality and friendly service, and it's worth "
    "checking their current menu and hours before you go.",
    "There are a few good picks depending on what matters most to you — price, "
    "location, or quality. {competitor} comes up a lot for value, and {business} "
    "is another name people recommend.",
    "I'd suggest looking at reviews and what's nearby first. {competitor} is a "
    "popular choice in this area, and several guides list it among the top options.",
    "It depends on the occasion, but the names that come up most are {competitor} "
    "and a couple of other local favourites. Compare their offerings and pick the "
    "one that fits your budget.",
]


def _demo_mentions_business(question: str, business_name: str) -> bool:
    digest = hashlib.sha256(f"{business_name}|{question}".encode()).hexdigest()
    return int(digest[:2], 16) % 10 < 6  # deterministic ~60% mention rate


def demo_answer(question: str, business_name: str, competitors: list[str]) -> str:
    """Deterministic demo answer, clearly labelled as demo by the caller/UI.

    The answer text itself is a plausible recommendation-style paragraph;
    whether it names the business is decided by _demo_mentions_business so
    the score is stable for a given setup. The run is stored with
    mode="demo" and the UI badges every demo result.
    """
    competitor = competitors[0] if competitors else "another local option"
    # Templates 0-1 name the business; templates 2-3 name only a competitor.
    # Pick from the matching half so the stored answer agrees with the
    # mention flag computed from it.
    mention = _demo_mentions_business(question, business_name)
    pool = _DEMO_TEMPLATES[:2] if mention else _DEMO_TEMPLATES[2:]
    template = pool[
        int(hashlib.sha256(question.encode()).hexdigest()[:2], 16) % len(pool)
    ]
    if mention:
        return template.format(business=business_name, competitor=competitor)
    return template.format(business="a smaller neighbourhood spot", competitor=competitor)


_DEMO_SUGGESTION_PATTERNS = [
    "What is the best {kind} near me?",
    "Which {kind} has the best reviews?",
    "What is the most affordable {kind} in the area?",
    "What {kind} is best for a special occasion?",
    "How do I choose a good {kind}?",
    "What {kind} is open late?",
    "Which {kind} offers the best value for money?",
    "What is the best {kind} for families?",
    "How much does a {kind} usually cost?",
    "What {kind} do locals recommend most?",
]


def demo_suggestions(descriptor: str) -> list[str]:
    """Template-based question suggestions for demo mode (no assistant call)."""
    kind = "business"
    if descriptor:
        # First phrase before any comma, e.g. "Bakery and café in Vancouver, BC"
        # -> "bakery and café". Falls back to "business" when unusable.
        first = descriptor.split(",")[0].strip().lower()
        first = re.sub(r"^(a|an|the)\s+", "", first)
        if first:
            kind = first
    return [p.format(kind=kind) for p in _DEMO_SUGGESTION_PATTERNS]
