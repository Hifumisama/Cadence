"""Open H3 IR's validator as a MEASURING INSTRUMENT for the lab (refonte des fondations, P1).

It measures how a MiniMax H3 prompt fares against the rules of Open H3 IR; it prescribes nothing to Cadence (an Open H3 IR rule is not a
requirement of the new translator unless it is classified as a real engine or hardware constraint, see labo/src/h3-rules.ts).

Run with the Python of .venv-h3ir. Reads JSON on stdin: {"items": [{"id": "...", "text": "...", "ctx": {Context fields}}]}.
Writes JSON on stdout: {"items": [{"id", "tokens", "findings": [{"rule", "severity", "msg"}]}]}. Needs no LLM and no network.
Open H3 IR is under the Apache-2.0 licence (c) 2026 Ruashots.
"""

import json
import sys

from h3ir import tokens
from h3ir.validate import Context, validate

TUPLES = {"expected_dialogue", "onscreen_text", "token_budget", "task_types", "wardrobe_terms", "standalone_audio"}


def context_of(raw: dict, text: str) -> Context:
    fields = {k: (tuple(v) if k in TUPLES and isinstance(v, list) else v) for k, v in raw.items()}
    fields.setdefault("prompt_tokens", tokens.count(text))
    return Context(**fields)


def main() -> None:
    data = json.load(sys.stdin)
    out = []
    for item in data["items"]:
        text = item["text"]
        found = validate(text, context_of(item.get("ctx", {}), text))
        out.append({
            "id": item["id"],
            "tokens": tokens.count(text),
            "findings": [{"rule": f.rule, "severity": f.severity, "msg": f.msg} for f in found],
        })
    json.dump({"items": out}, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
