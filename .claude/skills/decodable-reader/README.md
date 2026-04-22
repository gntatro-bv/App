# Decodable Reader Generator

A Claude Code skill that writes short decodable readers using only the phonics patterns and sight words you have taught. No API key, no subscription beyond Claude Code itself.

## Three things to know

### 1. Load your scope and sequence once

The skill keeps your phonics scope-and-sequence in `scope.json` next to this README. A small sample list is pre-loaded so you can try the skill immediately.

When you're ready to use your own list, do one of:

- **Drop your file in this folder**: save it as `source.pdf` or `source.docx` (the name has to match), then run the skill and say you want to load it.
- **Paste it in chat**: run the skill, pick the paste option, and paste the contents.
- **Edit `scope.json` by hand**: open it in any editor. The file is plain JSON — see the shape below.

Whichever route you pick, you only do it once. After that, the skill uses the saved list every time.

### 2. Run the skill

Inside this repository in Claude Code, say any of:

- "Make a decodable reader"
- "I need a decodable text for [student]"
- "Generate a phonics story"

Claude will walk you through:

1. A checklist of your phoneme patterns (grouped by category)
2. A checklist of your sight words
3. Genre (narrative vs. informational), student name, length
4. The story itself
5. A validation pass that flags any word that doesn't match your checked constraints

You can regenerate, accept, or cancel at any point.

### 3. Find your saved stories

Every generated story lands in `stories/` as a Markdown file named like:

```
2026-04-22-avery-narrative.md
```

The top of each file records the student, genre, length, which patterns and sight words were checked, and whether validation came back clean. Below that is the story itself — copy it into whatever you use for printing.

## `scope.json` shape

```json
{
  "version": 1,
  "name": "Grade 1 Fall",
  "patterns": [
    {
      "id": "p_short_a",
      "category": "short-vowel",
      "name": "short a",
      "examples": ["cat", "map", "dad"],
      "graphemes": ["a"]
    }
  ],
  "sightWords": ["the", "a", "and", "is"]
}
```

Valid `category` values: `short-vowel`, `digraph`, `blend`, `vce`, `vowel-team`, `r-controlled`, `diphthong`, `inflection`, `syllable-type`, `other`.

`graphemes` is the list of letter combinations that count as decodable for this pattern. For "sh" it's `["sh"]`; for "short a" it's just `["a"]`; for a blend like "bl" it's `["bl"]`. The validator uses this list (plus your checked sight words and the student's name) to decide whether a word in the story is legal.

## Notes

- The scope file only stores what's been **taught**. Which of those are **unlocked for a given student** is something you check off each time you run the skill — the checklist is transient.
- If a generation repeatedly produces flagged words, try unlocking one or two more patterns or switching genre from informational to narrative.
- You can edit `scope.json` any time. The skill re-reads it on every run.
