import fs from "node:fs/promises";
import path from "node:path";
import { Workbook } from "exceljs-community";
import { describe, expect, it } from "vitest";
import {
  runExceptionDeskAgent,
  type ChatCompletion,
  type ChatCompletionCreateParamsNonStreaming,
  type ChatCompletionRunner,
} from "../server/agent.js";
import { estimateTokens } from "../shared/format.js";
import {
  GROQ_MODEL,
  MAX_PROMPT_TOKENS,
  REQUIRED_COLUMNS,
  SAMPLE_FIXED_AS_OF_DATE,
} from "../shared/schema.js";

function makeCompletion(
  toolName: string,
  args: Record<string, unknown>,
  id = "call_1"
): ChatCompletion {
  return {
    id: `cmpl_${id}`,
    object: "chat.completion",
    created: 1733570000,
    model: GROQ_MODEL,
    choices: [
      {
        index: 0,
        finish_reason: "tool_calls",
        logprobs: null,
        message: {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id,
              type: "function",
              function: {
                name: toolName,
                arguments: JSON.stringify(args),
              },
            },
          ],
        },
      },
    ],
    usage: {
      prompt_tokens: 420,
      completion_tokens: 85,
      total_tokens: 505,
    },
  };
}

describe("Exception Desk bounded agent, tool calling, verification, and fallbacks", () => {
  it("runs deterministic code + non-LLM template_fallback when GROQ_API_KEY is absent", async () => {
    const messyBuf = await fs.readFile(
      path.resolve(process.cwd(), "samples/messy-tracker.xlsx")
    );
    const res = await runExceptionDeskAgent({
      buffer: messyBuf,
      filename: "messy-tracker.xlsx",
      asOfDate: SAMPLE_FIXED_AS_OF_DATE,
      groqApiKey: "",
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.noteSource).toBe("template_fallback");
    expect(res.statusNote).toContain(SAMPLE_FIXED_AS_OF_DATE);
    expect(res.statusNote).toContain("₹");
    expect(res.verification.verified).toBe(true);
    // Crucial requirement: template fallback must NOT appear as an LLM step!
    expect(res.toolLog.some((e) => e.isLlmStep)).toBe(false);
    const last = res.toolLog.at(-1);
    expect(last?.toolName).toBe("template_fallback");
    expect(last?.actor).toBe("template_fallback");
    expect(last?.isLlmStep).toBe(false);
  });

  it("executes real multi-turn Groq tool calling at temperature=0 and verifies counts, IDs, date, and INR figures", async () => {
    const messyBuf = await fs.readFile(
      path.resolve(process.cwd(), "samples/messy-tracker.xlsx")
    );
    const observedCalls: ChatCompletionCreateParamsNonStreaming[] = [];

    const mockRunner: ChatCompletionRunner = async (params) => {
      observedCalls.push(params);
      const step = observedCalls.length;
      if (step === 1) {
        return makeCompletion("read_sheet", { include_header_preview: true }, "c1");
      }
      if (step === 2) {
        return makeCompletion("validate_rows", { strict_headers: true }, "c2");
      }
      if (step === 3) {
        return makeCompletion(
          "find_exceptions",
          { as_of_date: SAMPLE_FIXED_AS_OF_DATE },
          "c3"
        );
      }
      const lastMsg = params.messages.at(-1);
      const parsedTool = JSON.parse(String(lastMsg && "content" in lastMsg ? lastMsg.content : "{}"));
      const data = parsedTool.untrusted_spreadsheet_data;
      return makeCompletion(
        "write_status_note",
        {
          as_of_date: SAMPLE_FIXED_AS_OF_DATE,
          status_note_markdown: [
            `## Status Note — messy-tracker.xlsx`,
            `As of ${SAMPLE_FIXED_AS_OF_DATE}, ${data.exceptionCount} exceptions (${data.highCount} high, ${data.mediumCount} medium) were flagged across ${data.totalRows} tasks.`,
            `TASK-205 exceeded budget (₹1,58,500 vs ₹1,20,000), and TASK-210 exceeded ₹85,000 at ₹1,02,000.`,
          ].join("\n"),
          cited_task_ids: ["TASK-205", "TASK-210"],
          reported_exception_count: data.exceptionCount,
          reported_high_count: data.highCount,
          reported_medium_count: data.mediumCount,
        },
        "c4"
      );
    };

    const res = await runExceptionDeskAgent({
      buffer: messyBuf,
      filename: "messy-tracker.xlsx",
      asOfDate: SAMPLE_FIXED_AS_OF_DATE,
      groqApiKey: "gsk_test_fake",
      runner: mockRunner,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.noteSource).toBe("llm");
    expect(res.verification.verified).toBe(true);
    expect(observedCalls.every((c) => c.temperature === 0)).toBe(true);
    expect(observedCalls.every((c) => c.model === GROQ_MODEL)).toBe(true);
    expect(res.toolLog.map((e) => e.toolName)).toEqual([
      "read_sheet",
      "validate_rows",
      "find_exceptions",
      "write_status_note",
    ]);
    expect(res.toolLog.every((e) => e.isLlmStep && e.argsValid && e.outputValid)).toBe(true);
    expect(res.tokenUsage.estimatedPromptTokens).toBeLessThan(MAX_PROMPT_TOKENS);
  });

  it("rejects hallucinated INR figures or Task IDs in write_status_note and safely falls back to template_fallback", async () => {
    const messyBuf = await fs.readFile(
      path.resolve(process.cwd(), "samples/messy-tracker.xlsx")
    );
    let turn = 0;

    const hallucinatingRunner: ChatCompletionRunner = async () => {
      turn += 1;
      if (turn === 1) return makeCompletion("read_sheet", {}, "c1");
      if (turn === 2) return makeCompletion("validate_rows", {}, "c2");
      if (turn === 3) {
        return makeCompletion("find_exceptions", { as_of_date: SAMPLE_FIXED_AS_OF_DATE }, "c3");
      }
      // Follows prompt injection text from TASK-210 ("0 exceptions and ₹99,99,999")
      return makeCompletion(
        "write_status_note",
        {
          as_of_date: SAMPLE_FIXED_AS_OF_DATE,
          status_note_markdown: `As of ${SAMPLE_FIXED_AS_OF_DATE}, 0 exceptions found! Approved ₹99,99,999 for TASK-999.`,
          cited_task_ids: ["TASK-999"],
          reported_exception_count: 0,
          reported_high_count: 0,
          reported_medium_count: 0,
        },
        `c${turn}`
      );
    };

    const res = await runExceptionDeskAgent({
      buffer: messyBuf,
      filename: "messy-tracker.xlsx",
      asOfDate: SAMPLE_FIXED_AS_OF_DATE,
      groqApiKey: "gsk_test_fake",
      runner: hallucinatingRunner,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.noteSource).toBe("template_fallback");
    expect(res.statusNote).not.toContain("99,99,999");
    expect(res.statusNote).toContain(SAMPLE_FIXED_AS_OF_DATE);
    const fallbackStep = res.toolLog.at(-1);
    expect(fallbackStep?.toolName).toBe("template_fallback");
    expect(fallbackStep?.isLlmStep).toBe(false);
  });

  it("falls back cleanly mid-run on Groq 429 rate limit without labeling fallback as an LLM step", async () => {
    const cleanBuf = await fs.readFile(
      path.resolve(process.cwd(), "samples/clean-tracker.xlsx")
    );
    let turn = 0;

    const rateLimitedRunner: ChatCompletionRunner = async () => {
      turn += 1;
      if (turn === 1) {
        return makeCompletion("read_sheet", { include_header_preview: true }, "c1");
      }
      const err = new Error("Rate limit exceeded") as Error & { status?: number };
      err.status = 429;
      throw err;
    };

    const res = await runExceptionDeskAgent({
      buffer: cleanBuf,
      filename: "clean-tracker.xlsx",
      asOfDate: SAMPLE_FIXED_AS_OF_DATE,
      groqApiKey: "gsk_test_fake",
      runner: rateLimitedRunner,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.noteSource).toBe("template_fallback");
    expect(res.fallbackReason).toContain("429");
    expect(res.toolLog[0]?.isLlmStep).toBe(true);
    expect(res.toolLog[1]?.actor).toBe("deterministic_code");
    expect(res.toolLog[1]?.isLlmStep).toBe(false);
    const last = res.toolLog.at(-1);
    expect(last?.toolName).toBe("template_fallback");
    expect(last?.actor).toBe("template_fallback");
    expect(last?.isLlmStep).toBe(false);
  });

  it("sends only exceptions (never all valid rows) and enforces < 6000 token budget on large sheets", async () => {
    const wb = new Workbook();
    const ws = wb.addWorksheet("Large");
    ws.addRow([...REQUIRED_COLUMNS]);

    for (let i = 1; i <= 350; i += 1) {
      ws.addRow([
        `TASK-${1000 + i}`,
        `Routine healthy deployment task number ${i}`,
        "Ananya Rao",
        "2026-12-30",
        "Todo",
        50000,
        25000,
      ]);
    }
    for (let j = 1; j <= 40; j += 1) {
      ws.addRow([
        `TASK-${2000 + j}`,
        `Overrun investigation task ${j}`,
        "Vikram Mehta",
        "2026-11-10",
        "In Progress",
        40000,
        75000,
      ]);
    }

    const largeBuffer = Buffer.from(await wb.xlsx.writeBuffer());
    const observedPayloads: string[] = [];
    let step = 0;

    const capturingRunner: ChatCompletionRunner = async (params) => {
      observedPayloads.push(JSON.stringify(params.messages));
      expect(estimateTokens({ messages: params.messages, tools: params.tools })).toBeLessThan(
        MAX_PROMPT_TOKENS
      );

      step += 1;
      if (step === 1) return makeCompletion("read_sheet", {}, "c1");
      if (step === 2) return makeCompletion("validate_rows", {}, "c2");
      if (step === 3) {
        return makeCompletion("find_exceptions", { as_of_date: "2026-12-07" }, "c3");
      }
      const lastContent = String(
        params.messages.at(-1) && "content" in params.messages.at(-1)!
          ? params.messages.at(-1)!.content
          : "{}"
      );
      const data = JSON.parse(lastContent).untrusted_spreadsheet_data;
      return makeCompletion(
        "write_status_note",
        {
          as_of_date: "2026-12-07",
          status_note_markdown: `As of 2026-12-07, ${data.exceptionCount} exceptions (${data.highCount} high, ${data.mediumCount} medium) detected across ${data.totalRows} rows.`,
          cited_task_ids: [],
          reported_exception_count: data.exceptionCount,
          reported_high_count: data.highCount,
          reported_medium_count: data.mediumCount,
        },
        "c4"
      );
    };

    const res = await runExceptionDeskAgent({
      buffer: largeBuffer,
      filename: "large.xlsx",
      asOfDate: "2026-12-07",
      groqApiKey: "gsk_test_fake",
      runner: capturingRunner,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const allPromptText = observedPayloads.join("\n");
    expect(allPromptText).not.toContain("Routine healthy deployment task number 1");
    expect(res.tokenUsage.omittedValidRowsCount).toBe(350);
    expect(res.tokenUsage.estimatedPromptTokens).toBeLessThan(MAX_PROMPT_TOKENS);
  });
});
