import {
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentIcon,
  DocumentArrowUpIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  SparklesIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { formatINR, todayISODate } from "@shared/format";
import {
  AuditErrorResponseSchema,
  MAX_FILE_BYTES,
  REQUIRED_COLUMNS,
  SAMPLE_DATASETS,
  SAMPLE_FIXED_AS_OF_DATE,
  StreamEventSchema,
  type AuditErrorResponse,
  type AuditSuccessResponse,
  type LogActor,
  type SampleId,
  type Severity,
  type ToolLogEntry,
  type ToolName,
} from "@shared/schema";

type ActiveSource =
  | { kind: "sample"; sampleId: SampleId; label: string; filename: string }
  | { kind: "file"; file: File; filename: string };

type RunPhase =
  | { status: "empty" }
  | {
      status: "running";
      source: ActiveSource;
      asOfDate: string;
      inFlight: {
        step: number;
        toolName: ToolName;
        actor: LogActor;
        isLlmStep: boolean;
        label: string;
      } | null;
      log: ToolLogEntry[];
    }
  | { status: "success"; source: ActiveSource; data: AuditSuccessResponse }
  | { status: "error"; source: ActiveSource; error: AuditErrorResponse };

const IDLE_PIPELINE: Array<{
  step: number;
  toolName: ToolName;
  description: string;
}> = [
  {
    step: 1,
    toolName: "read_sheet",
    description: "Inspect extension, file size (<= 2 MB), headers, and row count.",
  },
  {
    step: 2,
    toolName: "validate_rows",
    description: "Verify required columns and normalize INR (₹) & dates.",
  },
  {
    step: 3,
    toolName: "find_exceptions",
    description: "Evaluate rules R1–R6 in code against the As-of date.",
  },
  {
    step: 4,
    toolName: "write_status_note",
    description: "Draft verified note via Groq tool call or non-LLM template fallback.",
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function actorBadge(entry: { actor: LogActor; isLlmStep: boolean }) {
  if (entry.isLlmStep && entry.actor === "llm_tool_call") {
    return <Badge variant="llm">LLM Tool Call</Badge>;
  }
  if (entry.actor === "template_fallback") {
    return <Badge variant="medium">Template Fallback · Non-LLM</Badge>;
  }
  return <Badge variant="neutral">Deterministic Code</Badge>;
}

function errorHeading(code: AuditErrorResponse["errorCode"]): string {
  switch (code) {
    case "WRONG_FILE_TYPE":
      return "Unsupported file type";
    case "FILE_TOO_LARGE":
      return "File exceeds 2 MB size limit";
    case "MISSING_COLUMNS":
      return "Missing required spreadsheet columns";
    case "EMPTY_SHEET":
      return "Spreadsheet has no task rows";
    case "INVALID_REQUEST":
      return "Invalid audit parameters";
    default:
      return "Unable to parse spreadsheet";
  }
}

export function RunPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [asOfDate, setAsOfDate] = useState<string>(() => todayISODate());
  const [isSampleDateLocked, setIsSampleDateLocked] = useState(false);
  const [simulateApiFailure, setSimulateApiFailure] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [phase, setPhase] = useState<RunPhase>({ status: "empty" });
  const [severityFilter, setSeverityFilter] = useState<"all" | Severity>("all");
  const [noteDraft, setNoteDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const activeRunIdRef = useRef(0);

  const executeAudit = useCallback(
    async (
      source: ActiveSource,
      targetDate: string,
      forceFallback: boolean
    ) => {
      const requestToken = ++activeRunIdRef.current;
      setCopied(false);
      setSeverityFilter("all");

      // Immediate client-side size guard before uploading > 2 MB files
      if (source.kind === "file" && source.file.size > MAX_FILE_BYTES) {
        const sizeErr = AuditErrorResponseSchema.parse({
          ok: false,
          errorCode: "FILE_TOO_LARGE",
          message: `"${source.filename}" is ${formatBytes(source.file.size)}, which exceeds the 2 MB limit.`,
          details: {
            maxBytes: MAX_FILE_BYTES,
            actualBytes: source.file.size,
          },
          toolLog: [
            {
              step: 1,
              toolName: "read_sheet",
              actor: "deterministic_code",
              isLlmStep: false,
              status: "failed",
              durationMs: 1,
              argsValid: true,
              outputValid: true,
              summary: `Rejected before upload: ${formatBytes(source.file.size)} exceeds 2 MB cap.`,
            },
          ],
        });
        setPhase({ status: "error", source, error: sizeErr });
        return;
      }

      setPhase({
        status: "running",
        source,
        asOfDate: targetDate,
        inFlight: null,
        log: [],
      });

      try {
        let response: Response;
        if (source.kind === "sample") {
          response = await fetch("/api/audit/stream", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sampleId: source.sampleId,
              asOfDate: targetDate,
              simulateApiFailure: forceFallback,
            }),
          });
        } else {
          const form = new FormData();
          form.append("file", source.file);
          form.append("asOfDate", targetDate);
          form.append("simulateApiFailure", String(forceFallback));
          response = await fetch("/api/audit/stream", {
            method: "POST",
            body: form,
          });
        }

        if (requestToken !== activeRunIdRef.current) return;

        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || contentType.includes("application/json")) {
          const json = await response.json();
          const parsedErr = AuditErrorResponseSchema.safeParse(json);
          if (parsedErr.success) {
            setPhase({ status: "error", source, error: parsedErr.data });
            return;
          }
          setPhase({
            status: "error",
            source,
            error: {
              ok: false,
              errorCode: response.status === 413 ? "FILE_TOO_LARGE" : "PARSE_ERROR",
              message:
                typeof json?.message === "string"
                  ? json.message
                  : `Request failed with HTTP ${response.status}.`,
              toolLog: [],
            },
          });
          return;
        }

        if (!response.body) {
          throw new Error("Server returned an empty response stream.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamedLog: ToolLogEntry[] = [];

        while (true) {
          const { done, value } = await reader.read();
          if (requestToken !== activeRunIdRef.current) return;
          if (value) {
            buffer += decoder.decode(value, { stream: !done });
          }

          let newlineIndex = buffer.indexOf("\n");
          while (newlineIndex !== -1) {
            const rawLine = buffer.slice(0, newlineIndex).trim();
            buffer = buffer.slice(newlineIndex + 1);
            newlineIndex = buffer.indexOf("\n");

            if (!rawLine) continue;
            const eventParsed = StreamEventSchema.safeParse(JSON.parse(rawLine));
            if (!eventParsed.success) continue;

            const evt = eventParsed.data;
            if (evt.type === "step_started") {
              setPhase({
                status: "running",
                source,
                asOfDate: targetDate,
                inFlight: {
                  step: evt.step,
                  toolName: evt.toolName,
                  actor: evt.actor,
                  isLlmStep: evt.isLlmStep,
                  label: evt.label,
                },
                log: streamedLog,
              });
            } else if (evt.type === "step_completed") {
              streamedLog = [...streamedLog, evt.entry];
              setPhase({
                status: "running",
                source,
                asOfDate: targetDate,
                inFlight: null,
                log: streamedLog,
              });
            } else if (evt.type === "result") {
              if (evt.payload.ok) {
                setNoteDraft(evt.payload.statusNote);
                setPhase({ status: "success", source, data: evt.payload });
              } else {
                setPhase({ status: "error", source, error: evt.payload });
              }
              return;
            }
          }

          if (done) break;
        }
      } catch (err) {
        if (requestToken !== activeRunIdRef.current) return;
        setPhase({
          status: "error",
          source,
          error: {
            ok: false,
            errorCode: "PARSE_ERROR",
            message:
              err instanceof Error
                ? `Network or stream failure: ${err.message}`
                : "Failed to complete audit run.",
            toolLog: [],
          },
        });
      }
    },
    []
  );

  const handleSelectSample = (sampleId: SampleId) => {
    const info = SAMPLE_DATASETS.find((s) => s.id === sampleId);
    if (!info) return;
    setAsOfDate(SAMPLE_FIXED_AS_OF_DATE);
    setIsSampleDateLocked(true);
    void executeAudit(
      {
        kind: "sample",
        sampleId,
        label: info.label,
        filename: info.filename,
      },
      SAMPLE_FIXED_AS_OF_DATE,
      simulateApiFailure
    );
  };

  const handleFile = (file: File) => {
    const effectiveDate = isSampleDateLocked ? todayISODate() : asOfDate;
    if (isSampleDateLocked) {
      setAsOfDate(effectiveDate);
      setIsSampleDateLocked(false);
    }
    void executeAudit(
      { kind: "file", file, filename: file.name },
      effectiveDate,
      simulateApiFailure
    );
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleRerun = () => {
    if (phase.status === "empty") return;
    void executeAudit(phase.source, asOfDate, simulateApiFailure);
  };

  const handleClear = () => {
    activeRunIdRef.current += 1;
    setPhase({ status: "empty" });
    setNoteDraft("");
    setCopied(false);
    setSeverityFilter("all");
    setIsSampleDateLocked(false);
    setAsOfDate(todayISODate());
  };

  const handleCopyNote = async () => {
    if (!noteDraft) return;
    try {
      await navigator.clipboard.writeText(noteDraft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback selection copy
      const el = document.getElementById("status-note-editor") as HTMLTextAreaElement | null;
      el?.select();
    }
  };

  const handleDownloadNote = () => {
    if (phase.status !== "success") return;
    const base = phase.data.summary.filename.replace(/\.[^.]+$/, "");
    const downloadName = `${base}-status-note-${phase.data.summary.asOfDate}.md`;
    const blob = new Blob([noteDraft], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentLog: ToolLogEntry[] =
    phase.status === "running"
      ? phase.log
      : phase.status === "success"
        ? phase.data.toolLog
        : phase.status === "error"
          ? phase.error.toolLog
          : [];

  const filteredExceptions =
    phase.status === "success"
      ? phase.data.exceptions.filter((ex) =>
          severityFilter === "all" ? true : ex.severity === severityFilter
        )
      : [];

  const noteEdited =
    phase.status === "success" && noteDraft !== phase.data.statusNote;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Top Workbench Control Strip */}
      <section
        aria-label="Spreadsheet audit controls"
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-2xl">
              Exception Desk Workbench
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Run a built-in sample tracker or upload a <span className="font-mono-data text-xs">.xlsx</span> /{" "}
              <span className="font-mono-data text-xs">.csv</span> spreadsheet (INR ₹).
            </p>
          </div>

          {/* As-of date + Simulate fallback + Run controls */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="as-of-date"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  As of date
                </label>
                {isSampleDateLocked && (
                  <span className="text-xs text-[var(--accent-tint-text)] font-medium">
                    (Sample fixed date)
                  </span>
                )}
              </div>
              <Input
                id="as-of-date"
                type="date"
                value={asOfDate}
                onChange={(e) => {
                  setAsOfDate(e.target.value);
                  setIsSampleDateLocked(false);
                }}
                disabled={phase.status === "running"}
                className="w-40 font-mono-data text-xs"
              />
            </div>

            <div className="flex min-h-10 items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5">
              <Switch
                id="simulate-api-failure"
                checked={simulateApiFailure}
                onCheckedChange={setSimulateApiFailure}
                disabled={phase.status === "running"}
                aria-label="Simulate Groq API failure"
              />
              <label
                htmlFor="simulate-api-failure"
                className="cursor-pointer text-xs font-medium text-[var(--text-secondary)] select-none"
              >
                Simulate API failure
              </label>
            </div>

            {phase.status !== "empty" && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={handleRerun}
                  disabled={phase.status === "running"}
                >
                  <ArrowPathIcon
                    className={cn(
                      "h-4 w-4",
                      phase.status === "running" && "animate-spin"
                    )}
                    aria-hidden="true"
                  />
                  <span>Re-run</span>
                </Button>
                <Button
                  variant="ghost"
                  onClick={handleClear}
                  disabled={phase.status === "running"}
                >
                  <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Clear</span>
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Samples + Dropzone row */}
        <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-4 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-2">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Fictional sample datasets (As of {SAMPLE_FIXED_AS_OF_DATE})
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SAMPLE_DATASETS.map((sample) => {
                const isSelected =
                  phase.status !== "empty" &&
                  phase.source.kind === "sample" &&
                  phase.source.sampleId === sample.id;

                return (
                  <div
                    key={sample.id}
                    className={cn(
                      "flex flex-col justify-between rounded-lg border p-2.5 transition-colors duration-150",
                      isSelected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-tint)]/55"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 hover:border-[var(--border-strong)]"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSample(sample.id)}
                      disabled={phase.status === "running"}
                      className="text-left cursor-pointer disabled:cursor-not-allowed"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {sample.label}
                        </span>
                        <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
                          .{sample.format}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {sample.expectedOutcome}
                      </p>
                    </button>
                    <div className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-1 text-xs">
                      <span className="font-mono-data truncate text-[var(--text-muted)]">
                        {sample.filename}
                      </span>
                      <a
                        href={`/api/samples/${sample.id}/download`}
                        aria-label={`Download ${sample.filename}`}
                        className="inline-flex min-h-7 min-w-11 items-center justify-end gap-1 px-2 -mr-1.5 font-medium text-[var(--accent-tint-text)] hover:underline"
                        title={`Download ${sample.filename}`}
                      >
                        <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Get</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Drag and Drop File Input */}
          <div className="lg:col-span-6 space-y-2">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Or upload your own tracker
            </p>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={cn(
                "flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-3 text-center transition-colors duration-150 sm:flex-row sm:justify-between sm:text-left",
                dragActive
                  ? "border-[var(--accent-primary)] bg-[var(--accent-tint)]/55"
                  : "border-[var(--border-strong)] bg-[var(--bg-canvas)]/55"
              )}
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]">
                  <DocumentArrowUpIcon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Drop a <span className="font-mono-data text-xs">.xlsx</span> or{" "}
                    <span className="font-mono-data text-xs">.csv</span> tracker here
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Max 2 MB · Required: {REQUIRED_COLUMNS.join(", ")}
                  </p>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Upload spreadsheet file"
              />
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={phase.status === "running"}
              >
                Choose file
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Workbench */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Empty / Running Skeleton / Error / Audit Metrics & Exceptions */}
        <div className="lg:col-span-7 space-y-5">
          {phase.status === "empty" && (
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-tint)] text-[var(--accent-tint-text)]">
                  <SparklesIcon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">
                    Select a sample or upload a spreadsheet to start
                  </h2>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Exception Desk parses your workbook, checks all seven required columns, flags row-level exceptions in TypeScript using INR (₹), and streams each tool call live on the right.
                  </p>
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Required column headers
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {REQUIRED_COLUMNS.map((col) => (
                    <Badge key={col} variant="neutral" className="font-mono-data">
                      {col}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button onClick={() => handleSelectSample("messy")}>
                  Run Messy sample (all 6 rules)
                </Button>
                <Button variant="outline" onClick={() => handleSelectSample("clean")}>
                  Run Clean sample (0 exceptions)
                </Button>
              </div>
            </section>
          )}

          {phase.status === "running" && (
            <section
              aria-live="polite"
              className="space-y-5"
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[1, 2, 3, 4].map((slot) => (
                  <div
                    key={slot}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2"
                  >
                    <div className="h-3 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
                    <div className="h-6 w-16 animate-pulse rounded bg-[var(--bg-subtle)]" />
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="h-4 w-44 animate-pulse rounded bg-[var(--bg-subtle)]" />
                  <span className="font-mono-data text-xs text-[var(--text-muted)]">
                    Running {phase.source.filename}…
                  </span>
                </div>
                {[1, 2, 3, 4, 5].map((row) => (
                  <div
                    key={row}
                    className="h-9 w-full animate-pulse rounded-md bg-[var(--bg-subtle)]"
                  />
                ))}
              </div>
            </section>
          )}

          {phase.status === "error" && (
            <section
              role="alert"
              className="rounded-xl border border-[var(--sev-high-border)] bg-[var(--sev-high-bg)] p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <ExclamationCircleIcon
                  className="mt-0.5 h-6 w-6 shrink-0 text-[var(--sev-high-text)]"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[var(--sev-high-text)]">
                      {errorHeading(phase.error.errorCode)}
                    </h2>
                    <Badge variant="high" className="font-mono-data">
                      {phase.error.errorCode}
                    </Badge>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                    {phase.error.message}
                  </p>
                </div>
              </div>

              {phase.error.details?.missingColumns &&
                phase.error.details.missingColumns.length > 0 && (
                  <div className="border-t border-[var(--sev-high-border)] pt-4 space-y-3">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[var(--sev-high-text)]">
                        Missing columns
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {phase.error.details.missingColumns.map((col) => (
                          <Badge key={col} variant="high" className="font-mono-data">
                            {col}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    {phase.error.details.detectedHeaders && (
                      <div className="space-y-1.5 border-t border-[var(--sev-high-border)] pt-3">
                        <p className="text-xs font-semibold text-[var(--text-secondary)]">
                          Detected headers in {phase.source.filename}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {phase.error.details.detectedHeaders.map((hdr) => (
                            <Badge key={hdr} variant="neutral" className="font-mono-data">
                              {hdr}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Upload another file
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleSelectSample("messy")}
                >
                  Try Messy sample instead
                </Button>
              </div>
            </section>
          )}

          {phase.status === "success" && (
            <section className="space-y-5">
              {/* API Failure / Template Fallback Banner */}
              {phase.data.noteSource === "template_fallback" && (
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-xl border border-[var(--sev-med-border)] bg-[var(--sev-med-bg)] p-4"
                >
                  <ExclamationTriangleIcon
                    className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sev-med-text)]"
                    aria-hidden="true"
                  />
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-[var(--sev-med-text)]">
                      Template fallback produced the status note (non-LLM)
                    </p>
                    <p className="text-[var(--text-primary)]">
                      {phase.data.fallbackReason ??
                        "Groq LLM was unavailable; deterministic rules still evaluated every row accurately."}
                    </p>
                  </div>
                </div>
              )}

              {/* 4-Metric Summary Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Total Rows
                  </p>
                  <p className="mt-1 font-mono-data text-2xl font-bold text-[var(--text-primary)]">
                    {phase.data.summary.totalRows}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Clean Rows
                  </p>
                  <p className="mt-1 font-mono-data text-2xl font-bold text-[var(--sev-ok-text)]">
                    {phase.data.summary.validRows}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Exceptions
                  </p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono-data text-2xl font-bold text-[var(--text-primary)]">
                      {phase.data.summary.exceptionCount}
                    </span>
                    <span className="font-mono-data text-xs text-[var(--text-secondary)]">
                      {phase.data.summary.highCount}H · {phase.data.summary.mediumCount}M
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    LLM Prompt Tokens
                  </p>
                  {phase.data.noteSource === "llm" ? (
                    <p className="mt-1 font-mono-data text-xl font-bold text-[var(--text-primary)]">
                      {phase.data.tokenUsage.estimatedPromptTokens}{" "}
                      <span className="text-xs font-normal text-[var(--text-muted)]">
                        / {phase.data.tokenUsage.maxBudgetTokens}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-1.5 text-sm font-semibold text-[var(--sev-med-text)]">
                      0 · Fallback
                    </p>
                  )}
                </div>
              </div>

              {/* Clean vs Exceptions Table */}
              {phase.data.exceptions.length === 0 ? (
                <div className="rounded-xl border border-[var(--sev-ok-border)] bg-[var(--sev-ok-bg)] p-6 space-y-3">
                  <div className="flex items-start gap-3">
                    <CheckCircleIcon
                      className="mt-0.5 h-6 w-6 shrink-0 text-[var(--sev-ok-text)]"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <h2 className="text-lg font-bold text-[var(--sev-ok-text)]">
                        No exceptions found
                      </h2>
                      <p className="text-sm text-[var(--text-primary)]">
                        All {phase.data.summary.totalRows} tasks in{" "}
                        <span className="font-mono-data">{phase.data.summary.filename}</span> passed all six deterministic rules as of{" "}
                        <span className="font-mono-data font-semibold">
                          {phase.data.summary.asOfDate}
                        </span>
                        .
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 border-t border-[var(--sev-ok-border)] pt-3 text-xs font-mono-data text-[var(--text-primary)]">
                    <span>
                      Total Budget: {formatINR(phase.data.summary.totalBudgetInr)}
                    </span>
                    <span>
                      Total Actual: {formatINR(phase.data.summary.totalActualInr)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3">
                    <div className="space-y-0.5">
                      <h2 className="text-sm font-bold text-[var(--text-primary)]">
                        Flagged Exceptions
                      </h2>
                      <p className="font-mono-data text-xs text-[var(--text-muted)]">
                        {phase.data.summary.filename} · As of {phase.data.summary.asOfDate} · Budget {formatINR(phase.data.summary.totalBudgetInr)} / Actual {formatINR(phase.data.summary.totalActualInr)}
                      </p>
                    </div>

                    <div
                      role="group"
                      aria-label="Filter exceptions by severity"
                      className="flex items-center gap-1.5"
                    >
                      {(["all", "high", "medium"] as const).map((level) => {
                        const active = severityFilter === level;
                        const count =
                          level === "all"
                            ? phase.data.summary.exceptionCount
                            : level === "high"
                              ? phase.data.summary.highCount
                              : phase.data.summary.mediumCount;
                        return (
                          <button
                            key={level}
                            type="button"
                            onClick={() => setSeverityFilter(level)}
                            className={cn(
                              "min-h-8 cursor-pointer rounded-full border px-3 text-xs font-medium capitalize transition-colors duration-150",
                              active
                                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-fg)]"
                                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                            )}
                          >
                            {level} ({count})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mobile exception list (all details visible without horizontal scrolling) */}
                  <ul className="sm:hidden divide-y divide-[var(--border-subtle)]">
                    {filteredExceptions.map((ex) => (
                      <li key={ex.id} className="p-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant={ex.severity}>
                              {ex.severity === "high" ? "High" : "Medium"}
                            </Badge>
                            <span className="font-mono-data text-xs font-semibold text-[var(--text-secondary)]">
                              Row #{ex.rowNumber}
                            </span>
                            <span className="font-mono-data text-xs font-medium whitespace-nowrap text-[var(--text-primary)]">
                              {ex.taskId || "—"}
                            </span>
                          </div>
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {ex.ruleLabel}
                          </span>
                        </div>
                        <p className="text-sm text-[var(--text-secondary)]">
                          {ex.detail}
                        </p>
                        {ex.task && (
                          <p className="text-xs text-[var(--text-muted)]">
                            Task: {ex.task}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  <div className="hidden sm:block">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="w-24">Severity</TableHead>
                          <TableHead className="w-16">Row</TableHead>
                          <TableHead className="w-28 whitespace-nowrap">Task ID</TableHead>
                          <TableHead className="min-w-36">Rule</TableHead>
                          <TableHead className="min-w-64">Detail</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredExceptions.map((ex) => (
                          <TableRow key={ex.id}>
                            <TableCell>
                              <Badge variant={ex.severity}>
                                {ex.severity === "high" ? "High" : "Medium"}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono-data text-xs font-semibold whitespace-nowrap text-[var(--text-secondary)]">
                              #{ex.rowNumber}
                            </TableCell>
                            <TableCell className="font-mono-data text-xs font-medium whitespace-nowrap text-[var(--text-primary)]">
                              {ex.taskId || "—"}
                            </TableCell>
                            <TableCell className="font-medium text-[var(--text-primary)]">
                              {ex.ruleLabel}
                            </TableCell>
                            <TableCell className="text-[var(--text-secondary)]">
                              <p>{ex.detail}</p>
                              {ex.task && (
                                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                  Task: {ex.task}
                                </p>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* RIGHT COLUMN: Live Tool-Call Log + Editable Status Note */}
        <div className="lg:col-span-5 space-y-5">
          {/* Live Tool-Call Log */}
          <section
            aria-label="Live tool-call execution log"
            className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Tool-Call Log
              </h2>
              <span className="font-mono-data text-xs text-[var(--text-muted)]">
                {phase.status === "running"
                  ? "Streaming…"
                  : currentLog.length > 0
                    ? `${currentLog.length} step(s)`
                    : "Idle"}
              </span>
            </div>

            {phase.status === "empty" ? (
              <ol className="divide-y divide-[var(--border-subtle)]">
                {IDLE_PIPELINE.map((item) => (
                  <li key={item.toolName} className="flex items-start gap-3 p-3.5">
                    <span className="font-mono-data mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-muted)]">
                      {item.step}
                    </span>
                    <div className="space-y-0.5">
                      <p className="font-mono-data text-xs font-semibold text-[var(--text-primary)]">
                        {item.toolName}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <ol className="divide-y divide-[var(--border-subtle)]" aria-live="polite">
                {currentLog.map((entry) => (
                  <li key={`${entry.step}-${entry.toolName}`} className="p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-data inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[11px] font-semibold">
                          {entry.step}
                        </span>
                        <span className="font-mono-data text-xs font-bold text-[var(--text-primary)]">
                          {entry.toolName}
                        </span>
                        {actorBadge(entry)}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {entry.status === "failed" && (
                          <Badge variant="high">Failed</Badge>
                        )}
                        <Badge
                          variant={entry.argsValid && entry.outputValid ? "ok" : "high"}
                          className="font-mono-data"
                        >
                          {entry.argsValid && entry.outputValid ? "Zod OK" : "Zod Err"}
                        </Badge>
                        <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
                          {entry.durationMs}ms
                        </span>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {entry.summary}
                    </p>

                    {(entry.args !== undefined || entry.output !== undefined) && (
                      <details className="text-xs">
                        <summary className="cursor-pointer font-medium text-[var(--accent-tint-text)] hover:underline">
                          Inspect validated payload
                        </summary>
                        <pre className="mt-2 max-h-48 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 font-mono-data text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          {JSON.stringify(
                            { args: entry.args, output: entry.output },
                            null,
                            2
                          )}
                        </pre>
                      </details>
                    )}
                  </li>
                ))}

                {phase.status === "running" && phase.inFlight && (
                  <li className="flex items-center justify-between gap-2 bg-[var(--accent-tint)]/35 p-3.5">
                    <div className="flex items-center gap-2">
                      <ArrowPathIcon
                        className="h-4 w-4 animate-spin text-[var(--accent-primary)]"
                        aria-hidden="true"
                      />
                      <span className="font-mono-data text-xs font-semibold text-[var(--text-primary)]">
                        {phase.inFlight.toolName}
                      </span>
                      {actorBadge(phase.inFlight)}
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {phase.inFlight.label}
                    </span>
                  </li>
                )}
              </ol>
            )}
          </section>

          {/* Editable Status Note */}
          <section
            aria-label="Editable status note"
            className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Status Note
                </h2>
                {phase.status === "success" && (
                  <>
                    <Badge variant="neutral" className="font-mono-data">
                      As of {phase.data.summary.asOfDate}
                    </Badge>
                    {noteEdited ? (
                      <Badge variant="accent">Edited locally</Badge>
                    ) : (
                      <Badge variant={phase.data.verification.verified ? "ok" : "medium"}>
                        {phase.data.verification.verified
                          ? "Figures verified"
                          : "Check warnings"}
                      </Badge>
                    )}
                  </>
                )}
              </div>

              {noteEdited && phase.status === "success" && (
                <button
                  type="button"
                  onClick={() => setNoteDraft(phase.data.statusNote)}
                  className="cursor-pointer text-xs font-medium text-[var(--accent-tint-text)] hover:underline"
                >
                  Reset note
                </button>
              )}
            </div>

            <div className="p-4 space-y-3">
              {phase.status === "running" ? (
                <div className="space-y-2.5 py-2">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--bg-subtle)]" />
                  <div className="h-4 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
                  <div className="h-4 w-5/6 animate-pulse rounded bg-[var(--bg-subtle)]" />
                  <div className="h-28 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
                </div>
              ) : phase.status === "success" ? (
                <>
                  <label
                    htmlFor="status-note-editor"
                    className="sr-only"
                  >
                    Editable status note in Markdown
                  </label>
                  <Textarea
                    id="status-note-editor"
                    rows={14}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    className="font-mono-data text-xs leading-relaxed"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-data text-xs text-[var(--text-muted)]">
                      {noteDraft.length} chars ·{" "}
                      {phase.data.noteSource === "llm"
                        ? "Generated by Groq"
                        : "Generated by template fallback"}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={handleCopyNote}>
                        {copied ? (
                          <>
                            <ClipboardDocumentCheckIcon
                              className="h-4 w-4 text-[var(--sev-ok-text)]"
                              aria-hidden="true"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <ClipboardDocumentIcon
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                            <span>Copy</span>
                          </>
                        )}
                      </Button>
                      <Button size="sm" onClick={handleDownloadNote}>
                        <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />
                        <span>Download .md</span>
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  {phase.status === "error"
                    ? "Fix the spreadsheet input error to generate a status note."
                    : "A verified INR status note will appear here after an audit completes."}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
