import express from "express";
import { userMiddleware } from "../middlewares/userMiddleware.js";
import Playlist from "../models/playlist.js";

const playlistRouter = express.Router();

playlistRouter.post("/", userMiddleware, async (req, res) => {
  try {
    const playlist = new Playlist({
      name: req.body.name,
      user: req.result._id,
      problems: [],
    });
    await playlist.save();
    res.status(201).json({
      success: true,
      data: playlist,
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: "Failed to create playlist",
      error: err.message,
    });
  }
});

playlistRouter.post("/:id/problems", userMiddleware, async (req, res) => {
  try {
    const playlist = await Playlist.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.result._id,
        problems: { $ne: req.body.problemId },
      },
      {
        $addToSet: { problems: req.body.problemId },
      },
      { new: true },
    ).populate({
      path: "problems",
      select: "title difficulty tags acceptance description",
    });

    if (!playlist) {
      return res.status(404).json({
        success: false,
        message: "Playlist not found or problem already exists in playlist",
      });
    }

    res.status(200).json({
      success: true,
      data: playlist,
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: "Failed to add problem to playlist",
      error: err.message,
    });
  }
});

playlistRouter.get("/user", userMiddleware, async (req, res) => {
  try {
    const playlists = await Playlist.find({ user: req.result._id })
      .sort({ updatedAt: -1 })
      .limit(50)
      .populate({
        path: "problems",
        select: "title difficulty tags",
      });

    res.status(200).json({
      success: true,
      data: playlists,
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Failed to fetch playlists",
    });
  }
});

playlistRouter.get("/:id", userMiddleware, async (req, res) => {
  try {
    const playlist = await Playlist.findOne({
      _id: req.params.id,
      user: req.result._id,
    }).populate({
      path: "problems",
      select: "title difficulty tags acceptance description",
    });

    if (!playlist) {
      return res.status(404).json({
        success: false,
        message: "Playlist not found",
      });
    }

    res.status(200).json({
      success: true,
      data: playlist,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch playlist",
      error: err.message,
    });
  }
});

playlistRouter.delete(
  "/:playlistId/problems/:problemId",
  userMiddleware,
  async (req, res) => {
    try {
      const playlist = await Playlist.findOneAndUpdate(
        {
          _id: req.params.playlistId,
          user: req.result._id,
        },
        {
          $pull: { problems: req.params.problemId },
        },
        { new: true },
      ).populate({
        path: "problems",
        select: "title difficulty tags acceptance description",
      });

      if (!playlist) {
        return res.status(404).json({
          success: false,
          message: "Playlist not found or you dont have permission",
        });
      }

      res.status(200).json({
        success: true,
        data: playlist,
        message: "Problem removed from playlist",
      });
    } catch (err) {
      res.status(400).json({
        success: false,
        message: "Failed to remove problem from playlist",
        error: err.message,
      });
    }
  },
);

playlistRouter.delete("/:id", userMiddleware, async (req, res) => {
  try {
    const playlist = await Playlist.findOneAndDelete({
      _id: req.params.id,
      user: req.result._id,
    });

    if (!playlist) {
      return res.status(404).json({
        success: false,
        message: "Playlist not found or you do not have permission to delete",
      });
    }

    res.status(200).json({
      success: true,
      message: "Playlist deleted successfully",
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: "Failed to delete playlist",
      error: err.message,
    });
  }
});

export default playlistRouter;
