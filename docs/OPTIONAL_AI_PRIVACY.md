# Optional AI (P0)

Find a sound, Studio descriptions and post-drive/replay summaries are local by
default. The explicit **Refine with AI** action requests one optional cloud
response; it is not a permanent consent setting and is separate from Usage
Insights and Garage Cloud opt-ins. Symphony and Fusion description parsing
remain local parameter configuration, not generative music.

- Find sends the typed sound description and up to five public, built-in
  candidate names/IDs/categories to the model. Studio sound recipes send a
  typed description and candidate built-in/environment IDs. Neither sends
  motion telemetry. Users should omit personal information.
- Post-drive/Replay coach sends only four rounded values, to ELCAMOSO and to
  the AI provider: duration in whole minutes, average speed to 5 km/h,
  throttle and regeneration shares to 5 percentage points. Neither raw
  samples, timestamps, route, coordinates, peak speed nor sample count leave
  the device via this feature. The displayed driving summary remains local.
- The model returns a limited sound-design choice/recipe or a vetted sound
  mood. Every returned field is checked, numerical values bounded, IDs
  allowlisted, and AI never changes a sound/drive automatically.

## Configuration and budget

- `OPENAI_API_KEY`: existing server-only secret. Missing key => local only.
- `ELCAMOSO_AI_MODEL`: defaults to `gpt-6-luna`; configurable on server without
  a rebuild. The retiring GPT-4o variants are not accepted. The default model
  supports the [Responses API and structured outputs](https://developers.openai.com/api/docs/models/gpt-6-luna).
  [GPT-4o mini retires Jan 14, 2027](https://developers.openai.com/api/docs/deprecations).
- `ELCAMOSO_AI_DAILY_REQUEST_LIMIT`: default 250, hard maximum 2000, zero disables
  all cloud AI. This is a shared rolling 24-hour **request** budget, not the
  provider's exact dollars (which depend on tokens and configured model).
  At most 12 calls/minute globally and four/minute per hashed actor bucket.
  Missing Postgres quota storage or a failed quota reservation => local only.
  No in-memory paid fallback. Existing `auth_rate_limits` table is reused under
  the isolated `cloud-ai-v1` scope; it stores only fixed-bucket reservation times,
  never prompts or raw user identifiers. A transaction locks the global row
  before the actor row. The total stored rows are bounded at 257.
- Every request is capped at 500 prompt characters, 8 KiB request body,
  512 output tokens, 32 KiB response body and seven seconds including quota.
  One request only, no retries, tools, stored response state, conversation state
  or prompt/response logs. The default uses no reasoning effort for this small
  task; other configured model IDs rely on their supported default settings.
- Use OpenAI project-level budgets/rate controls as a separate defense.
  The application budget should not be represented as exact spend or
  zero-retention; provider handling remains subject to API data controls.

## Before release

Run the AI tests, validate the UI from a normal unauthenticated device, test
the four helpers with a **synthetic** input and a deliberately configured
production-like quota DB, verify the key/model configuration, and confirm
the local-only behavior with the API key and database disabled. Do not send
a real drive trace or real user's prompt to validate the integration.
