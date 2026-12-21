
const mongoose = require("mongoose");

const incomeSchema = new mongoose.Schema({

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

  source: {
    type: String,
    required: true,
    enum: [
      "Salary",
      "Freelance",
      "Business",
      "Allowance",
      "Investment",
      "Other"
    ]
  },

  amount: {
    type: Number,
    required: true,
    min: 0.01
  },

  date: {
    type: Date,
    required: true,
    default: Date.now
  },

  description: {
    type: String,
    trim: true,
    default: ""
  }

}, { timestamps: true });

incomeSchema.index({ user: 1, date: -1 });

module.exports = mongoose.model("Income", incomeSchema);
