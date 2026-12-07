import type {
  ApiErrorPayload,
  AskResponse,
  DocumentsApiResponse,
  LandingExamplesResponse,
} from '@shared/types';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ApiErrorPayload['code'] | 'NETWORK_ERROR' | 'ABORTED';
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    code: ApiErrorPayload['code'] | 'NETWORK_ERROR' | 'ABORTED',
    retryAfterSeconds?: number
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const DEFAULT_TIMEOUT_MS = 25_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  callerSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      throw new ApiClientError('Request cancelled.', 0, 'ABORTED');
    }
    callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, DEFAULT_TIMEOUT_MS);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      if (callerSignal?.aborted && !timedOut) {
        throw new ApiClientError('Request cancelled.', 0, 'ABORTED');
      }
      throw new ApiClientError(
        'The server took too long to respond. Please try again.',
        504,
        'NETWORK_ERROR'
      );
    }
    throw new ApiClientError(
      'Unable to reach the Campus FAQ Agent server. Check your connection and retry.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  if (response.ok) {
    return (await response.json()) as T;
  }

  let errorPayload: Partial<ApiErrorPayload> = {};
  try {
    errorPayload = (await response.json()) as Partial<ApiErrorPayload>;
  } catch {
    // Non-JSON error body
  }

  const retryHeader = Number(response.headers.get('retry-after'));
  const retryAfterSeconds =
    errorPayload.retryAfterSeconds ??
    (Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : undefined);

  throw new ApiClientError(
    errorPayload.error || `Request failed with status ${response.status}.`,
    response.status,
    errorPayload.code || 'INTERNAL_ERROR',
    retryAfterSeconds
  );
}

export async function fetchDocuments(
  signal?: AbortSignal
): Promise<DocumentsApiResponse> {
  const res = await fetchWithTimeout('/api/documents', {}, signal);
  return parseJsonOrThrow<DocumentsApiResponse>(res);
}

export async function fetchLandingExamples(
  signal?: AbortSignal
): Promise<LandingExamplesResponse> {
  const res = await fetchWithTimeout('/api/examples', {}, signal);
  return parseJsonOrThrow<LandingExamplesResponse>(res);
}

export async function askQuestionApi(
  question: string,
  signal?: AbortSignal
): Promise<AskResponse> {
  const res = await fetchWithTimeout(
    '/api/ask',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ question }),
    },
    signal
  );
  return parseJsonOrThrow<AskResponse>(res);
}
