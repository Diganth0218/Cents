
const mongoose = require("mongoose");

const savingsGoalSchema = new mongoose.Schema({

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  title: {
    type: String,
    required: true,
    trim: true
  },

  targetAmount: {
    type: Number,
    required: true,
    min: 0.01
  },

  currentAmount: {
    type: Number,
    default: 0,
    min: 0
  },

  targetDate: {
    type: Date,
    required: true
  },

  category: {
    type: String,
    required: true,
    enum: [
      "Emergency Fund",
      "Education",
      "Travel",
      "Gadget",
      "Vehicle",
      "Home",
      "Other"
    ]
  },

  status: {
    type: String,
    enum: ["Active", "Completed"],
    default: "Active"
  },

  notes: {
    type: String,
    trim: true,
    default: ""
  }

}, { timestamps: true });

savingsGoalSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("SavingsGoal", savingsGoalSchema);
