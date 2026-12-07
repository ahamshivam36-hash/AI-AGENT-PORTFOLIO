# AI Agent Portfolio

A collection of applied AI engineering projects focused on retrieval grounding, structured batch processing, automated fact-checking, and human-in-the-loop (HITL) workflows.

**Tech Stack:** React · TypeScript · Vite · Tailwind CSS · shadcn/ui · Groq · Tavily

---

## Live Demos, Screenshots & Screen Recordings

All UI screenshots and full walkthrough screen recordings for the four projects are hosted on Google Drive:

* **[Open Full Portfolio Media Folder (Screenshots & Recordings)](https://drive.google.com/drive/folders/1-v3KSQqkdfGwlAGDbHFOHc4IseZsZyO7)**

| # | Project | Folder | Media Included |
|---|---|---|---|
| 01 | **Campus FAQ Agent** | `./01-campus-faq-agent` | UI Screenshots + Demo Recording |
| 02 | **Review Summariser** | `./02-review-summariser` | UI Screenshots + Demo Recording |
| 03 | **Research Brief Generator** | `./03-research-brief-generator` | UI Screenshots + Demo Recording |
| 04 | **Workflow Automation Agent** | `./04-workflow-automation-agent` | UI Screenshots + Demo Recording |

---

## Overview

| # | Project | Folder | Status | Core Engineering Focus |
|---|---|---|---|---|
| 01 | **Campus FAQ Agent** | `./01-campus-faq-agent` | Completed | Zero-temperature RAG, document chunk retrieval, strict refusal grounding |
| 02 | **Review Summariser** | `./02-review-summariser` | Completed | Batch thematic clustering, structured JSON output, prompt eval, HITL approval |
| 03 | **Research Brief Generator** | `./03-research-brief-generator` | Completed | Live web search, claim verification, verbatim quote matching, citation coverage |
| 04 | **Workflow Automation Agent** | `./04-workflow-automation-agent` | Completed | Multi-step tool execution, structured state transitions, exception handling |

---

## 01. Campus FAQ Agent (`./01-campus-faq-agent`)

A retrieval-augmented generation (RAG) assistant built to answer university policy, admissions, and campus operations questions strictly from verified institutional documents.

### Key Capabilities
* **Document-Grounded Q&A:** Retrieves relevant policy passages before generating answers so responses stay anchored to official campus guidelines.
* **Strict Refusal Grounding:** Explicitly declines out-of-scope or unsupported queries instead of hallucinating answers.
* **Transparent Source Attribution:** Displays the exact document sections used to construct each answer.

---

## 02. Review Summariser (`./02-review-summariser`)

A batch customer feedback intelligence and human-in-the-loop (HITL) response drafting workspace designed to process 100+ hospitality reviews into actionable themes and brand-safe replies.

### Key Capabilities
* **Batch Thematic Clustering:** Groups large sets of raw customer reviews into recurring sentiment themes and operational pain points using structured JSON schemas.
* **Automated Prompt Evaluation:** Scores generated outputs for tone consistency, policy compliance, and completeness.
* **Human-in-the-Loop (HITL) Approval Queue:** Allows reviewers to inspect, edit, approve, or reject AI-drafted responses before publication.

---

## 03. Research Brief Generator (`./03-research-brief-generator`)

An evidence-grounded research synthesis pipeline powered by Tavily live web search and Groq LLMs, engineered with strict citation enforcement and automated fact-checking.

### Key Capabilities
* **Multi-Stage Evidence Pipeline:** Searches live web sources, extracts structured claims with verbatim supporting quotes, and synthesizes executive briefs.
* **100% Quote & Citation Verification:** Cross-checks every synthesized claim against retrieved source text, automatically stripping unverified or unsupported statements.
* **Rate-Limit Aware Execution:** Manages free-tier token budgets with request pacing, reasoning-effort tuning, and an automated evaluation harness (`npm run eval`).

---

## 04. Workflow Automation Agent (`./04-workflow-automation-agent`)

An agent that checks a project tracker spreadsheet, flags exceptions and drafts a status note using LLM tool calling.

### Key Capabilities

- **Rule-based checks:** Six exception rules run in code, with schema-validated tool inputs and outputs.
- **Verified notes:** Figures in the AI-written note are checked against the computed results, and the note stays editable for human review.
- **Graceful fallback:** If the Groq API is unavailable or rate limited, a clearly labelled template note is produced.

---

## Running Any Project Locally

Each project is self-contained inside its numbered directory. Navigate into a project folder, install dependencies, and start the development server:

```bash
cd 01-campus-faq-agent
npm install
npm run dev