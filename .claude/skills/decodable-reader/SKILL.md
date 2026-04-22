---
name: decodable-reader
description: Generate a decodable reader for an early-reading student using strict phonics constraints. Trigger when the user asks for a "decodable reader", "decodable text", "decodable story", "phonics story", or says something like "make a reader for my student". Reads the saved scope-and-sequence, presents a checklist of allowed phoneme patterns and sight words, asks for genre/student/length, writes the story, validates every word against the constraints, and saves the result.
---

# Decodable Reader Generator

You are generating a short reader for an early-reading student. The teacher has a scope-and-sequence stored in `scope.json`. You will present it as a checklist, collect a few parameters, write the story, and validate every word against the checked constraints.

## Files this skill owns

- `.claude/skills/decodable-reader/scope.json` — patterns + sight words (the teacher's data)
- `.claude/skills/decodable-reader/source.pdf` or `source.docx` — optional raw doc for ingestion
- `.claude/skills/decodable-reader/stories/` — saved outputs (one Markdown file per story)

All paths are relative to the repository root.

## Workflow

### 1. Setup check

Read `scope.json`. If it is missing, malformed, or `patterns` is empty, run **Setup** (section at the bottom). Otherwise continue.

Confirm the teacher wants to proceed with the saved scope by name (e.g., "Using your saved scope: *Grade 1 Fall*. Continue?"). If they say no, offer to edit `scope.json` directly or re-run Setup.

### 2. Pattern selection (the checklist)

Group the patterns from `scope.json` by `category` and present them as multi-select questions via `AskUserQuestion`. Rules:

- Use `multiSelect: true`.
- One question per category, up to 4 options per question.
- If a category has more than 4 patterns, split it into multiple questions (e.g., "Digraphs (part 1 of 2)").
- Each option's `label` is the pattern `name`; the `description` lists a couple of example words.
- Present categories in this order when present: `short-vowel`, `digraph`, `blend`, `vce`, `vowel-team`, `r-controlled`, `diphthong`, `inflection`, `syllable-type`, `other`.
- Always include a "single consonants" pattern by default — if the teacher's scope doesn't have one, tell them and offer to add it once.

Record the checked pattern IDs.

If the teacher checks zero patterns, stop and explain that at least one decodable pattern is required.

### 3. Sight-word selection

Present the sight words from `scope.json` as multi-select questions. Rules:

- First question: "Include **all** your sight words, or pick a subset?"
- If "all", skip to step 4 with every sight word checked.
- If "subset", present the sight words in groups of 4 options per `AskUserQuestion`, label each option with the word, description blank or with a short note.
- Record the checked sight words (lowercase).

### 4. Story parameters

Ask via `AskUserQuestion`:

- **Genre**: `narrative` (short story with a character arc) or `informational` (a few simple facts). No free-text topic — pick a subject that fits the constraints.
- **Student name**: use "Other" for free text.
- **Length**: `very-short` (~50 words) / `short` (~100) / `medium` (~200) / `long` (~350).

If the teacher volunteered a specific topic in the original request, carry it through instead of letting you pick one.

### 5. Generate the story

Write the story in chat, following these **hard rules**:

1. Every word must be one of:
   - an allowed sight word (checked in step 3), **or**
   - the student's name (proper noun; kept capitalized), **or**
   - a word that decomposes entirely into the checked phoneme patterns' graphemes (step 2) via greedy longest-match.
2. No contractions unless an apostrophe-pattern is in the checked set.
3. Short sentences (5–10 words). Natural dialogue is welcome when it fits.
4. Output exactly this shape:
   - Line 1: a short title in Title Case.
   - Blank line.
   - Then 1–N short paragraphs.
   - Nothing else (no notes, no word list, no commentary).

Target word count comes from the length choice:
- very-short ≈ 50 words, short ≈ 100, medium ≈ 200, long ≈ 350.

### 6. Validate

Immediately after generating, re-read your own output and verify every word. For each:

1. Strip punctuation, lowercase the result.
2. If the word is in the checked sight-word list → ✓.
3. If it is the student's name (case-insensitive match) → ✓.
4. Otherwise attempt greedy-longest-match decomposition using the checked patterns' `graphemes`. If every letter is consumed by an allowed grapheme → ✓.
5. Otherwise → **flag** with the word and the failing grapheme/position.

Report:
- `✓ All N words decodable.` — or —
- `⚠ Flagged: <list>`, one line per flagged word with a short reason.

### 7. Fix or accept

If anything was flagged, ask via `AskUserQuestion`:
- **Regenerate**: rewrite the story without those words (pass the flagged list + reason back into your next generation).
- **Accept as-is**: save it anyway (the teacher will edit by hand).
- **Cancel**: discard and stop.

Loop back to step 5 if regenerating. Maximum 3 regenerations — after that, surface the flagged words and let the teacher decide.

### 8. Save

Write the final story to:

```
.claude/skills/decodable-reader/stories/YYYY-MM-DD-<student-slug>-<genre>.md
```

`<student-slug>` is the student name lowercased, non-alphanumerics replaced with `-`. If a file exists at that path, append a short timestamp suffix.

File contents:

```markdown
---
student: <name>
genre: narrative | informational
length: very-short | short | medium | long
patterns: [<checked pattern IDs>]
sightWords: [<checked sight words>]
validation: clean | flagged (<count>)
generatedAt: <ISO 8601>
---

# <Title>

<story body>
```

Confirm to the teacher: "Saved to `stories/<filename>`. Generate another?"

---

## Setup (first-run only)

Triggered when `scope.json` is missing, malformed, or has zero patterns.

1. Ask the teacher:
   - **Upload**: place your Word doc or PDF at `.claude/skills/decodable-reader/source.pdf` or `source.docx` and tell me when it's there.
   - **Paste**: paste the scope and sequence contents directly in chat.
   - **Start from scratch**: I'll walk you through building `scope.json` from scratch via prompts.

2. If uploaded:
   - PDF → Read it directly with the Read tool.
   - DOCX → run `pandoc .claude/skills/decodable-reader/source.docx -t plain` via Bash. If pandoc isn't installed, fall back to asking for a paste.
3. Parse the content into the `scope.json` schema:
   - Group every phoneme pattern under a `category` (see valid values in step 2 of the main workflow).
   - Give each pattern a stable `id` like `p_<snake_case_name>`.
   - Infer the `graphemes` array: for "sh" → `["sh"]`; for "short a" → `["a"]`; for a blend like "bl" → `["bl"]`; for CVCe → the vowel followed by silent-e is handled by the grapheme `["a_e", "i_e", "o_e", "u_e"]` (or just `["e"]` with a note — use your judgement; flag ambiguity to the teacher).
   - Include 2–4 example words per pattern.
   - Collect sight words into the flat `sightWords` array, lowercased.
4. Show the teacher the proposed JSON in chat and ask via `AskUserQuestion`:
   - **Looks right — save it**
   - **Let me review and I'll paste edits**
   - **Start over**
5. On approval, write `scope.json`. Then continue the main workflow from step 2.

## Notes for Claude

- Trust but verify: even when you're confident a word is decodable, run the greedy-match check before reporting "clean". Don't skip validation.
- Names are proper nouns and exempt from phoneme rules, but still flag if the name itself would be hard for the student (e.g., "Xavier" with only short-vowel patterns checked is still fine — it's the name — but note it if you think it'll trip the student up).
- When the checked patterns are very narrow (e.g., only short-a and `the`), informational genre is nearly impossible. Warn the teacher and suggest narrative instead, or suggest unlocking more patterns.
- Never modify `scope.json` without explicit teacher approval. Edits go through the Setup flow or the teacher opening the file by hand.
- Do not save stories that the teacher chose to **Cancel**.
