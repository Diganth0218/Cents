
const express = require("express");
const mongoose = require("mongoose");

const Expense = require("../models/Expense");
const authMiddleware = require("../middleware/authMiddleware");
const { buildListQuery } = require("../utils/listQuery");

const router = express.Router();

const allowedFields = [
  "title",
  "amount",
  "category",
  "description",
  "date",
  "paymentMethod"
];

const handleError = (res, error, message) => {
  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      message: error.message
    });
  }

  console.error(message, error);

  return res.status(500).json({
    message
  });
};


// ADD NEW EXPENSE
router.post("/", authMiddleware, async (req, res) => {
  try {
    const {
      title,
      amount,
      category,
      description,
      date,
      paymentMethod
    } = req.body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      amount === undefined ||
      amount === null ||
      amount === "" ||
      !category
    ) {
      return res.status(400).json({
        message: "Title, amount and category are required."
      });
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        message: "Amount must be a valid positive number."
      });
    }

    if (date && Number.isNaN(new Date(date).getTime())) {
      return res.status(400).json({
        message: "Please provide a valid expense date."
      });
    }

    const expense = await Expense.create({
      user: req.userId,
      title: title.trim(),
      amount: numericAmount,
      category,
      description,
      date,
      paymentMethod
    });

    return res.status(201).json({
      message: "Expense added successfully.",
      expense
    });

  } catch (error) {
    return handleError(res, error, "Failed to add expense.");
  }
});


// GET ALL USER EXPENSES
router.get("/", authMiddleware, async (req, res) => {
  try {
    const { filter, limit, skip, error } = buildListQuery(req.query, "date");

    if (error) {
      return res.status(400).json({ message: error });
    }

    let query = Expense.find({
      user: req.userId,
      ...filter
    }).sort({ date: -1 });

    if (skip) query = query.skip(skip);
    if (limit) query = query.limit(limit);

    const expenses = await query;

    return res.status(200).json({
      count: expenses.length,
      expenses
    });

  } catch (error) {
    return handleError(res, error, "Failed to fetch expenses.");
  }
});


// UPDATE AN EXPENSE
router.put("/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid expense ID."
      });
    }

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: "No valid fields provided for update."
      });
    }

    if (updates.title !== undefined) {
      if (
        typeof updates.title !== "string" ||
        !updates.title.trim()
      ) {
        return res.status(400).json({
          message: "Expense title cannot be empty."
        });
      }

      updates.title = updates.title.trim();
    }

    if (updates.amount !== undefined) {
      const numericAmount = Number(updates.amount);

      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        return res.status(400).json({
          message: "Amount must be a valid positive number."
        });
      }

      updates.amount = numericAmount;
    }

    if (
      updates.date !== undefined &&
      Number.isNaN(new Date(updates.date).getTime())
    ) {
      return res.status(400).json({
        message: "Please provide a valid expense date."
      });
    }

    const expense = await Expense.findOneAndUpdate(
      {
        _id: id,
        user: req.userId
      },
      updates,
      {
        new: true,
        runValidators: true
      }
    );

    if (!expense) {
      return res.status(404).json({
        message: "Expense not found."
      });
    }

    return res.status(200).json({
      message: "Expense updated successfully.",
      expense
    });

  } catch (error) {
    return handleError(res, error, "Failed to update expense.");
  }
});


// DELETE AN EXPENSE
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid expense ID."
      });
    }

    const expense = await Expense.findOneAndDelete({
      _id: id,
      user: req.userId
    });

    if (!expense) {
      return res.status(404).json({
        message: "Expense not found."
      });
    }

    return res.status(200).json({
      message: "Expense deleted successfully."
    });

  } catch (error) {
    return handleError(res, error, "Failed to delete expense.");
  }
});

module.exports = router;
