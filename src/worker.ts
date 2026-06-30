/**
 * Cloudflare Worker entry (CM-009).
 *
 * Reuses CM-008's web-standard `mcpFetch` handler verbatim — the Worker is the
 * thin wrapper CM-008 was built to enable. The only addition is the Gate-4
 * abuse guard: a light, optional rate limit for the unauthenticated endpoint.
 *
 * Model C (Gate 3/4): stateless, no Durable Objects, no KV — the server holds no
 * data, so an open endpoint is safe. The Node host (`http.ts`) is NOT imported
 * here, so the Worker bundle stays free of `node:*` couplings (the SDK's
 * web-standard transport is Workers-native; `nodejs_compat` covers any residual).
 */
import { mcpFetch } from "./httpHandler.js";

/** Cloudflare's built-in rate-limiting binding (configured in wrangler.toml). */
interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** Worker environment bindings. The rate limiter is optional so the Worker runs
 * unguarded-but-functional if the binding is not configured. */
interface Env {
  RATE_LIMITER?: RateLimiter;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Gate 4 — light rate-limit guard for the unauthenticated endpoint, keyed by
    // client IP. Only enforced when the binding is configured (see wrangler.toml).
    if (env.RATE_LIMITER) {
      const key = request.headers.get("cf-connecting-ip") ?? "anonymous";
      const { success } = await env.RATE_LIMITER.limit({ key });
      if (!success) {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32000, message: "Rate limit exceeded. Try again shortly." },
            id: null,
          }),
          { status: 429, headers: { "content-type": "application/json" } },
        );
      }
    }

    return mcpFetch(request);
  },
};
