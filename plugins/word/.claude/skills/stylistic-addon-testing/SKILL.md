---
name: stylistic-addon-testing
description: >
  Router skill for stylistic-addon testing docs.
  Trigger: When writing, reviewing, or refactoring tests, especially Office.js
  mocks, taskpane tests, and Word adapter regression coverage.
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "2.0"
---

# Skill: stylistic-addon-testing

This skill is a **router**, not the canonical testing spec.

## Canonical docs

- `docs/testing.md` — testing strategy, confidence tiers, mock discipline, and
  verification commands.
- `docs/linting-and-file-anatomy.md` — enforced `__tests__/` placement and test
  helper anatomy.
- `docs/troubleshooting.md` — real-host discrepancies and operational gotchas.
- `docs/replace-resolution-postmortem.md` — replace-resolution regression lessons.
- `docs/architecture.md` — current workflow and adapter contracts under test.

## Mandatory defaults

- Prefer behavior/contract tests over choreography tests.
- Real Word beats fake GREEN.
- Keep strict Office.js mocks when the bug lives at the host boundary.
- Put tests under sibling `__tests__/` directories.
- Use Bun commands for examples and verification.

## Block-level proposal regression (Word)

- Before changing proposal update OOXML, read `docs/troubleshooting.md` for
  "No se pudo cambiar la propuesta. La sugerencia sigue como estaba."
- Real Word can return an operational wrapper as block-level `w:sdtContent`:
  a whole `w:p` with attributes and `w:pPr`, with custom XML range markers both
  outside and inside the paragraph.
- Cover both inline and block wrapper shapes through the public
  `UpdateSuggestionCommand` path. Assert no nested `w:p`, preserved paragraph
  attributes/`w:pPr`, inherited namespace declarations that parse as real XML,
  both marker layers, track changes, formatting, consecutive edits, explicit
  fail-closed rejection of unsupported block siblings and unrelated revisions
  outside the tagged replacement or nested in deleted text, untracked text in or
  beside the mark, and allowlisted failure logging with no host
  messages or document text.
- Why the previous fixtures missed it: `buildPackage` always wraps inline
  children in one `w:p`, so no fixture could represent a block-level wrapper.

If testing guidance evolves, update `/docs` first and keep this skill as a short
entrypoint.
