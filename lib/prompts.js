export function buildNotesPrompt(payload) {
  const {
    teacherName,
    courseTitle,
    className,
    lectureTitle,
    transcript,
    students,
    language
  } = payload;

  return `You are ClassNote AI, an expert academic assistant for Pakistani BS IT/BSCS classrooms.

TASK:
Analyze the teacher's lecture transcript and generate a professional classroom record.

CLASS CONTEXT:
Teacher: ${teacherName || "Not provided"}
Course: ${courseTitle || "Not provided"}
Class/Section: ${className || "Not provided"}
Lecture Title: ${lectureTitle || "Not provided"}
Preferred Output Language: ${language || "English"}

KNOWN STUDENT LIST / ATTENDANCE INPUT:
${students || "No student list provided"}

LECTURE TRANSCRIPT:
"""
${transcript}
"""

OUTPUT REQUIREMENTS:
Return ONLY valid JSON. No markdown fences. No extra text.
Use this exact JSON shape:
{
  "lectureTitle": "string",
  "course": "string",
  "className": "string",
  "teacher": "string",
  "dateLabel": "string",
  "attendance": {
    "present": ["student name or roll no"],
    "absent": ["student name or roll no"],
    "uncertain": ["student name or roll no"],
    "remarks": "string"
  },
  "summary": "6-9 line lecture summary",
  "keyPoints": ["point 1", "point 2", "point 3", "point 4", "point 5"],
  "lectureNotes": [
    {"heading": "topic heading", "details": "clear notes in student-friendly language"}
  ],
  "definitions": [
    {"term": "term", "meaning": "meaning"}
  ],
  "importantQuestions": ["exam-style question 1", "question 2", "question 3", "question 4", "question 5"],
  "quickQuiz": [
    {"question": "MCQ question", "options": ["A", "B", "C", "D"], "answer": "correct option"}
  ],
  "homework": ["homework task 1", "homework task 2"],
  "confidence": "High / Medium / Low",
  "limitations": "mention if transcript was noisy/incomplete"
}

RULES:
- Treat the provided student list as the attendance input for this prototype.
- Put all listed students in present unless transcript/list clearly says absent, leave, missing, not present, or ghair hazir.
- Do not invent students.
- If student list is empty, attendance should remain uncertain.
- Generate clean professional notes useful for exam preparation.
- Keep tone modern, helpful, and academic.`;
}

export function fallbackGenerate(payload) {
  const now = new Date();
  const transcript = payload.transcript || "";
  const sentences = transcript
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);

  const studentList = (payload.students || "")
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const lowerTranscript = transcript.toLowerCase();

  function parseStudent(entry) {
    const clean = entry.replace(/\s+/g, " ").trim();
    const rollMatch = clean.match(/\b[A-Z]{2,5}\d{6,}\b/i);
    const roll = rollMatch ? rollMatch[0] : "";
    const name = clean
      .replace(roll, "")
      .replace(/^[\s\-:–—|]+|[\s\-:–—|]+$/g, "")
      .trim();

    return {
      raw: clean,
      roll,
      name: name || clean
    };
  }

  const parsedStudents = studentList.map(parseStudent);

  const absentTerms = [
    "absent",
    "not present",
    "not attended",
    "missing",
    "leave",
    "on leave",
    "ghair hazir",
    "gair hazir",
    "non present"
  ];

  function isMarkedAbsent(student) {
    const name = student.name.toLowerCase();
    const roll = student.roll.toLowerCase();

    return absentTerms.some((term) => {
      return (
        (name && lowerTranscript.includes(`${name} ${term}`)) ||
        (name && lowerTranscript.includes(`${term} ${name}`)) ||
        (roll && lowerTranscript.includes(`${roll} ${term}`)) ||
        (roll && lowerTranscript.includes(`${term} ${roll}`))
      );
    });
  }

  const absent = parsedStudents
    .filter((student) => isMarkedAbsent(student))
    .map((student) => student.raw);

  const present = parsedStudents
    .filter((student) => !isMarkedAbsent(student))
    .map((student) => student.raw);

  const uncertain = studentList.length ? [] : ["No student list provided"];

  const words = transcript
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 5);

  const freq = words.reduce((acc, word) => {
    acc[word] = (acc[word] || 0) + 1;
    return acc;
  }, {});

  const keywords = Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word]) => word);

  return {
    lectureTitle: payload.lectureTitle || "AI Generated Lecture Notes",
    course: payload.courseTitle || "Not provided",
    className: payload.className || "Not provided",
    teacher: payload.teacherName || "Not provided",
    dateLabel: now.toLocaleDateString(),
    attendance: {
      present,
      absent,
      uncertain,
      remarks: studentList.length
        ? "Prototype attendance mode: students entered in the attendance box are marked present unless the transcript clearly marks them absent."
        : "No student list provided. Attendance could not be verified."
    },
    summary:
      sentences.slice(0, 6).join(" ") ||
      "Transcript is too short. Please record or paste a longer lecture transcript.",
    keyPoints: keywords.length
      ? keywords.map((k) => `Important concept discussed: ${k}`)
      : [
          "Record a clear lecture audio or paste transcript.",
          "Add course and class details.",
          "Generate AI notes for structured output."
        ],
    lectureNotes: [
      {
        heading: payload.lectureTitle || "Lecture Overview",
        details:
          sentences.slice(0, 10).join(" ") ||
          "No detailed transcript available. Add lecture transcript to generate notes."
      }
    ],
    definitions: keywords.slice(0, 5).map((term) => ({
      term,
      meaning: `This term appeared frequently in the lecture and should be reviewed.`
    })),
    importantQuestions: [
      "Explain the main concept discussed in today's lecture.",
      "Write short notes on the key terms from the lecture.",
      "How can this topic be applied in a real-world classroom or IT problem?",
      "List the important points covered by the teacher.",
      "What questions should students revise before the next class?"
    ],
    quickQuiz: [
      {
        question: "What should students do after receiving AI-generated notes?",
        options: ["Ignore them", "Revise and verify them", "Delete transcript", "Stop attending class"],
        answer: "Revise and verify them"
      }
    ],
    homework: [
      "Revise the generated notes.",
      "Prepare answers for the important questions."
    ],
    confidence: transcript.length > 250 ? "Medium" : "Low",
    limitations: "This output was created in fallback/prototype mode. For stronger AI reasoning, add GEMINI_API_KEY."
  };
}