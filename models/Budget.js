const mongoose = require("mongoose");

const budgetSchema = new mongoose.Schema({

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  // Same categories as Expense, so spending can be matched directly.
  category: {
    type: String,
    required: true,
    enum: [
      "Food",
      "Transport",
      "Shopping",
      "Entertainment",
      "Bills",
      "Health",
      "Education",
      "Other"
    ]
  },

  // Budget month, stored as YYYY-MM.
  month: {
    type: String,
    required: true,
    match: [/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be in YYYY-MM format."]
  },

  limitAmount: {
    type: Number,
    required: true,
    min: 0.01
  },

  notes: {
    type: String,
    trim: true,
    default: ""
  }

}, { timestamps: true });

// One budget per category per month per user.
budgetSchema.index(
  { user: 1, category: 1, month: 1 },
  { unique: true }
);

module.exports = mongoose.model("Budget", budgetSchema);
