import fs from "fs";
import path from "path";
import pdfParse from "pdf-parse";
import aiService from "../services/ai.service.js";
import {
  enforceAiScope,
  wrapUntrustedData,
} from "../services/aiGuardrails.service.js";
import logger from "../utils/logger.js";

const MAX_INTERVIEW_SESSIONS = 500;

export const interviewSessions = new Map();
if (!global.interviewFeedback) global.interviewFeedback = new Map();

const getOwnerId = (req) => req.result?._id?.toString();

const getOwnedSession = (req, sessionId) => {
  const session = interviewSessions.get(sessionId);
  if (!session) return { status: 404, message: "Not found" };
  if (session.ownerId !== getOwnerId(req))
    return { status: 403, message: "Not authorized" };
  return { session };
};

setInterval(() => cleanupExpiredSessions(), 5 * 60 * 1000);

const extractKeySkills = (resume) => {
  const skillKeywords = [
    "javascript",
    "react",
    "node.js",
    "python",
    "java",
    "sql",
    "mongodb",
    "aws",
    "docker",
    "kubernetes",
    "git",
    "agile",
    "scrum",
    "api",
    "rest",
    "graphql",
    "typescript",
    "express",
  ];

  const resumeLower = resume.toLowerCase();
  return skillKeywords
    .filter((skill) => resumeLower.includes(skill))
    .slice(0, 5);
};

const generateQuestionPrompt = (session, questionNumber) => {
  const { conversation, keySkills, resumeSnippet } = session;
  const recentContext = conversation.slice(-2);
  const difficulty =
    questionNumber <= 2
      ? "basic"
      : questionNumber <= 4
        ? "intermediate"
        : "advanced";
  const focusSkill =
    keySkills[Math.min(questionNumber - 1, keySkills.length - 1)] ||
    "problem-solving";

  return [
    `Technical interviewer. Ask ${difficulty} question ${questionNumber}/5 focused on ${focusSkill}. Be concise.`,
    wrapUntrustedData("resume", resumeSnippet?.substring(0, 200) || "N/A", 200),
    wrapUntrustedData("skills", keySkills.join(", "), 200),
    wrapUntrustedData(
      "recent_conversation",
      recentContext.map((msg) => `${msg.role}: ${msg.content}`).join(" | "),
      1200,
    ),
  ].join("\n");
};

const generateFeedbackPrompt = (session) => {
  const { keySkills, conversation, resumeSnippet } = session;
  const userResponses = conversation
    .filter((msg) => msg.role === "user")
    .map((msg) => msg.content)
    .join("\n");

  return [
    "Evaluate technical interview and return JSON only:",
    '{"overallScore": 0-100, "technicalScore": 0-100, "communicationScore": 0-100, "strengths": ["s1","s2"], "weaknesses": ["w1","w2"], "improvements": ["i1","i2"], "hiringRecommendation": "string"}',
    wrapUntrustedData("resume", resumeSnippet?.substring(0, 150) || "N/A", 150),
    wrapUntrustedData("skills", keySkills.join(", "), 200),
    wrapUntrustedData("responses", userResponses.substring(0, 1500), 1500),
  ].join("\n");
};

export const uploadResume = async (req, res) => {
  try {
    if (!req.file)
      return res.status(400).json({ success: false, message: "No resume" });

    const fileBuffer = fs.readFileSync(req.file.path);
    const data = await pdfParse(fileBuffer);
    const extractedText = data.text || "";

    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);

    if (extractedText.trim().length < 50) {
      return res
        .status(400)
        .json({ success: false, message: "Resume too short" });
    }

    res.json({
      success: true,
      data: {
        text: extractedText.substring(0, 800),
        fileName: req.file.originalname,
        candidateName: req.body.candidateName || "Anonymous",
      },
    });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    console.error("Upload error:", error.message);
    res.status(500).json({ success: false, message: "Upload failed" });
  }
};

export const getFeedback = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId)
      return res
        .status(400)
        .json({ success: false, message: "Session required" });

    if (global.interviewFeedback.has(sessionId)) {
      const stored = global.interviewFeedback.get(sessionId);
      if (stored.ownerId !== getOwnerId(req)) {
        return res
          .status(403)
          .json({ success: false, message: "Not authorized" });
      }
      return res.json({
        success: true,
        data: stored.data,
      });
    }

    const owned = getOwnedSession(req, sessionId);
    if (!owned.session)
      return res
        .status(owned.status)
        .json({ success: false, message: owned.message });
    const { session } = owned;

    if (session.questionCount < 5) {
      return res.json({
        success: true,
        data: {
          status: "in_progress",
          questionsAnswered: session.conversation.filter(
            (msg) => msg.role === "user",
          ).length,
          totalQuestions: 5,
        },
      });
    }

    const model = aiService.getModel();
    if (!model) {
      return res.status(503).json({
        success: false,
        message: "AI interview service is currently unavailable",
      });
    }
    const prompt = generateFeedbackPrompt(session);

    const result = await aiService.withTimeout(model.generateContent(prompt));
    const responseText = result.response.text().trim();

    let feedback;
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      feedback = JSON.parse(jsonMatch ? jsonMatch[0] : responseText);
    } catch {
      feedback = {
        overallScore: 65,
        technicalScore: 60,
        communicationScore: 70,
        strengths: ["Completed interview"],
        weaknesses: ["Need more detail"],
        improvements: ["Practice technical explanations"],
        hiringRecommendation: "Consider",
      };
    }

    const userResponseCount = session.conversation.filter(
      (msg) => msg.role === "user",
    ).length;
    const interviewDuration = Math.floor(
      (Date.now() - session.startTime) / 1000,
    );

    const detailedFeedback = {
      feedback,
      sessionStats: {
        duration: interviewDuration,
        questionsAnswered: userResponseCount,
        completionRate: Math.round((userResponseCount / 5) * 100),
      },
    };

    global.interviewFeedback.set(sessionId, {
      ownerId: getOwnerId(req),
      data: detailedFeedback,
    });
    res.json({ success: true, data: detailedFeedback });
  } catch (error) {
    console.error("Feedback error:", error.message);
    res.status(500).json({ success: false, message: "Failed to get feedback" });
  }
};

export const createSession = async (req, res) => {
  try {
    const resumeText = req.body.resumeText || "";
    if (!resumeText || resumeText.trim().length < 10) {
      return res
        .status(400)
        .json({ success: false, message: "Resume too short" });
    }

    if (interviewSessions.size >= MAX_INTERVIEW_SESSIONS) {
      cleanupExpiredSessions();
      if (interviewSessions.size >= MAX_INTERVIEW_SESSIONS) {
        const oldestKey = interviewSessions.keys().next().value;
        if (oldestKey) interviewSessions.delete(oldestKey);
      }
    }

    const model = aiService.getModel();
    if (!model) {
      return res.status(503).json({
        success: false,
        message: "AI interview service is currently unavailable",
      });
    }
    const sessionId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const keySkills = extractKeySkills(resumeText);
    const prompt = [
      "Start a concise technical interview and ask the first question.",
      wrapUntrustedData("resume", resumeText.substring(0, 300), 300),
      wrapUntrustedData("skills", keySkills.join(", "), 200),
    ].join("\n");

    const result = await aiService.withTimeout(model.generateContent(prompt));
    const question = result.response.text().trim();

    interviewSessions.set(sessionId, {
      ownerId: getOwnerId(req),
      keySkills,
      conversation: [{ role: "ai", content: question, timestamp: Date.now() }],
      startTime: Date.now(),
      questionCount: 1,
      resumeSnippet: resumeText.substring(0, 200),
    });

    res.json({
      success: true,
      data: {
        sessionId,
        question,
        keySkills: keySkills.slice(0, 3),
        timeLimit: 120,
      },
    });
  } catch (error) {
    console.error("Session error:", error.message);
    res
      .status(500)
      .json({ success: false, message: "Session creation failed" });
  }
};

export const continueInterview = async (req, res) => {
  try {
    const { sessionId, userAnswer } = req.body;

    if (!sessionId || !userAnswer || userAnswer.trim().length < 3) {
      return res.status(400).json({ success: false, message: "Invalid input" });
    }

    const owned = getOwnedSession(req, sessionId);
    if (!owned.session)
      return res
        .status(owned.status)
        .json({ success: false, message: owned.message });
    const { session } = owned;

    if ((Date.now() - session.startTime) / 1000 > 120) {
      interviewSessions.delete(sessionId);
      return res
        .status(408)
        .json({ success: false, message: "Session expired" });
    }

    if (session.questionCount >= 5) {
      return res
        .status(400)
        .json({ success: false, message: "Max questions reached" });
    }

    const scope = await enforceAiScope({
      text: userAnswer,
      contextType: "interview",
      model: aiService.getModel({ useSystemInstruction: false }),
      userId: getOwnerId(req),
      feature: "interview_continue",
    });
    if (!scope.allowed) {
      return res.status(400).json({
        success: false,
        message: scope.refusalMessage,
      });
    }

    const model = aiService.getModel();
    if (!model) {
      return res.status(503).json({
        success: false,
        message: "AI interview service is currently unavailable",
      });
    }

    session.conversation.push({
      role: "user",
      content: userAnswer.trim().substring(0, 500),
      timestamp: Date.now(),
    });

    const nextQuestionNumber = session.questionCount + 1;
    const prompt = generateQuestionPrompt(session, nextQuestionNumber);

    const result = await aiService.withTimeout(model.generateContent(prompt));
    const nextQuestion = result.response.text().trim();

    session.conversation.push({
      role: "ai",
      content: nextQuestion,
      timestamp: Date.now(),
    });
    session.questionCount = nextQuestionNumber;

    res.json({
      success: true,
      data: {
        question: nextQuestion,
        questionNumber: nextQuestionNumber,
      },
    });
  } catch (error) {
    console.error("Continue error:", error.message);
    res.status(500).json({ success: false, message: "Failed to continue" });
  }
};

export const endInterview = async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId)
      return res
        .status(400)
        .json({ success: false, message: "Session required" });

    const owned = getOwnedSession(req, sessionId);
    if (!owned.session)
      return res
        .status(owned.status)
        .json({ success: false, message: owned.message });
    const { session } = owned;

    const model = aiService.getModel();
    if (!model) {
      return res.status(503).json({
        success: false,
        message: "AI interview service is currently unavailable",
      });
    }
    const prompt = generateFeedbackPrompt(session);

    const result = await aiService.withTimeout(model.generateContent(prompt));
    const responseText = result.response.text().trim();

    let feedback;
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      feedback = JSON.parse(jsonMatch ? jsonMatch[0] : responseText);
    } catch {
      feedback = { overallScore: 65, hiringRecommendation: "Consider" };
    }

    const userResponseCount = session.conversation.filter(
      (msg) => msg.role === "user",
    ).length;

    global.interviewFeedback.set(sessionId, {
      ownerId: getOwnerId(req),
      data: { feedback, questionsAnswered: userResponseCount },
    });

    interviewSessions.delete(sessionId);

    res.json({
      success: true,
      data: { feedback },
    });
  } catch (error) {
    console.error("End interview error:", error.message);
    res.status(500).json({ success: false, message: "Analysis failed" });
  }
};

export const getSessionStatus = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const owned = getOwnedSession(req, sessionId);
    if (!owned.session)
      return res
        .status(owned.status)
        .json({ success: false, message: owned.message });
    const { session } = owned;

    const sessionDuration = Math.floor((Date.now() - session.startTime) / 1000);
    if (sessionDuration > 120) {
      interviewSessions.delete(sessionId);
      return res.status(408).json({ success: false, message: "Expired" });
    }

    res.json({
      success: true,
      data: {
        questionCount: session.questionCount,
        timeRemaining: Math.max(0, 120 - sessionDuration),
        isActive: true,
      },
    });
  } catch (error) {
    console.error("Status error:", error.message);
    res.status(500).json({ success: false, message: "Status check failed" });
  }
};

export const saveRecording = async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (!req.file || !sessionId) {
      if (req.file && fs.existsSync(req.file.path))
        fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: "Invalid input" });
    }

    const owned = getOwnedSession(req, sessionId);
    if (!owned.session) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res
        .status(owned.status)
        .json({ success: false, message: owned.message });
    }

    const allowedTypes = [".wav", ".mp3", ".m4a"];
    const fileExtension = path.extname(req.file.originalname).toLowerCase();

    if (
      !allowedTypes.includes(fileExtension) ||
      req.file.size > 50 * 1024 * 1024
    ) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: "Invalid file" });
    }

    res.json({
      success: true,
      data: {
        sessionId,
        fileName: req.file.originalname,
        status: "saved",
      },
    });
  } catch (error) {
    console.error("Recording error:", error.message);
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ success: false, message: "Save failed" });
  }
};

export function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [key, session] of interviewSessions.entries()) {
    if (now - session.startTime > 10 * 60 * 1000) {
      interviewSessions.delete(key);
    }
  }
}

export default {
  createSession,
  continueInterview,
  endInterview,
  getSessionStatus,
  uploadResume,
  getFeedback,
  saveRecording,
  cleanupExpiredSessions,
};
