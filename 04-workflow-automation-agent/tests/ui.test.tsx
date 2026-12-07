// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DeskShell } from "../src/components/DeskShell";
import { ThemeProvider } from "../src/lib/theme";
import { OverviewPage } from "../src/pages/OverviewPage";
import { RunPage } from "../src/pages/RunPage";
import { todayISODate } from "../shared/format";

function renderWithProviders(ui: React.ReactElement, initialEntry = "/") {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <DeskShell>{ui}</DeskShell>
      </MemoryRouter>
    </ThemeProvider>
  );
}

describe("Exception Desk React UI", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ok: true,
          groqConfigured: false,
          model: "openai/gpt-oss-120b",
          maxFileBytes: 2097152,
          maxPromptTokens: 6000,
          sampleFixedAsOfDate: "2026-12-07",
        }),
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders / overview with all 6 deterministic rules and Try it CTA", () => {
    renderWithProviders(<OverviewPage />, "/");

    expect(
      screen.getByRole("heading", { level: 1 })
    ).toHaveTextContent(/Code checks every spreadsheet row/i);
    expect(screen.getByRole("link", { name: /Try it/i })).toHaveAttribute(
      "href",
      "/run"
    );
    const rulesTable = within(screen.getByRole("table"));
    expect(rulesTable.getByText("Missing owner")).toBeInTheDocument();
    expect(rulesTable.getByText("Invalid or missing date")).toBeInTheDocument();
    expect(rulesTable.getByText("Overdue and not done")).toBeInTheDocument();
    expect(rulesTable.getByText("Actual over budget")).toBeInTheDocument();
    expect(rulesTable.getByText("Duplicate ID")).toBeInTheDocument();
    expect(rulesTable.getByText("Unknown status")).toBeInTheDocument();
  });

  it("renders /run empty state with As of date defaulted to today and sample triggers", () => {
    renderWithProviders(<RunPage />, "/run");

    const dateInput = screen.getByLabelText("As of date") as HTMLInputElement;
    expect(dateInput.value).toBe(todayISODate());

    expect(
      screen.getByRole("button", { name: /Run Messy sample/i })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Run Clean sample/i })
    ).toBeTruthy();
    expect(screen.getByLabelText("Simulate Groq API failure")).toBeTruthy();
  });
});
