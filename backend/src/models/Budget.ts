import mongoose, { Schema, Document } from 'mongoose';

export interface IBudget extends Document {
  userId: mongoose.Types.ObjectId;
  monthKey: string; // e.g. "2026-10" or "default" for persistent monthly target
  amountInPaise: number;
  category?: string | null; // null for overall monthly budget, or specific category
  createdAt: Date;
  updatedAt: Date;
}

const BudgetSchema = new Schema<IBudget>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    monthKey: {
      type: String,
      required: [true, 'Month key is required (e.g., YYYY-MM or default)'],
      trim: true,
      default: 'default',
    },
    amountInPaise: {
      type: Number,
      required: [true, 'Budget amount in paise is required'],
      min: [100, 'Budget must be at least ₹1.00 (100 paise)'],
      validate: {
        validator: Number.isInteger,
        message: 'Amount in paise must be a whole integer',
      },
    },
    category: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Ensure a user can only have one budget per monthKey + category combination
BudgetSchema.index({ userId: 1, monthKey: 1, category: 1 }, { unique: true });

export const Budget = mongoose.model<IBudget>('Budget', BudgetSchema);
