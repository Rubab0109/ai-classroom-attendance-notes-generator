"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const emptyResult = null;

function classNames(...items) {
  return items.filter(Boolean).join(" ");
}

function downloadFile(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toMarkdown(result) {
  if (!result) return "";
  const sections = [
    `# ${result.lectureTitle || "AI Lecture Notes"}`,
    `**Course:** ${result.course || "-"}`,
    `**Class:** ${result.className || "-"}`,
    `**Teacher:** ${result.teacher || "-"}`,
    `**Date:** ${result.dateLabel || "-"}`,
    "",
    "## Attendance",
    `**Present:** ${(result.attendance?.present || []).join(", ") || "Not clear"}`,
    `**Absent:** ${(result.attendance?.absent || []).join(", ") || "Not clear"}`,
    `**Uncertain:** ${(result.attendance?.uncertain || []).join(", ") || "None"}`,
    `**Remarks:** ${result.attendance?.remarks || "-"}`,
    "",
    "## Summary",
    result.summary || "-",
    "",
    "## Key Points",
    ...(result.keyPoints || []).map((p) => `- ${p}`),
    "",
    "## Lecture Notes",
    ...(result.lectureNotes || []).map((item) => `### ${item.heading}\n${item.details}`),
    "",
    "## Definitions",
    ...(result.definitions || []).map((item) => `- **${item.term}:** ${item.meaning}`),
    "",
    "## Important Questions",
    ...(result.importantQuestions || []).map((q, i) => `${i + 1}. ${q}`),
    "",
    "## Quick Quiz",
    ...(result.quickQuiz || []).map(
      (q, i) => `${i + 1}. ${q.question}\n   Options: ${(q.options || []).join(" | ")}\n   Answer: ${q.answer}`
    ),
    "",
    "## Homework",
    ...(result.homework || []).map((h) => `- ${h}`),
    "",
    `**Confidence:** ${result.confidence || "-"}`,
    `**Limitations:** ${result.limitations || "-"}`
  ];
  return sections.join("\n");
}

export default function Home() {
  const [form, setForm] = useState({
    teacherName: "",
    courseTitle: "Artificial Intelligence",
    className: "BS IT 4th Semester",
    lectureTitle: "",
    students: "",
    language: "English + Roman Urdu"
  });
  const [transcript, setTranscript] = useState("");
  const [result, setResult] = useState(emptyResult);
  const [mode, setMode] = useState("ready");
  const [loading, setLoading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [listening, setListening] = useState(false);
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [history, setHistory] = useState([]);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    const saved = localStorage.getItem("classnote-ai-history");
    if (saved) setHistory(JSON.parse(saved));
  }, []);

  useEffect(() => {
    localStorage.setItem("classnote-ai-history", JSON.stringify(history.slice(0, 8)));
  }, [history]);

  const stats = useMemo(() => {
    const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
    const studentCount = form.students.split(/[\n,]/).map((s) => s.trim()).filter(Boolean).length;
    return {
      words,
      minutes: Math.max(1, Math.ceil(words / 135)),
      studentCount,
      present: result?.attendance?.present?.length || 0
    };
  }, [transcript, form.students, result]);

  function updateForm(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function startSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Your browser does not support live speech recognition. Use Chrome or upload audio for Whisper transcription.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    const baseTranscript = transcript.replace(/\s*\[listening\.\.\..*?\]$/i, "").trim();
    let finalText = "";
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += `${chunk} `;
        else interim += chunk;
      }
      setTranscript(`${baseTranscript} ${finalText} ${interim ? `[listening... ${interim}]` : ""}`.trim());
    };

    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);

    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  }

  function stopSpeechRecognition() {
    recognitionRef.current?.stop();
    setListening(false);
    setTranscript((prev) => prev.replace(/\s*\[listening\.\.\..*?\]$/i, "").trim());
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((track) => track.stop());
      };
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setRecording(true);
    } catch (error) {
      alert("Microphone permission is required for recording.");
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

async function transcribeAudio(fileOverride) {
  const file = fileOverride || audioBlob;

  if (!file) {
    alert("Pehle audio record ya upload karo.");
    return;
  }

  setTranscribing(true);
  setMode("Transcribing audio... please wait");

  try {
    const body = new FormData();
    body.append("file", file, file.name || `lecture-audio-${Date.now()}.webm`);

    const response = await fetch("/api/transcribe", {
      method: "POST",
      body
    });

    const data = await response.json().catch(() => ({
      error: "Server returned invalid response."
    }));

    if (!response.ok) {
      throw new Error(data.error || "Transcription failed.");
    }

    const text = (data.text || "").trim();

    if (!text) {
      throw new Error("Transcript empty aya. Audio clear nahi ya API response empty hai.");
    }

    setTranscript((prev) =>
      `${prev ? prev.trim() + "\n\n" : ""}${text}`.trim()
    );

    setMode(`Transcription ready via ${data.mode || "AI"}`);
    alert("Transcript text box mein add ho gaya ✅");
  } catch (error) {
    console.error("Transcription error:", error);
    setMode(error.message);
    alert(`Transcription error: ${error.message}`);
  } finally {
    setTranscribing(false);
  }
}

  async function generateNotes() {
    setLoading(true);
    setMode("generating");
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, transcript })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed.");
      setResult(data.result);
      setMode(data.mode === "gemini" ? "Gemini LLM Active" : "Fallback Demo Mode");
      const record = {
        id: crypto.randomUUID(),
        title: data.result.lectureTitle,
        course: data.result.course,
        date: new Date().toLocaleString(),
        result: data.result
      };
      setHistory((prev) => [record, ...prev].slice(0, 8));
    } catch (error) {
      setMode(error.message);
    } finally {
      setLoading(false);
    }
  }

  function loadSample() {
    setForm({
      teacherName: "Dr. Ghulam Jellani",
      courseTitle: "Artificial Intelligence",
      className: "BS IT 4th Semester Evening",
      lectureTitle: "Machine Learning Basics",
      students: "bsf24005831 Ume Rubab\nbsf24005842 Romaisa Ameer\nbsf24005839 Laraib Muneer",
      language: "English + Roman Urdu"
    });
    setTranscript(
      "Good morning class. Today we discussed machine learning basics. Ume Rubab, Romaisa Ameer and Laraib Muneer are present. Machine learning is a branch of artificial intelligence where systems learn patterns from data. We covered supervised learning, unsupervised learning and reinforcement learning. In supervised learning the model learns from labeled data. Examples include spam detection, attendance prediction and result classification. We also discussed overfitting, training data, testing data and evaluation accuracy. For homework students should revise types of machine learning and prepare examples from local university problems."
    );
  }

  const markdown = toMarkdown(result);

  return (
    <main className="relative min-h-screen overflow-hidden px-4 py-6 sm:px-6 lg:px-8">
      <div className="orb left-10 top-20 h-24 w-24 bg-cyan-400/25" />
      <div className="orb right-8 top-48 h-32 w-32 bg-fuchsia-500/20" />
      <div className="orb bottom-16 left-1/3 h-28 w-28 bg-emerald-400/15" />

      <section className="mx-auto max-w-7xl">
        <nav className="mb-8 flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-cyan-400 via-fuchsia-500 to-pink-500 text-xl font-black shadow-glow">
              AI
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">ClassNote AI</h1>
              <p className="text-xs text-slate-300">Attendance • Whisper • LLM Notes • Quiz</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="badge">⚡ Gen-Z Dashboard</span>
            <span className="badge">🎙️ Speech to Notes</span>
            <span className="badge">🧠 LLM Powered</span>
          </div>
        </nav>

        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="glass rounded-[2rem] p-6 md:p-8">
            <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div>
                <span className="badge mb-4">🚀 Final Year Style Prototype</span>
                <h2 className="max-w-3xl text-4xl font-black leading-tight tracking-tight md:text-6xl">
                  Turn teacher voice into
                  <span className="block bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-pink-300 bg-clip-text text-transparent">
                    smart attendance & notes.
                  </span>
                </h2>
                <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300 md:text-base">
                  Record lecture, transcribe with Whisper, generate attendance record, clean notes,
                  key points, exam questions, quiz and homework with one modern AI dashboard.
                </p>
              </div>
              <button onClick={loadSample} className="btn-secondary whitespace-nowrap">Load Demo Data</button>
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <Stat title="Transcript Words" value={stats.words} icon="📝" />
              <Stat title="Est. Minutes" value={stats.minutes} icon="⏱️" />
              <Stat title="Students" value={stats.studentCount} icon="👥" />
              <Stat title="Present" value={stats.present} icon="✅" />
            </div>
          </section>

          <section className="glass rounded-[2rem] p-6">
            <h3 className="text-xl font-black">System Status</h3>
            <p className="mt-2 text-sm text-slate-300">Backend APIs run inside Next.js API routes, ready for Vercel deployment.</p>
            <div className="mt-5 grid gap-3">
              <StatusLine label="Frontend" value="Next.js + Tailwind" good />
              <StatusLine label="Backend" value="Vercel API Routes" good />
              <StatusLine label="Speech" value="Browser mic + optional Whisper" good />
              <StatusLine label="AI Notes" value={mode} good={!mode.toLowerCase().includes("error")} />
            </div>
          </section>
        </div>

        <section className="mt-6 grid gap-6 lg:grid-cols-[0.88fr_1.12fr]">
          <div className="glass rounded-[2rem] p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-2xl font-black">Class Setup</h3>
                <p className="text-sm text-slate-300">Teacher, course, students and output language.</p>
              </div>
              <span className="badge">Step 01</span>
            </div>

            <div className="grid gap-4">
              <Field label="Teacher Name" value={form.teacherName} onChange={(v) => updateForm("teacherName", v)} placeholder="e.g., Dr. Ghulam Jellani" />
              <Field label="Course Title" value={form.courseTitle} onChange={(v) => updateForm("courseTitle", v)} placeholder="e.g., Artificial Intelligence" />
              <Field label="Class / Section" value={form.className} onChange={(v) => updateForm("className", v)} placeholder="e.g., BS IT 4th Semester Evening" />
              <Field label="Lecture Title" value={form.lectureTitle} onChange={(v) => updateForm("lectureTitle", v)} placeholder="e.g., Machine Learning Basics" />
              <label className="grid gap-2">
                <span className="text-sm font-bold text-slate-200">Student List / Roll Numbers</span>
                <textarea
                  className="input min-h-28 resize-y"
                  value={form.students}
                  onChange={(e) => updateForm("students", e.target.value)}
                  placeholder="One student per line: bsf24005831 Ume Rubab"
                />
              </label>
              <label className="grid gap-2">
                <span className="text-sm font-bold text-slate-200">Output Language</span>
                <select className="input" value={form.language} onChange={(e) => updateForm("language", e.target.value)}>
                  <option>English</option>
                  <option>English + Roman Urdu</option>
                  <option>Urdu Style Simple English</option>
                </select>
              </label>
            </div>
          </div>

          <div className="glass rounded-[2rem] p-6">
            <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="text-2xl font-black">Lecture Capture Studio</h3>
                <p className="text-sm text-slate-300">Speak live, record audio, upload audio, or paste transcript.</p>
              </div>
              <span className="badge">Step 02</span>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {!listening ? (
                <button onClick={startSpeechRecognition} className="btn-secondary">🎙️ Start Live Text</button>
              ) : (
                <button onClick={stopSpeechRecognition} className="btn-primary">⏹ Stop Listening</button>
              )}
              {!recording ? (
                <button onClick={startRecording} className="btn-secondary">🔴 Record Audio</button>
              ) : (
                <button onClick={stopRecording} className="btn-primary">⏹ Stop Record</button>
              )}
              <button onClick={() => transcribeAudio()} disabled={transcribing} className="btn-secondary disabled:cursor-not-allowed disabled:opacity-50">
                {transcribing ? "Transcribing..." : "✨ Whisper Transcribe"}
              </button>
              <label className="btn-secondary cursor-pointer text-center">
                📁 Upload Audio
                <input
                  type="file"
                  accept="audio/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setAudioBlob(file);
                      setAudioUrl(URL.createObjectURL(file));
                    }
                  }}
                />
              </label>
            </div>

            {audioUrl ? (
              <div className="mt-4 rounded-3xl border border-white/10 bg-black/30 p-3">
                <audio controls src={audioUrl} className="w-full" />
              </div>
            ) : null}

            <label className="mt-5 grid gap-2">
              <span className="flex items-center justify-between text-sm font-bold text-slate-200">
                Lecture Transcript
                <span className={classNames("text-xs", listening ? "text-cyan-300" : "text-slate-400")}>{listening ? "Listening live..." : "Ready"}</span>
              </span>
              <textarea
                className="input min-h-[310px] resize-y leading-7"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Paste lecture transcript here, or use microphone/audio upload..."
              />
            </label>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <button onClick={generateNotes} disabled={loading} className="btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? "AI is generating..." : "Generate Attendance + Notes"}
              </button>
              <button onClick={() => setTranscript("")} className="btn-secondary">Clear Transcript</button>
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="glass rounded-[2rem] p-6">
            <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="text-2xl font-black">AI Generated Output</h3>
                <p className="text-sm text-slate-300">Professional classroom record ready for report screenshots.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button disabled={!result} onClick={() => navigator.clipboard.writeText(markdown)} className="btn-secondary disabled:opacity-40">Copy</button>
                <button disabled={!result} onClick={() => downloadFile("classnote-ai-output.md", markdown, "text/markdown")} className="btn-secondary disabled:opacity-40">Export MD</button>
                <button disabled={!result} onClick={() => downloadFile("classnote-ai-output.json", JSON.stringify(result, null, 2), "application/json")} className="btn-secondary disabled:opacity-40">Export JSON</button>
              </div>
            </div>

            {!result ? (
              <div className="grid min-h-[420px] place-items-center rounded-[1.75rem] border border-dashed border-white/15 bg-white/[0.03] p-8 text-center">
                <div>
                  <div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-cyan-400/30 to-fuchsia-500/30 text-4xl">🧠</div>
                  <h4 className="text-2xl font-black">No output yet</h4>
                  <p className="mt-2 max-w-md text-sm text-slate-300">Add transcript and click generate. Output will include attendance, notes, quiz, questions, homework and limitations.</p>
                </div>
              </div>
            ) : (
              <Output result={result} />
            )}
          </div>

          <aside className="glass rounded-[2rem] p-6">
            <h3 className="text-2xl font-black">Recent Lecture Records</h3>
            <p className="mt-1 text-sm text-slate-300">Stored in browser localStorage for prototype demo.</p>
            <div className="mt-5 grid gap-3">
              {history.length === 0 ? (
                <div className="rounded-3xl border border-white/10 bg-white/5 p-5 text-sm text-slate-300">No saved records yet.</div>
              ) : (
                history.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setResult(item.result)}
                    className="rounded-3xl border border-white/10 bg-white/5 p-4 text-left transition hover:bg-white/10"
                  >
                    <div className="font-black text-white">{item.title}</div>
                    <div className="mt-1 text-xs text-slate-400">{item.course} • {item.date}</div>
                  </button>
                ))
              )}
            </div>
          </aside>
        </section>
      </section>
    </main>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <label className="grid gap-2">
      <span className="text-sm font-bold text-slate-200">{label}</span>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </label>
  );
}

function Stat({ title, value, icon }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-black/20 p-4">
      <div className="text-2xl">{icon}</div>
      <div className="mt-3 text-3xl font-black">{value}</div>
      <div className="text-xs font-bold uppercase tracking-wider text-slate-400">{title}</div>
    </div>
  );
}

function StatusLine({ label, value, good }) {
  return (
    <div className="flex items-center justify-between rounded-3xl border border-white/10 bg-black/20 p-4">
      <span className="text-sm font-bold text-slate-300">{label}</span>
      <span className={classNames("rounded-full px-3 py-1 text-xs font-black", good ? "bg-emerald-400/15 text-emerald-200" : "bg-rose-400/15 text-rose-200")}>{value}</span>
    </div>
  );
}

function Output({ result }) {
  return (
    <div className="grid gap-4">
      <div className="rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-cyan-500/10 via-fuchsia-500/10 to-pink-500/10 p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <h4 className="text-3xl font-black">{result.lectureTitle}</h4>
            <p className="mt-2 text-sm text-slate-300">{result.course} • {result.className} • {result.teacher}</p>
          </div>
          <span className="badge">Confidence: {result.confidence}</span>
        </div>
        <p className="mt-5 leading-7 text-slate-200">{result.summary}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <MiniList title="Present" items={result.attendance?.present} tone="emerald" />
        <MiniList title="Absent" items={result.attendance?.absent} tone="rose" />
        <MiniList title="Uncertain" items={result.attendance?.uncertain} tone="amber" />
      </div>

      <Panel title="Key Points" items={result.keyPoints} />

      <div className="grid gap-4">
        {(result.lectureNotes || []).map((item, index) => (
          <div key={index} className="ai-card">
            <h5 className="text-lg font-black text-cyan-100">{item.heading}</h5>
            <p className="mt-2 leading-7 text-slate-300">{item.details}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Definitions items={result.definitions} />
        <Panel title="Important Questions" items={result.importantQuestions} />
      </div>

      <Quiz items={result.quickQuiz} />
      <Panel title="Homework" items={result.homework} />

      <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
        <strong className="text-white">Limitations:</strong> {result.limitations}
      </div>
    </div>
  );
}

function MiniList({ title, items = [], tone }) {
  const toneClass = {
    emerald: "text-emerald-200 bg-emerald-400/10",
    rose: "text-rose-200 bg-rose-400/10",
    amber: "text-amber-200 bg-amber-400/10"
  }[tone];
  return (
    <div className="rounded-3xl border border-white/10 bg-black/20 p-4">
      <h5 className={classNames("mb-3 inline-flex rounded-full px-3 py-1 text-sm font-black", toneClass)}>{title}</h5>
      <div className="grid gap-2">
        {items?.length ? items.map((item, index) => <span key={index} className="text-sm text-slate-200">• {item}</span>) : <span className="text-sm text-slate-500">No data</span>}
      </div>
    </div>
  );
}

function Panel({ title, items = [] }) {
  return (
    <div className="ai-card">
      <h5 className="mb-3 text-lg font-black">{title}</h5>
      <div className="grid gap-2">
        {items?.length ? items.map((item, index) => <p key={index} className="rounded-2xl bg-white/5 p-3 text-sm leading-6 text-slate-300">{item}</p>) : <p className="text-sm text-slate-500">No data</p>}
      </div>
    </div>
  );
}

function Definitions({ items = [] }) {
  return (
    <div className="ai-card">
      <h5 className="mb-3 text-lg font-black">Definitions</h5>
      <div className="grid gap-2">
        {items?.length ? items.map((item, index) => (
          <p key={index} className="rounded-2xl bg-white/5 p-3 text-sm leading-6 text-slate-300"><strong className="text-cyan-100">{item.term}:</strong> {item.meaning}</p>
        )) : <p className="text-sm text-slate-500">No data</p>}
      </div>
    </div>
  );
}

function Quiz({ items = [] }) {
  return (
    <div className="ai-card">
      <h5 className="mb-3 text-lg font-black">Quick Quiz</h5>
      <div className="grid gap-3">
        {items?.length ? items.map((item, index) => (
          <div key={index} className="rounded-3xl border border-white/10 bg-white/5 p-4">
            <p className="font-bold text-white">{index + 1}. {item.question}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {(item.options || []).map((option, i) => <span key={i} className="rounded-2xl bg-black/20 p-2 text-sm text-slate-300">{option}</span>)}
            </div>
            <p className="mt-3 text-sm font-bold text-emerald-200">Answer: {item.answer}</p>
          </div>
        )) : <p className="text-sm text-slate-500">No quiz generated</p>}
      </div>
    </div>
  );
}
