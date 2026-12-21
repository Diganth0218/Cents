
const express = require("express");
const mongoose = require("mongoose");

const Income = require("../models/Income");
const authMiddleware = require("../middleware/authMiddleware");
const { buildListQuery } = require("../utils/listQuery");

const router = express.Router();

router.use(authMiddleware);

const allowedFields = [
  "title",
  "source",
  "amount",
  "date",
  "description"
];

const isValidDate = value =>
  !Number.isNaN(new Date(value).getTime());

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

  return res.status(500).json({ message });
};


// ADD INCOME
router.post("/", async (req, res) => {
  try {
    const {
      title,
      source,
      amount,
      date,
      description
    } = req.body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      !source ||
      amount === undefined ||
      amount === null ||
      amount === ""
    ) {
      return res.status(400).json({
        message: "Title, source and amount are required."
      });
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        message: "Amount must be a valid positive number."
      });
    }

    if (date && !isValidDate(date)) {
      return res.status(400).json({
        message: "Please provide a valid income date."
      });
    }

    const income = await Income.create({
      user: req.userId,
      title: title.trim(),
      source,
      amount: numericAmount,
      date,
      description
    });

    return res.status(201).json({
      message: "Income added successfully.",
      income
    });

  } catch (error) {
    return handleError(res, error, "Failed to add income.");
  }
});


// GET ALL USER INCOME
router.get("/", async (req, res) => {
  try {
    const { filter, limit, skip, error } = buildListQuery(req.query, "date");

    if (error) {
      return res.status(400).json({ message: error });
    }

    let query = Income.find({
      user: req.userId,
      ...filter
    }).sort({ date: -1 });

    if (skip) query = query.skip(skip);
    if (limit) query = query.limit(limit);

    const incomes = await query;

    const total = incomes.reduce(
      (sum, income) => sum + income.amount,
      0
    );

    return res.status(200).json({
      count: incomes.length,
      total,
      incomes
    });

  } catch (error) {
    return handleError(res, error, "Failed to fetch income.");
  }
});


// GET ONE INCOME RECORD
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid income ID."
      });
    }

    const income = await Income.findOne({
      _id: id,
      user: req.userId
    });

    if (!income) {
      return res.status(404).json({
        message: "Income record not found."
      });
    }

    return res.status(200).json({ income });

  } catch (error) {
    return handleError(res, error, "Failed to fetch income.");
  }
});


// UPDATE INCOME
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid income ID."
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
          message: "Income title cannot be empty."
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
      !isValidDate(updates.date)
    ) {
      return res.status(400).json({
        message: "Invalid income date."
      });
    }

    const income = await Income.findOneAndUpdate(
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

    if (!income) {
      return res.status(404).json({
        message: "Income record not found."
      });
    }

    return res.status(200).json({
      message: "Income updated successfully.",
      income
    });

  } catch (error) {
    return handleError(res, error, "Failed to update income.");
  }
});


// DELETE INCOME
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid income ID."
      });
    }

    const income = await Income.findOneAndDelete({
      _id: id,
      user: req.userId
    });

    if (!income) {
      return res.status(404).json({
        message: "Income record not found."
      });
    }

    return res.status(200).json({
      message: "Income deleted successfully."
    });

  } catch (error) {
    return handleError(res, error, "Failed to delete income.");
  }
});

module.exports = router;
