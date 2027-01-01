import User from "../models/user.js";
import aiService from "../services/ai.service.js";
import { enforceAiScope } from "../services/aiGuardrails.service.js";
import logger from "../utils/logger.js";

const DoubtAi = async (req, res) => {
  try {
    const { messages, title, description, testCases, startCode } = req.body || {};
    const userId = req.result?._id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ success: false, msg: "Authentication required" });
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ success: false, msg: "Messages array is required" });
    }

    // Check scope & prompt injection BEFORE deducting tokens
    const lastUserTurn = [...messages]
      .reverse()
      .find((m) => m?.role !== "model");
    const lastText = Array.isArray(lastUserTurn?.parts)
      ? lastUserTurn.parts.map((p) => p?.text || "").join("\n")
      : String(lastUserTurn?.content || "");

    const scopeCheck = await enforceAiScope({
      text: lastText,
      contextType: "dsa_doubt",
      model: aiService.getModel({ useSystemInstruction: false }),
      userId,
      feature: "doubt_chat_precheck",
    });

    if (!scopeCheck.allowed) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders();
      res.write(`data: ${scopeCheck.refusalMessage}\n\n`);
      res.write("data: [DONE]\n\n");
      return res.end();
    }

    // Atomic token deduction to prevent concurrent race conditions
    const updatedUser = await User.findOneAndUpdate(
      { _id: userId, tokensLeft: { $gte: 10 } },
      { $inc: { tokensLeft: -10 } },
      { new: true },
    );

    if (!updatedUser) {
      return res.status(403).json({
        success: false,
        msg: "Insufficient tokens. Please purchase more.",
      });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    let emittedChunks = 0;
    try {
      const result = await aiService.streamDoubtChat({
        messages,
        problemContext: { title, description, testCases, startCode },
        userId,
        onChunk: (chunkText) => {
          emittedChunks += 1;
          res.write(`data: ${chunkText}\n\n`);
        },
      });

      if (result.blocked) {
        res.write(`data: ${result.refusalMessage}\n\n`);
      }

      res.write("data: [DONE]\n\n");
      return res.end();
    } catch (streamErr) {
      if (emittedChunks === 0) {
        await User.updateOne({ _id: userId }, { $inc: { tokensLeft: 10 } }).catch(
          () => {},
        );
      }
      throw streamErr;
    }
  } catch (err) {
    logger.error({ err, requestId: req?.id }, "AI doubt chat streaming error");
    if (!res.headersSent) {
      return res.status(503).json({
        success: false,
        msg: "AI service is temporarily unavailable. Please try again later.",
      });
    }
    res.write("data: ⚠️ AI service is temporarily unavailable. Please try again later.\n\n");
    res.write("data: [DONE]\n\n");
    return res.end();
  }
};

export default DoubtAi;
