
const express = require("express");
const mongoose = require("mongoose");

const SavingsGoal = require("../models/SavingsGoal");
const authMiddleware = require("../middleware/authMiddleware");
const { buildListQuery } = require("../utils/listQuery");

const router = express.Router();

router.use(authMiddleware);

const allowedFields = [
  "title",
  "targetAmount",
  "targetDate",
  "category",
  "notes"
];

const isValidDate = value =>
  !Number.isNaN(new Date(value).getTime());

const formatGoal = goal => {
  const data = goal.toObject();

  data.progress = Math.min(
    100,
    (goal.currentAmount / goal.targetAmount) * 100
  );

  data.remainingAmount = Math.max(
    0,
    goal.targetAmount - goal.currentAmount
  );

  return data;
};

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


// CREATE SAVINGS GOAL
router.post("/", async (req, res) => {
  try {
    const {
      title,
      targetAmount,
      currentAmount,
      targetDate,
      category,
      notes
    } = req.body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      targetAmount === undefined ||
      targetAmount === null ||
      targetAmount === "" ||
      !targetDate ||
      !category
    ) {
      return res.status(400).json({
        message: "Please provide all required savings goal details."
      });
    }

    const target = Number(targetAmount);
    const current = Number(currentAmount ?? 0);

    if (!Number.isFinite(target) || target <= 0) {
      return res.status(400).json({
        message: "Target amount must be greater than zero."
      });
    }

    if (!Number.isFinite(current) || current < 0) {
      return res.status(400).json({
        message: "Current savings cannot be negative."
      });
    }

    if (current > target) {
      return res.status(400).json({
        message: "Current savings cannot exceed the target amount."
      });
    }

    if (!isValidDate(targetDate)) {
      return res.status(400).json({
        message: "Please provide a valid target date."
      });
    }

    const goal = await SavingsGoal.create({
      user: req.userId,
      title: title.trim(),
      targetAmount: target,
      currentAmount: current,
      targetDate,
      category,
      notes,
      status: current >= target ? "Completed" : "Active"
    });

    return res.status(201).json({
      message: "Savings goal created successfully.",
      goal: formatGoal(goal)
    });

  } catch (error) {
    return handleError(res, error, "Failed to create savings goal.");
  }
});


// GET ALL SAVINGS GOALS
router.get("/", async (req, res) => {
  try {
    const { filter, limit, skip, error } = buildListQuery(req.query, "createdAt");

    if (error) {
      return res.status(400).json({ message: error });
    }

    let query = SavingsGoal.find({
      user: req.userId,
      ...filter
    }).sort({ createdAt: -1 });

    if (skip) query = query.skip(skip);
    if (limit) query = query.limit(limit);

    const goals = await query;

    const totalTarget = goals.reduce(
      (sum, goal) => sum + goal.targetAmount,
      0
    );

    const totalSaved = goals.reduce(
      (sum, goal) => sum + goal.currentAmount,
      0
    );

    return res.status(200).json({
      count: goals.length,
      totalTarget,
      totalSaved,
      goals: goals.map(formatGoal)
    });

  } catch (error) {
    return handleError(res, error, "Failed to fetch savings goals.");
  }
});


// GET ONE SAVINGS GOAL
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid savings goal ID."
      });
    }

    const goal = await SavingsGoal.findOne({
      _id: id,
      user: req.userId
    });

    if (!goal) {
      return res.status(404).json({
        message: "Savings goal not found."
      });
    }

    return res.status(200).json({
      goal: formatGoal(goal)
    });

  } catch (error) {
    return handleError(res, error, "Failed to fetch savings goal.");
  }
});


// UPDATE SAVINGS GOAL
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid savings goal ID."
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
          message: "Savings goal title cannot be empty."
        });
      }

      updates.title = updates.title.trim();
    }

    if (updates.targetAmount !== undefined) {
      const target = Number(updates.targetAmount);

      if (!Number.isFinite(target) || target <= 0) {
        return res.status(400).json({
          message: "Target amount must be greater than zero."
        });
      }

      updates.targetAmount = target;
    }

    if (
      updates.targetDate !== undefined &&
      !isValidDate(updates.targetDate)
    ) {
      return res.status(400).json({
        message: "Invalid target date."
      });
    }

    const existingGoal = await SavingsGoal.findOne({
      _id: id,
      user: req.userId
    });

    if (!existingGoal) {
      return res.status(404).json({
        message: "Savings goal not found."
      });
    }

    const finalTarget =
      updates.targetAmount ?? existingGoal.targetAmount;

    if (finalTarget < existingGoal.currentAmount) {
      return res.status(400).json({
        message: "Target amount cannot be less than current savings."
      });
    }

    updates.status =
      existingGoal.currentAmount >= finalTarget
        ? "Completed"
        : "Active";

    const goal = await SavingsGoal.findOneAndUpdate(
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

    return res.status(200).json({
      message: "Savings goal updated successfully.",
      goal: formatGoal(goal)
    });

  } catch (error) {
    return handleError(res, error, "Failed to update savings goal.");
  }
});


// ADD CONTRIBUTION TO SAVINGS GOAL
router.patch("/:id/contribute", async (req, res) => {
  try {
    const { id } = req.params;
    const { amount } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid savings goal ID."
      });
    }

    const contribution = Number(amount);

    if (
      amount === undefined ||
      amount === null ||
      amount === "" ||
      !Number.isFinite(contribution) ||
      contribution <= 0
    ) {
      return res.status(400).json({
        message: "Contribution must be a valid positive amount."
      });
    }

    const goal = await SavingsGoal.findOne({
      _id: id,
      user: req.userId
    });

    if (!goal) {
      return res.status(404).json({
        message: "Savings goal not found."
      });
    }

    if (goal.status === "Completed") {
      return res.status(400).json({
        message: "This savings goal is already completed."
      });
    }

    const remaining = goal.targetAmount - goal.currentAmount;

    if (contribution > remaining) {
      return res.status(400).json({
        message: `Contribution exceeds the remaining target of ${remaining}.`
      });
    }

    goal.currentAmount += contribution;

    if (goal.currentAmount >= goal.targetAmount) {
      goal.currentAmount = goal.targetAmount;
      goal.status = "Completed";
    }

    await goal.save();

    return res.status(200).json({
      message: "Savings contribution added successfully.",
      goal: formatGoal(goal)
    });

  } catch (error) {
    return handleError(res, error, "Failed to add savings contribution.");
  }
});


// DELETE SAVINGS GOAL
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid savings goal ID."
      });
    }

    const goal = await SavingsGoal.findOneAndDelete({
      _id: id,
      user: req.userId
    });

    if (!goal) {
      return res.status(404).json({
        message: "Savings goal not found."
      });
    }

    return res.status(200).json({
      message: "Savings goal deleted successfully."
    });

  } catch (error) {
    return handleError(res, error, "Failed to delete savings goal.");
  }
});

module.exports = router;
