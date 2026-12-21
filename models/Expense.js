
const mongoose = require("mongoose");

const expenseSchema = new mongoose.Schema({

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

  amount: {
    type: Number,
    required: true,
    min: 0.01
  },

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

  description: {
    type: String,
    trim: true,
    default: ""
  },

  date: {
    type: Date,
    required: true,
    default: Date.now
  },

  paymentMethod: {
    type: String,
    enum: [
      "Cash",
      "UPI",
      "Debit Card",
      "Credit Card",
      "Net Banking",
      "Other"
    ],
    default: "UPI"
  }

}, { timestamps: true });

expenseSchema.index({ user: 1, date: -1 });
expenseSchema.index({ user: 1, category: 1, date: -1 });

module.exports = mongoose.model("Expense", expenseSchema);
