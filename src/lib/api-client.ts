/**
 * Thin typed fetch helper used by module hooks.
 * Throws an Error with the server's structured message when the HTTP response is not OK.
 */
export class ApiClientError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const contentType = res.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const body = isJson ? ((await res.json()) as Record<string, unknown>) : null;

  if (!res.ok) {
    const errObj = body?.error as { message?: string; code?: string } | undefined;
    const message =
      errObj?.message ??
      (typeof body?.message === "string" ? body.message : `Request failed (${res.status})`);
    throw new ApiClientError(message, res.status, errObj?.code);
  }

  return body as T;
}
