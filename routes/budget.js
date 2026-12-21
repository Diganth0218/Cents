const express = require("express");
const mongoose = require("mongoose");

const Budget = require("../models/Budget");
const Expense = require("../models/Expense");
const authMiddleware = require("../middleware/authMiddleware");
const { monthRange, MONTH_PATTERN } = require("../utils/listQuery");

const router = express.Router();

router.use(authMiddleware);

const EXPENSE_CATEGORIES = [
  "Food",
  "Transport",
  "Shopping",
  "Entertainment",
  "Bills",
  "Health",
  "Education",
  "Other"
];

const allowedFields = ["category", "month", "limitAmount", "notes"];

const handleError = (res, error, message) => {
  if (error.code === 11000) {
    return res.status(409).json({
      message: "A budget already exists for this category and month."
    });
  }

  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({ message: error.message });
  }

  console.error(message, error);
  return res.status(500).json({ message });
};

const isValidMonth = value =>
  typeof value === "string" && MONTH_PATTERN.test(value);

// Attach this month's actual spending for the budget's category.
async function enrichBudget(budget) {
  const doc = budget.toObject ? budget.toObject() : budget;
  const { start, end } = monthRange(doc.month);

  const [result] = await Expense.aggregate([
    {
      $match: {
        user: new mongoose.Types.ObjectId(doc.user),
        category: doc.category,
        date: { $gte: start, $lt: end }
      }
    },
    { $group: { _id: null, total: { $sum: "$amount" } } }
  ]);

  const spent = Math.round((result?.total || 0) * 100) / 100;
  const limitAmount = Number(doc.limitAmount) || 0;

  return {
    ...doc,
    spent,
    remaining: Math.round((limitAmount - spent) * 100) / 100,
    percentUsed: limitAmount > 0
      ? Math.round((spent / limitAmount) * 1000) / 10
      : 0,
    exceeded: spent > limitAmount
  };
}

async function enrichBudgets(budgets) {
  return Promise.all(budgets.map(enrichBudget));
}

function validateBudgetFields(fields) {
  if (fields.category !== undefined && !EXPENSE_CATEGORIES.includes(fields.category)) {
    return "Invalid expense category.";
  }
  if (fields.month !== undefined && !isValidMonth(fields.month)) {
    return "Month must be in YYYY-MM format.";
  }
  if (fields.limitAmount !== undefined) {
    const amount = Number(fields.limitAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return "Limit amount must be a valid positive number.";
    }
    fields.limitAmount = amount;
  }
  return null;
}

// CREATE BUDGET
router.post("/", async (req, res) => {
  try {
    const { category, month, limitAmount, notes } = req.body;

    if (!category || !month || limitAmount === undefined || limitAmount === "") {
      return res.status(400).json({
        message: "Please provide category, month and limit amount."
      });
    }

    const fields = { category, month, limitAmount };
    const validationError = validateBudgetFields(fields);

    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const existing = await Budget.findOne({
      user: req.userId,
      category: fields.category,
      month: fields.month
    });

    if (existing) {
      return res.status(409).json({
        message: "A budget already exists for this category and month."
      });
    }

    const budget = await Budget.create({
      user: req.userId,
      category: fields.category,
      month: fields.month,
      limitAmount: fields.limitAmount,
      notes: typeof notes === "string" ? notes.trim() : ""
    });

    return res.status(201).json({
      message: "Budget created successfully.",
      budget: await enrichBudget(budget)
    });
  } catch (error) {
    return handleError(res, error, "Failed to create budget.");
  }
});

// GET ALL USER BUDGETS (?month=YYYY-MM to filter)
router.get("/", async (req, res) => {
  try {
    if (req.query.month !== undefined && !isValidMonth(req.query.month)) {
      return res.status(400).json({
        message: "Month must be in YYYY-MM format."
      });
    }

    const filter = { user: req.userId };
    if (req.query.month) filter.month = req.query.month;

    const budgets = await Budget.find(filter).sort({ month: -1, category: 1 });
    const enriched = await enrichBudgets(budgets);

    return res.status(200).json({
      count: enriched.length,
      budgets: enriched
    });
  } catch (error) {
    return handleError(res, error, "Failed to fetch budgets.");
  }
});

// GET ONE BUDGET
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid budget ID." });
    }

    const budget = await Budget.findOne({
      _id: req.params.id,
      user: req.userId
    });

    if (!budget) {
      return res.status(404).json({ message: "Budget not found." });
    }

    return res.status(200).json({ budget: await enrichBudget(budget) });
  } catch (error) {
    return handleError(res, error, "Failed to fetch budget.");
  }
});

// UPDATE BUDGET
router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid budget ID." });
    }

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No valid fields provided for update."
      });
    }

    const validationError = validateBudgetFields(updates);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const existing = await Budget.findOne({
      _id: req.params.id,
      user: req.userId
    });

    if (!existing) {
      return res.status(404).json({ message: "Budget not found." });
    }

    const category = updates.category ?? existing.category;
    const month = updates.month ?? existing.month;

    const duplicate = await Budget.findOne({
      user: req.userId,
      category,
      month,
      _id: { $ne: req.params.id }
    });

    if (duplicate) {
      return res.status(409).json({
        message: "A budget already exists for this category and month."
      });
    }

    const budget = await Budget.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      updates,
      { new: true, runValidators: true }
    );

    return res.status(200).json({
      message: "Budget updated successfully.",
      budget: await enrichBudget(budget)
    });
  } catch (error) {
    return handleError(res, error, "Failed to update budget.");
  }
});

// DELETE BUDGET
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid budget ID." });
    }

    const budget = await Budget.findOneAndDelete({
      _id: req.params.id,
      user: req.userId
    });

    if (!budget) {
      return res.status(404).json({ message: "Budget not found." });
    }

    return res.status(200).json({
      message: "Budget deleted successfully."
    });
  } catch (error) {
    return handleError(res, error, "Failed to delete budget.");
  }
});

module.exports = router;
