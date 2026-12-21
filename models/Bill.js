
const mongoose = require("mongoose");

const billSchema = new mongoose.Schema({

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

  provider: {
    type: String,
    trim: true,
    default: ""
  },

  category: {
    type: String,
    required: true,
    enum: [
      "Electricity",
      "Water",
      "Internet",
      "Mobile",
      "Rent",
      "Credit Card",
      "Insurance",
      "Education",
      "Other"
    ]
  },

  amount: {
    type: Number,
    required: true,
    min: 0.01
  },

  dueDate: {
    type: Date,
    required: true
  },

  status: {
    type: String,
    enum: ["Paid", "Unpaid"],
    default: "Unpaid"
  },

  paidDate: {
    type: Date,
    default: null
  },

  billingCycle: {
    type: String,
    enum: ["One-time", "Monthly", "Yearly"],
    default: "One-time"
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

billSchema.index({ user: 1, dueDate: 1 });

module.exports = mongoose.model("Bill", billSchema);
