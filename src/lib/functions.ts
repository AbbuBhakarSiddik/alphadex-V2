import { supabase } from "./supabase";

/**
 * Invokes a Supabase Edge Function and surfaces any structured JSON error
 * message (`reason` or `error`) returned in non-2xx responses instead of
 * Supabase's generic "Edge Function returned a non-2xx status code".
 */
export async function invokeEdgeFunction<T>(
  functionName: string,
  body?: Record<string, unknown>,
  options?: { timeoutMs?: number }
): Promise<T> {
  const invokePromise = supabase.functions.invoke(functionName, {
    body: body ?? {},
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const { data, error } = options?.timeoutMs
    ? await Promise.race([
        invokePromise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Request to ${functionName} timed out.`)),
            options.timeoutMs
          );
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      })
    : await invokePromise;

  if (error) {
    let message = error.message || `Request to ${functionName} failed`;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") {
        const cloned = typeof ctx.clone === "function" ? ctx.clone() : ctx;
        const parsed = await cloned.json();
        if (parsed && typeof parsed === "object") {
          const detail =
            (parsed as { reason?: string; error?: string }).reason ??
            (parsed as { reason?: string; error?: string }).error;
          if (typeof detail === "string" && detail.trim()) {
            message = detail.trim();
          }
        }
      }
    } catch {
      // Keep original error message if body isn't JSON
    }
    throw new Error(message);
  }

  return data as T;
}
