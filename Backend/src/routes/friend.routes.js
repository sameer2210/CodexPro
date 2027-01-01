import express from "express";
import * as friendController from "../controllers/friend.controller.js";
import { rateLimiter } from "../middlewares/authMiddleware.js";
import { userMiddleware } from "../middlewares/userMiddleware.js";

const friendRouter = express.Router();

friendRouter.use(userMiddleware);

friendRouter.get("/", friendController.listFriends);
friendRouter.get("/search", friendController.searchUsers);
friendRouter.get("/discover", friendController.discoverUsers);
friendRouter.post("/request", rateLimiter, friendController.sendRequest);
friendRouter.post("/:friendshipId/accept", friendController.acceptRequest);
friendRouter.post("/:friendshipId/reject", friendController.rejectRequest);
friendRouter.post("/:friendshipId/block", friendController.blockUser);
friendRouter.delete("/:friendshipId", friendController.removeFriend);

export default friendRouter;
