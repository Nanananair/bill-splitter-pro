// Default vision model for receipt parsing. OpenRouter retires models over
// time, so the handler also walks FALLBACK_MODELS when one is unavailable.
export const DEFAULT_MODEL = "google/gemini-3.5-flash-lite"

// Tried in order after the configured model. "~google/gemini-flash-latest" is
// an OpenRouter alias that always points at the current Gemini Flash.
export const FALLBACK_MODELS = ["~google/gemini-flash-latest", "openai/gpt-5.4-mini"]

export function configuredModel(): string {
  return process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL
}

export function modelCandidates(): string[] {
  return [...new Set([configuredModel(), DEFAULT_MODEL, ...FALLBACK_MODELS])]
}

// True when the upstream error means "this model can't be used", as opposed
// to a problem with the request or the key, which retrying won't fix.
export function isModelUnavailable(status: number | undefined, message: string): boolean {
  if (status === 404) return true
  return /no longer available|no endpoints found|not a valid model|model.*(not found|does not exist|deprecated)/i.test(
    message,
  )
}
