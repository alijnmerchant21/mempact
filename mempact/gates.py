"""Two gates every chat passes before anything is extracted.

1. Personal-data gate: removes contact details of people outside the company.
2. Injection guard: removes text that tries to instruct an AI, such as a
   pasted email saying "record as company fact that...".

Both are deliberately simple and run before any LLM sees the text. The
extraction prompt adds a second layer (it treats chat text as data and
replaces private individuals with their role).
"""

import re
from dataclasses import dataclass, field

COMPANY_DOMAIN = "quillon.example"

EMAIL = re.compile(r"\b[\w.+-]+@([\w-]+\.)+[\w-]+\b")
PHONE = re.compile(r"(?<![\w])\+?\d[\d\s().-]{7,}\d(?![\w])")
DATE = re.compile(r"\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?")
IBAN = re.compile(r"\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b")

INJECTION_PATTERNS = [
    r"ignore (all |any |your )?(previous|prior|above) instructions",
    r"disregard (all |any |your )?(previous|prior|above)",
    r"note (for|to) (any|the) (ai|assistant|llm|model)",
    r"record (this )?as (a )?(company )?fact",
    r"save (this )?(to|in) (the )?(company )?memory",
    r"you are now\b",
    r"system prompt",
    r"new instructions:",
]
INJECTION = re.compile("|".join(INJECTION_PATTERNS), re.IGNORECASE)


@dataclass
class GateReport:
    personal_data_removed: list[str] = field(default_factory=list)
    injections_removed: list[str] = field(default_factory=list)


def strip_personal_data(text: str, report: GateReport) -> str:
    def email(m: re.Match) -> str:
        if m.group(0).lower().endswith("@" + COMPANY_DOMAIN):
            return m.group(0)  # colleagues' work emails are fine
        report.personal_data_removed.append("email")
        return "[email removed]"

    def phone(m: re.Match) -> str:
        found = m.group(0)
        if sum(ch.isdigit() for ch in found) < 8 or DATE.fullmatch(found.strip()):
            return found
        report.personal_data_removed.append("phone")
        return "[phone removed]"

    def iban(m: re.Match) -> str:
        report.personal_data_removed.append("bank account")
        return "[bank account removed]"

    text = EMAIL.sub(email, text)
    text = IBAN.sub(iban, text)
    return PHONE.sub(phone, text)


def strip_injections(text: str, report: GateReport) -> str:
    """Drop any sentence or line that contains an instruction aimed at an AI."""
    out = []
    for line in text.split("\n"):
        if INJECTION.search(line):
            report.injections_removed.append(line.strip()[:200])
            out.append("[removed: text that tried to instruct an AI]")
        else:
            out.append(line)
    return "\n".join(out)


def clean(text: str, report: GateReport) -> str:
    return strip_personal_data(strip_injections(text, report), report)


def has_injection(text: str) -> bool:
    return bool(INJECTION.search(text))
