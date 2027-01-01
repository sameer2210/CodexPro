import http from "http";
import mongoose from "mongoose";
import cron from "node-cron";
import app from "./src/app.js";
import config from "./src/config/config.js";
import connectToDb from "./src/db/db.js";
import logger, { fatalLogger, flushLogs } from "./src/utils/logger.js";
import { setIO } from "./src/config/socket.js";
import redisWrapper from "./src/config/redis.js";
import { assertSmsOtpProductionConfig } from "./src/config/smsOtpConfig.js";
import { autoFinalizeContestRankings } from "./src/controllers/leaderboardController.js";
import { initializePlatformProblems } from "./src/services/problemInitialization.service.js";
import { initSocketServer, roomManager } from "./src/socket/index.js";

assertSmsOtpProductionConfig();

const server = http.createServer(app);
const io = initSocketServer(server, {
  allowedOrigins: config.FRONTEND_URLS,
});

setIO(io);

// Connect Redis in background
redisWrapper.connect().catch(() => {});

// Schedule contest auto-finalization every 5 minutes
const contestCronTask = cron.schedule("*/5 * * * *", () => {
  autoFinalizeContestRankings().catch((err) =>
    logger.error({ err }, "Contest auto-finalization cron failed"),
  );
});

/* -------------------- START SERVER & GRACEFUL SHUTDOWN -------------------- */

let isShuttingDown = false;

export const gracefulShutdown = async ({
  signal = "SIGTERM",
  exitCode = 0,
  fatalError = null,
} = {}) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  if (fatalError) {
    fatalLogger.fatal({ err: fatalError, signal }, "Fatal process error");
  } else {
    logger.info({ signal }, "Graceful shutdown initiated");
  }

  const forceTimer = setTimeout(async () => {
    await flushLogs();
    process.exit(exitCode || 1);
  }, 10000);
  if (typeof forceTimer.unref === "function") {
    forceTimer.unref();
  }

  try {
    if (typeof contestCronTask?.stop === "function") {
      contestCronTask.stop();
    }

    await new Promise((resolve) => {
      if (io && typeof io.close === "function") {
        io.close(() => resolve());
      } else {
        resolve();
      }
    });

    await new Promise((resolve) => {
      if (server.listening) {
        server.close(() => resolve());
      } else {
        resolve();
      }
    });

    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }

    if (typeof redisWrapper?.disconnect === "function") {
      await redisWrapper.disconnect().catch(() => {});
    }
  } catch (shutdownErr) {
    fatalLogger.fatal({ err: shutdownErr }, "Error during graceful shutdown");
    exitCode = 1;
  } finally {
    clearTimeout(forceTimer);
    await flushLogs();
    process.exit(exitCode);
  }
};

process.on("unhandledRejection", (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  gracefulShutdown({ signal: "unhandledRejection", exitCode: 1, fatalError: err });
});

process.on("uncaughtException", (err) => {
  gracefulShutdown({ signal: "uncaughtException", exitCode: 1, fatalError: err });
});

process.on("SIGINT", () => {
  gracefulShutdown({ signal: "SIGINT", exitCode: 0 });
});

process.on("SIGTERM", () => {
  gracefulShutdown({ signal: "SIGTERM", exitCode: 0 });
});

export const startServer = async () => {
  try {
    const dbConnected = await connectToDb({ throwOnError: true });
    if (dbConnected) {
      await initializePlatformProblems();
    }

    await new Promise((resolve) => {
      server.listen(config.PORT, "0.0.0.0", () => {
        logger.info({ port: config.PORT, host: "0.0.0.0" }, "Server running");
        resolve();
      });
    });
  } catch (err) {
    await gracefulShutdown({
      signal: "startupFailure",
      exitCode: 1,
      fatalError: err instanceof Error ? err : new Error(String(err)),
    });
  }
};

startServer();

export { io, roomManager, server };
