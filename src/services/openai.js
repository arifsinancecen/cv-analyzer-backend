const OpenAI = require("openai");

// Lazy singleton — instantiated on first use so the server can boot
// without OPENAI_API_KEY (Railway injects it at runtime, not build time).
let _client = null;
function getClient() {
  if (!_client) {
    if (!process.env.OPENAI_API_KEY) {
      throw Object.assign(new Error("OPENAI_API_KEY is not set"), {
        status: 401,
      });
    }
    _client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _client;
}

const SYSTEM_PROMPT = `You are an expert CV/resume reviewer with 15+ years of recruiting experience across tech, finance, and consulting.

Analyze the provided CV text and return ONLY a valid JSON object. No markdown, no explanation, no code fences.

The JSON must match this exact shape:
{
  "score": <integer 0–100>,
  "strengths": [<up to 5 short strings>],
  "weaknesses": [<up to 5 short strings>],
  "suggestions": [<up to 5 actionable short strings>]
}

Scoring rubric:
- 80–100: Strong CV, competitive for senior roles
- 60–79:  Good foundation, needs polish
- 40–59:  Significant gaps or formatting issues
- 0–39:   Major revision needed

Be specific and actionable. Avoid generic filler advice.`;

/**
 * Analyse raw CV text with gpt-4o-mini.
 * @param {string} cvText  Extracted plain text from the PDF
 * @returns {Promise<{ score: number, strengths: string[], weaknesses: string[], suggestions: string[] }>}
 */
async function analyzeCV(cvText) {
  const response = await getClient().chat.completions.create({
    model: "gpt-4o-mini",
    max_tokens: 1000,
    temperature: 0.3, // low temp → consistent, structured output
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Here is the CV text to analyze:\n\n${cvText}`,
      },
    ],
  });

  const raw = response.choices[0]?.message?.content ?? "";

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // If the model still wrapped in fences, strip them and retry
    const stripped = raw.replace(/```(?:json)?/gi, "").trim();
    parsed = JSON.parse(stripped);
  }

  // Validate shape before returning
  const { score, strengths, weaknesses, suggestions } = parsed;

  if (
    typeof score !== "number" ||
    !Array.isArray(strengths) ||
    !Array.isArray(weaknesses) ||
    !Array.isArray(suggestions)
  ) {
    throw new Error("OpenAI returned unexpected JSON shape");
  }

  return {
    score: Math.min(100, Math.max(0, Math.round(score))),
    strengths: strengths.slice(0, 5),
    weaknesses: weaknesses.slice(0, 5),
    suggestions: suggestions.slice(0, 5),
  };
}

module.exports = { analyzeCV };