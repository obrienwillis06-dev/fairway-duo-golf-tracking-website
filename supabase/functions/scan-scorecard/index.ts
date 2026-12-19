// Fairway Duo — read the scores from a photo of a golf scorecard with Claude.
// Deploy:  supabase functions deploy scan-scorecard
// Secret:  supabase secrets set ANTHROPIC_API_KEY=...   (never put the key in the app's files)
// Only signed-in users can call it: Supabase checks their login token before this code runs.
import Anthropic from "npm:@anthropic-ai/sdk";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type ImageType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";
const MEDIA = new Set<string>(["image/jpeg", "image/png", "image/webp", "image/gif"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST", code: "bad_request" }, 405);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return reply({ error: "Scorecard scanning is not configured on this server.", code: "not_configured" });

  let body: { image?: string; mediaType?: string; hint?: string };
  try { body = await req.json(); } catch { return reply({ error: "Send JSON", code: "bad_request" }, 400); }
  const image = typeof body.image === "string" ? body.image : "";
  const mediaType = (MEDIA.has(String(body.mediaType)) ? String(body.mediaType) : "image/jpeg") as ImageType;
  const hint = typeof body.hint === "string" ? body.hint.slice(0, 4000) : "";
  if (!image || image.length > 8_000_000) return reply({ error: "Attach one photo under about 6 MB.", code: "bad_request" }, 400);
  if (!hint) return reply({ error: "Missing instructions", code: "bad_request" }, 400);

  const client = new Anthropic({ apiKey });
  try {
    const msg = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
          { type: "text", text: hint },
        ],
      }],
    });
    if (msg.stop_reason === "refusal") return reply({ error: "This photo couldn't be read. Try another photo.", code: "refused" });
    let text = "";
    for (const block of msg.content) if (block.type === "text") text += block.text;
    const start = text.indexOf("{"), end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return reply({ error: "No scores could be read from that photo.", code: "unreadable" });
    let parsed: unknown;
    try { parsed = JSON.parse(text.slice(start, end + 1)); } catch { return reply({ error: "No scores could be read from that photo.", code: "unreadable" }); }
    return reply(parsed);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return reply({ error: "Too many scans just now. Try again in a minute.", code: "rate_limited" });
    if (e instanceof Anthropic.AuthenticationError) return reply({ error: "The server's Claude API key isn't valid.", code: "not_configured" });
    if (e instanceof Anthropic.APIError) return reply({ error: "The photo reader is unavailable right now. Try again shortly.", code: "upstream" });
    return reply({ error: "The photo couldn't be processed.", code: "failed" });
  }
});
