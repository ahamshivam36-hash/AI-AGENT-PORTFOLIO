import type { ResearchRequestInput, SseEvent } from "@shared/types";

export async function streamResearchRun(
  input: ResearchRequestInput,
  options: {
    signal: AbortSignal;
    onEvent: (event: SseEvent) => void;
  }
): Promise<void> {
  let response: Response;
  try {
    response = await fetch("/api/research/stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(input),
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    options.onEvent({
      type: "error",
      code: "PIPELINE_ERROR",
      message: "Could not reach the Research Brief Agent server. Check that the backend is running.",
    });
    return;
  }

  if (!response.ok) {
    let errorMessage = `Request failed (HTTP ${response.status}).`;
    try {
      const payload = (await response.json()) as { error?: string };
      if (payload?.error) errorMessage = payload.error;
    } catch {
      // keep fallback message
    }

    if (response.status === 429) {
      const retryHeader = response.headers.get("retry-after");
      const retrySeconds = retryHeader ? Number.parseInt(retryHeader, 10) : 60;
      options.onEvent({
        type: "error",
        code: "RATE_LIMITED",
        retryAfterSeconds: Number.isFinite(retrySeconds) ? retrySeconds : 60,
        message: errorMessage,
      });
      return;
    }

    if (response.status === 503) {
      options.onEvent({
        type: "error",
        code: "MISSING_KEYS",
        message: errorMessage,
      });
      return;
    }

    options.onEvent({
      type: "error",
      code: response.status === 400 ? "INVALID_INPUT" : "PIPELINE_ERROR",
      message: errorMessage,
    });
    return;
  }

  if (!response.body) {
    options.onEvent({
      type: "error",
      code: "PIPELINE_ERROR",
      message: "Response stream was empty.",
    });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processFrame = (frame: string) => {
    const lines = frame.split(/\r?\n/);
    const dataLines: string[] = [];
    for (const line of lines) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;
    try {
      const event = JSON.parse(dataLines.join("\n")) as SseEvent;
      options.onEvent(event);
    } catch {
      // ignore malformed partial frame
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      let boundaryIdx = buffer.indexOf("\n\n");
      while (boundaryIdx !== -1) {
        const frame = buffer.slice(0, boundaryIdx);
        buffer = buffer.slice(boundaryIdx + 2);
        processFrame(frame);
        boundaryIdx = buffer.indexOf("\n\n");
      }
    }
    const remainder = buffer + decoder.decode();
    if (remainder.trim()) {
      processFrame(remainder);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    options.onEvent({
      type: "error",
      code: "PIPELINE_ERROR",
      message: "Live research stream disconnected unexpectedly.",
    });
  }
}
