import { buildNotesPrompt, fallbackGenerate } from "@/lib/prompts";

export const runtime = "nodejs";
export const maxDuration = 60;

function extractJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (_) {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(text.slice(start, end + 1));
    }
    return null;
  }
}

async function callGemini(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";

  if (!apiKey) return null;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.35,
          topP: 0.9,
          maxOutputTokens: 4096,
          responseMimeType: "application/json"
        }
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    const message = data?.error?.message || "Gemini API request failed.";
    throw new Error(message);
  }

  return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
}

export async function POST(request) {
  try {
    const payload = await request.json();

    if (!payload?.transcript || payload.transcript.trim().length < 20) {
      return Response.json(
        { error: "Please provide a longer lecture transcript before generating notes." },
        { status: 400 }
      );
    }

    const prompt = buildNotesPrompt(payload);
    let result = null;
    let mode = "fallback";

    try {
      const geminiText = await callGemini(prompt);
      result = extractJson(geminiText);
      if (result) mode = "gemini";
    } catch (apiError) {
      console.error("Gemini API error:", apiError.message);
    }

    if (!result) {
      result = fallbackGenerate(payload);
    }

    return Response.json({ result, mode });
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: error.message || "Something went wrong while generating notes." },
      { status: 500 }
    );
  }
}
