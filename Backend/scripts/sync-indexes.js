import "dotenv/config";
import mongoose from "mongoose";
import connectToDb from "../src/db/db.js";
import logger from "../src/utils/logger.js";

// Import active models so Mongoose registers all schemas & indexes
import "../src/models/user.js";
import "../src/models/team.model.js";
import "../src/models/project.model.js";
import "../src/models/message.model.js";
import "../src/models/problem.js";
import "../src/models/submission.js";
import "../src/models/contest.js";
import "../src/models/contestSubmission.js";
import "../src/models/paymentOrder.model.js";
import "../src/models/playlist.js";
import "../src/models/discussion.js";
import "../src/models/comment.js";
import "../src/models/collabRoom.model.js";
import "../src/models/collabInvitation.model.js";
import "../src/models/collabMessage.model.js";
import "../src/models/chatConversation.model.js";
import "../src/models/chatMessage.model.js";
import "../src/models/friendship.model.js";
import "../src/models/notification.model.js";
import "../src/models/smsOtp.model.js";
import "../src/models/smsOtpSendQuota.model.js";
import "../src/modules/identity/models/revokedToken.model.js";
import "../src/modules/identity/models/userSession.model.js";
import "../src/modules/identity/models/emailVerification.model.js";
import "../src/modules/identity/models/otpVerification.model.js";
import "../src/modules/identity/models/otpRateLimit.model.js";
import "../src/modules/teams/models/teamInvitation.model.js";

const syncAllIndexes = async () => {
  await connectToDb({ throwOnError: true });
  const modelNames = mongoose.modelNames();
  for (const name of modelNames) {
    const model = mongoose.model(name);
    await model.syncIndexes();
    logger.info({ model: name }, "Synchronized MongoDB indexes");
  }
  await mongoose.connection.close();
};

syncAllIndexes().catch((err) => {
  logger.error({ err }, "Index synchronization failed");
  process.exit(1);
});
