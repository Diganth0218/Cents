const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  type: {
    type: String,
    required: true,
    enum: ["Bill", "Subscription", "Savings"]
  },

  title: {
    type: String,
    required: true,
    trim: true
  },

  message: {
    type: String,
    required: true,
    trim: true
  },

  status: {
    type: String,
    required: true,
    enum: ["Upcoming", "Overdue", "Savings"]
  },

  // The due / renewal / target date this alert is about.
  date: {
    type: Date,
    required: true
  },

  href: {
    type: String,
    default: "/dashboard"
  },

  // Id of the Bill / Subscription / SavingsGoal this alert came from.
  refId: {
    type: String,
    default: ""
  },

  // Stable per-alert key used to avoid generating duplicates on every sync,
  // e.g. "bill:<id>:2026-01-15:Overdue".
  dedupeKey: {
    type: String,
    required: true
  },

  isRead: {
    type: Boolean,
    default: false
  },

  isDismissed: {
    type: Boolean,
    default: false
  }

}, { timestamps: true });

notificationSchema.index({ user: 1, dedupeKey: 1 }, { unique: true });
notificationSchema.index({ user: 1, isDismissed: 1, date: 1 });

module.exports = mongoose.model("Notification", notificationSchema);
