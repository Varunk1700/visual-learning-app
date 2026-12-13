// Canned Gemini answers for tests (no request is ever sent).
export const ok = (data, usage = {}) => ({ status: 200, body: {
  candidates: [{ content: { parts: [{ text: typeof data === "string" ? data : JSON.stringify(data) }] }, finishReason: "STOP" }],
  usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, thoughtsTokenCount: 30, totalTokenCount: 180, serviceTier: "standard", ...usage },
  modelVersion: "mock-model" } });
export const dailyQuota = (model = "gemini-3.8-flash") => ({ status: 429, body: { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota.",
  details: [
    { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests",
      quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaDimensions: { model, location: "global" }, quotaValue: "20" }] },
    { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "64800s" }] } } });
export const minuteQuota = () => ({ status: 429, body: { error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Too many requests.",
  details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }] },
    { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "0s" }] } } });
export const busy = () => ({ status: 503, body: { error: { code: 503, status: "UNAVAILABLE", message: "The model is overloaded." } } });
// Cloudflare Workers AI answers.
export const cfOk = (data, usage = { prompt_tokens: 120, completion_tokens: 60, total_tokens: 180 }) => ({ status: 200, body: { success: true, errors: [], result: { response: JSON.stringify(data), usage } } });
export const cfDailyQuota = () => ({ status: 429, body: { success: false, errors: [{ code: 3036, message: "You have used up your daily free allocation of 10,000 neurons." }] } });
