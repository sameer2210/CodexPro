import mongoose from "mongoose";
const { Schema } = mongoose;

const userScehma = Schema(
  {
    firstName: {
      type: String,
      required: true,
      minLength: 3,
      maxLength: 20,
    },
    lastName: {
      type: String,
      minLength: 3,
      maxLength: 20,
      required: false,
    },
    emailId: {
      type: String,
      required: function () {
        return !this.phoneNumber;
      },
      trim: true,
      lowercase: true,
      default: undefined,
    },
    phoneNumber: {
      type: String,
      trim: true,
      default: undefined,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
      default: undefined,
    },
    password: {
      type: String,
      // Google-only, mobile-OTP, and passwordless OTP accounts do not require a password
      required: function () {
        return !this.googleId && !this.phoneNumber && !this.isPasswordless;
      },
    },
    isPasswordless: {
      type: Boolean,
      default: false,
    },
    age: {
      type: Number,
      min: 6,
      max: 80,
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    problemSolved: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "problem",
          solvedAt: { type: Date, default: Date.now },
        },
      ],
    },
    contestsCompleted: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: "contest",
          completedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    isPremium: {
      type: Boolean,
      default: false,
    },
    bookmarkedProblems: {
      type: [{ type: Schema.Types.ObjectId, ref: "problem" }],
      default: [],
    },
    tokensLeft: {
      type: Number,
      default: 10,
    },
    premiumExpiry: {
      type: Date,
      default: null,
    },
    profileImage: {
      type: String,
      default: null,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    phoneVerified: {
      type: Boolean,
      default: false,
    },
    authProviders: {
      type: [String],
      enum: ["password", "email_otp", "mobile_otp", "google"],
      default: [],
    },
    socialLinks: {
      linkedin: { type: String, default: "" },
      github: { type: String, default: "" },
      twitter: { type: String, default: "" },
      website: { type: String, default: "" },
    },
    username: {
      type: String,
      trim: true,
      maxLength: 40,
      default: "",
    },
    bio: {
      type: String,
      trim: true,
      maxLength: 300,
      default: "",
    },
    skills: {
      type: [String],
      default: [],
    },
    points: {
      type: Number,
      default: 0,
    },
    streak: {
      type: Number,
      default: 0,
    },
    lastContestCompletion: {
      type: Date,
      default: null,
    },
    contestHistory: {
      type: [
        {
          contestId: {
            type: Schema.Types.ObjectId,
            ref: "contest",
          },
          rank: Number,
          score: Number,
          problemsSolved: Number,
          totalRuntime: Number,
        },
      ],
      default: [],
    },
    paymentHistory: [
      {
        orderId: { type: String },
        paymentId: { type: String },
        amount: { type: Number },
        plan: { type: String },
        date: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true },
);

userScehma.index(
  { emailId: 1 },
  { unique: true, partialFilterExpression: { emailId: { $type: "string" } } },
);
userScehma.index(
  { phoneNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { phoneNumber: { $type: "string" } },
  },
);
userScehma.index(
  { "paymentHistory.paymentId": 1 },
  { sparse: true },
);

userScehma.post("findOneAndDelete", async (userInfo) => {
  if (userInfo) {
    await mongoose.model("submission").deleteMany({ userId: userInfo._id });
  }
});

const User = mongoose.models.user || mongoose.model("user", userScehma);
export default User;
