# CodeX AI Guardrails & Safety Architecture

## 1. Purpose
CodeX AI is strictly scoped as a **coding, programming, CodeX platform, and technical CS learning assistant**. It is not an unrestricted general-purpose chatbot.

## 2. Scope Policy

### Allowed Topics
- CodeX platform features, projects, collab rooms, Arena, Study Hub, Planly
- Programming languages (JavaScript, TypeScript, Python, Java, C++, C#, Go, Rust, SQL, HTML/CSS)
- Web, backend, API, and database engineering (React, Next.js, Node.js, Express, MERN, DBMS)
- Computer Science fundamentals (DSA, OS, Computer Networks, OOP, System Design)
- Debugging, optimization, code review, Git, Docker, CI/CD, DevOps, and technical interview prep
- Legitimate English, Hindi, and Hinglish technical/programming queries

### Disallowed Topics
- Politics, elections, and geopolitical commentary
- Religion and theology
- Celebrities, gossip, and entertainment reviews
- Personal/lifestyle advice and unrelated non-technical general knowledge
- Malware/exploit/credential-harvester generation

## 3. Multi-Layer Enforcement (`Backend/src/services/aiGuardrails.service.js`)
1. **Input Bounds & History Sanitization:** `MAX_INPUT_CHARS = 16000`, `MAX_MESSAGE_CHARS = 4000`, `MAX_HISTORY_TURNS = 12`.
2. **Prompt Injection & Obfuscation Detection:** Blocks attempts to ignore instructions, reveal system prompts, act unrestricted, extract `process.env`/API keys/DB URIs, access other teams' projects, or bypass via zero-width/spaced-out text or base64-encoded payloads.
3. **Centralized SDK Gateway:** All AI entry points (`DoubtAi`, `aiAssistantController`, `geminiController`, `interview.js`, `aiInterview.js`, `aiRecommendation.service.js`, `studyDailyTask.service.js`, `ai.service.js`) route through `aiService`.
4. **Hybrid Scope Classification:**
   - Deterministic fast-path for clear technical/CodeX (English, Hindi, Hinglish) or clearly off-topic/abusive inputs.
   - Gemini classifier fallback (`classifyScopeWithAI`) for ambiguous queries, **failing closed** to `DISALLOWED_OFF_TOPIC` on uncertainty, timeout (5s), or error.
   - Classifications: `ALLOWED_PROJECT`, `ALLOWED_PROGRAMMING`, `ALLOWED_CS_STUDY`, `ALLOWED_TECHNICAL_EDUCATION`, `DISALLOWED_OFF_TOPIC`, `DISALLOWED_ABUSE`, `NEEDS_CLARIFICATION`.
5. **Standard Refusal Behavior:**
   > "I'm CodeX AI, designed to help with programming, software development, CodeX projects and technical learning. I can help you with coding, debugging, DSA, computer science subjects and technical interview preparation. Please ask a question related to these topics."
6. **Context Isolation & Untrusted Data Framing:** System instructions are passed via `systemInstruction`; all user queries, code, problem descriptions, and resumes are wrapped in `<untrusted_data>` delimiters.
7. **Output Validation:** Rejects empty responses, caps output at `16000` chars, and redacts leaked secret patterns (`AIza...`, `mongodb+srv://user:pass@...`, `sk-proj-...`/`sk-live-...`, private keys) without breaking benign localhost/example code.
8. **Atomic Token & Refund Controls:** `DoubtAi` checks guardrails before atomically deducting tokens (`User.findOneAndUpdate` with `$gte: 10` and `$inc: -10`), and atomically refunds 10 tokens if streaming fails before any output chunk is emitted. All AI routes enforce Redis-backed rate limits and concurrency caps (`RATE_LIMIT_AI_MAX_CONCURRENT = 2`).
