import OpenAI from "openai";
import { toFile } from "openai/uploads";

export const runtime = "nodejs";
export const maxDuration = 60;

async function transcribeWithOpenAI(buffer, fileName, mimeType) {
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const audioFile = await toFile(buffer, fileName || "lecture-audio.webm", {
    type: mimeType || "audio/webm"
  });

  const transcription = await openai.audio.transcriptions.create({
    file: audioFile,
    model: "whisper-1",
    response_format: "json"
  });

  const text = transcription?.text?.trim();

  if (!text) {
    throw new Error("OpenAI returned empty transcript.");
  }

  return {
    text,
    mode: "OpenAI Whisper"
  };
}

async function transcribeWithGemini(buffer, mimeType) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite-preview";

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text:
                  "Transcribe this classroom lecture audio into clean English text. Return only the transcript text. Do not add explanations."
              },
              {
                inline_data: {
                  mime_type: mimeType || "audio/webm",
                  data: buffer.toString("base64")
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 4096
        }
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.error?.message || "Gemini audio transcription failed.");
  }

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join(" ")
    .trim();

  if (!text) {
    throw new Error("Gemini returned empty transcript.");
  }

  return {
    text,
    mode: `Gemini Audio (${model})`
  };
}

export async function POST(request) {
  const errors = [];

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file.arrayBuffer !== "function") {
      return Response.json(
        { error: "No valid audio file received." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = file.name || "lecture-audio.webm";
    const mimeType = file.type || "audio/webm";

    if (!buffer.length) {
      return Response.json(
        { error: "Audio file is empty. Please record/upload again." },
        { status: 400 }
      );
    }

    if (process.env.OPENAI_API_KEY) {
      try {
        const result = await transcribeWithOpenAI(buffer, fileName, mimeType);
        return Response.json(result);
      } catch (error) {
        errors.push(`OpenAI Whisper error: ${error.message}`);
      }
    } else {
      errors.push("OpenAI Whisper error: OPENAI_API_KEY is missing.");
    }

    if (process.env.GEMINI_API_KEY) {
      try {
        const result = await transcribeWithGemini(buffer, mimeType);
        return Response.json(result);
      } catch (error) {
        errors.push(`Gemini audio error: ${error.message}`);
      }
    } else {
      errors.push("Gemini audio error: GEMINI_API_KEY is missing.");
    }

    return Response.json(
      {
        error:
          errors.join(" | ") ||
          "Audio transcription failed. Please check API keys and audio file."
      },
      { status: 500 }
    );
  } catch (error) {
    return Response.json(
      { error: error.message || "Audio transcription failed." },
      { status: 500 }
    );
  }
}