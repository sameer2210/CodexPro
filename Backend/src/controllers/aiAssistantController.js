import aiService from "../services/ai.service.js";
import logger from "../utils/logger.js";

export const handleAssistantQuery = async (req, res) => {
  try {
    const query = req.body?.query;
    if (!query || typeof query !== "string" || !query.trim()) {
      return res.status(400).json({
        success: false,
        error: "Query parameter is required",
      });
    }

    const userId = req.result?._id || req.user?._id || null;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const result = await aiService.streamAssistantQuery({
      query,
      userId,
      onChunk: (chunkText) => {
        res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
      },
    });

    if (result.blocked) {
      res.write(`data: ${JSON.stringify({ text: result.refusalMessage })}\n\n`);
      return res.end();
    }

    try {
      const potentialJson = String(result.fullText || "").trim();
      if (potentialJson.startsWith("{") && potentialJson.endsWith("}")) {
        const jsonResponse = JSON.parse(potentialJson);
        if (
          typeof jsonResponse.route === "string" &&
          jsonResponse.route.startsWith("/")
        ) {
          res.write(`event: navigation\ndata: ${potentialJson}\n\n`);
        }
      }
    } catch {
      // Not a JSON navigation response
    }

    return res.end();
  } catch (error) {
    logger.error({ err: error, requestId: req?.id }, "AI assistant query failed");
    if (!res.headersSent) {
      return res.status(503).json({
        success: false,
        error: "AI service is temporarily unavailable.",
      });
    }
    res.write(
      `event: error\ndata: ${JSON.stringify({ error: "Failed to process your request." })}\n\n`,
    );
    return res.end();
  }
};

export default { handleAssistantQuery };
