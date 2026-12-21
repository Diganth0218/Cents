
const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema({

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  name: {
    type: String,
    required: true,
    trim: true
  },

  provider: {
    type: String,
    trim: true,
    default: ""
  },

  category: {
    type: String,
    required: true,
    enum: [
      "Entertainment",
      "Music",
      "Software",
      "Education",
      "Gaming",
      "Shopping",
      "Other"
    ]
  },

  amount: {
    type: Number,
    required: true,
    min: 0.01
  },

  billingCycle: {
    type: String,
    required: true,
    enum: ["Monthly", "Yearly"]
  },

  startDate: {
    type: Date,
    required: true
  },

  nextRenewalDate: {
    type: Date,
    required: true
  },

  status: {
    type: String,
    enum: ["Active", "Paused", "Cancelled"],
    default: "Active"
  },

  reminderDays: {
    type: Number,
    min: 0,
    max: 30,
    default: 3
  },

  notes: {
    type: String,
    trim: true,
    default: ""
  }

}, { timestamps: true });

subscriptionSchema.index({ user: 1, nextRenewalDate: 1 });

module.exports = mongoose.model("Subscription", subscriptionSchema);
