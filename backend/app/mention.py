"""Deterministic mention matching.

True when the business/competitor name appears in the answer text:
case-insensitive, punctuation-normalised, ignoring legal suffixes
(Inc / Ltd / LLC / Corp / Co / Company / Limited). Ported from the
original app's matching logic so scores are computed the same way.
"""


def normalize(s: str) -> str:
    out = s.lower().replace("&", " and ").replace("'", "").replace("’", "")
    out = "".join(c if c.isalnum() else " " for c in out)
    return " ".join(out.split())


SUFFIX_WORDS = {"inc", "ltd", "llc", "corp", "co", "company", "limited", "incorporated", "the"}


def is_mentioned(name: str, answer: str) -> bool:
    haystack = f" {normalize(answer)} "
    full = normalize(name)
    if not full:
        return False
    if f" {full} " in haystack:
        return True
    trimmed = " ".join(w for w in full.split(" ") if w not in SUFFIX_WORDS)
    if trimmed and trimmed != full and f" {trimmed} " in haystack:
        return True
    return False
