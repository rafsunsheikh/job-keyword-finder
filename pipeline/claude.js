// Claude pass: one request per keyword over the batch of job snippets.
// Finds skills the dictionary missed, groups the roles into job types, and
// writes a short plain-English summary of what employers are asking for.
import Anthropic from "@anthropic-ai/sdk";

const MAX_JOBS = 120; // ~500-char snippets each → roughly 15k input tokens

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "job_types", "additional_skills", "notable_trends"],
  properties: {
    summary: {
      type: "string",
      description: "2-3 sentences on what Australian employers hiring for this keyword want most.",
    },
    job_types: {
      type: "array",
      description: "4-7 distinct kinds of role in this sample, largest first.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "description", "approx_share_pct", "example_titles"],
        properties: {
          name: { type: "string" },
          description: { type: "string", description: "One sentence: what this role does day to day." },
          approx_share_pct: { type: "integer", description: "Rough share of the sample, 0-100." },
          example_titles: { type: "array", items: { type: "string" } },
        },
      },
    },
    additional_skills: {
      type: "array",
      description: "Concrete skills, tools, standards or certifications mentioned in the listings that are NOT in the provided dictionary list. Up to 15, most frequent first.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "category", "approx_mentions"],
        properties: {
          name: { type: "string" },
          category: { type: "string" },
          approx_mentions: { type: "integer" },
        },
      },
    },
    notable_trends: {
      type: "array",
      description: "Up to 5 short observations a job seeker would find useful (e.g. clearance requirements, hybrid work, emerging tools).",
      items: { type: "string" },
    },
  },
};

const SYSTEM = `You analyse Australian job listings to help job seekers and students understand what the market wants.
You receive a keyword, the skills a dictionary matcher already found (with counts), and a sample of listings (title + description snippet; snippets are truncated).
Base every statement on the listings provided. Do not invent statistics; shares and mention counts are rough estimates from this sample.
Use Australian English.`;

export async function enrichWithClaude({ keyword, jobs, dictionarySkills, model }) {
  const client = new Anthropic();
  const sample = jobs.slice(0, MAX_JOBS);
  const listings = sample
    .map((j, i) => `[${i + 1}] ${j.title}${j.company ? ` — ${j.company}` : ""}\n${j.description}`)
    .join("\n\n");
  const known = dictionarySkills.map((s) => `${s.name} (${s.count})`).join(", ");

  const response = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: {
      effort: "medium",
      format: { type: "json_schema", schema: SCHEMA },
    },
    // Re-run on Anthropic's recommended fallback model if a safety classifier
    // declines (possible for security-related listings).
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `Keyword: ${keyword}\n\nDictionary skills already found (name (listings mentioning it)):\n${known || "(none)"}\n\n${sample.length} listings:\n\n${listings}`,
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new Error(`Claude declined (${response.stop_details?.category ?? "unknown"})`);
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("Claude response hit max_tokens");
  }
  const text = response.content.find((b) => b.type === "text")?.text;
  if (!text) throw new Error("Claude returned no text block");

  return {
    ...JSON.parse(text),
    model: response.model,
    generatedAt: new Date().toISOString(),
    sampleSize: sample.length,
    usage: { input: response.usage.input_tokens, output: response.usage.output_tokens },
  };
}
