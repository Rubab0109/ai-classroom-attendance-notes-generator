# ClassNote AI — AI-Powered Classroom Attendance & Notes Generator

A modern Gen-Z style full-stack Next.js app for the assignment idea:
Teacher speaks → app transcribes → summarizes → generates lecture notes automatically using Whisper + LLM.

## Features

- Modern dark glassmorphism dashboard
- Live browser speech-to-text
- Audio recording and audio upload
- Optional Whisper transcription through OpenAI API
- LLM notes generation through Gemini API
- Attendance inference from transcript + student list
- Summary, key points, definitions, lecture notes, quiz, questions and homework
- Local browser history using localStorage
- Export output as Markdown or JSON
- Ready for Vercel deployment

## Tech Stack

- Frontend: Next.js + React + Tailwind CSS
- Backend: Next.js API Routes on Vercel
- AI: Gemini API for notes generation
- Audio Model: OpenAI Whisper API for transcription
- Storage: Browser localStorage for prototype lecture history

## Local Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open:

```bash
http://localhost:3000
```

## Environment Variables

Create `.env.local` locally and add these:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-1.5-flash
OPENAI_API_KEY=your_openai_api_key_here
```

`GEMINI_API_KEY` is required for real LLM generation.
`OPENAI_API_KEY` is optional but required for Whisper audio transcription.
Without keys, the app still runs in fallback demo mode.

## Vercel Deployment

1. Push this project to GitHub.
2. Open Vercel and import the GitHub repository.
3. Framework preset: Next.js.
4. Add Environment Variables:
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL`
   - `OPENAI_API_KEY`
5. Click Deploy.

## GitHub Commands

```bash
git init
git add .
git commit -m "Initial commit ClassNote AI"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/ai-classroom-attendance-notes-generator.git
git push -u origin main
```

## Report Mapping

- Problem Statement: Manual attendance and lecture note preparation wastes teacher time.
- Dataset / Knowledge Source: Teacher speech/audio, lecture transcript, student list.
- Methodology: Speech-to-text + LLM prompt engineering.
- Architecture: UI → API Routes → Whisper/Gemini → LocalStorage.
- Implementation: Recording, transcription, summarization, attendance inference, export.
- Testing: Empty transcript, noisy transcript, missing API key, long lecture, unclear attendance.
- Limitations: Browser speech recognition may vary; Whisper requires API key; attendance inference depends on transcript clarity.
