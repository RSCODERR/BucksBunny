import mongoose, { Schema, Document } from 'mongoose';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  ExpenseCategory,
  PaymentMethod,
} from './Expense';

export const MAX_QUICK_ADD_ITEMS = 5;

export interface IQuickAddItem extends Document {
  userId: mongoose.Types.ObjectId;
  label: string;
  amountInPaise: number;
  category: ExpenseCategory;
  merchant: string;
  item: string;
  paymentMethod?: PaymentMethod | null;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const QuickAddItemSchema = new Schema<IQuickAddItem>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    label: {
      type: String,
      required: [true, 'Item label is required'],
      trim: true,
      minlength: [1, 'Label must be at least 1 character'],
      maxlength: [60, 'Label cannot exceed 60 characters'],
    },
    amountInPaise: {
      type: Number,
      required: [true, 'Amount in paise is required'],
      min: [1, 'Amount must be at least 1 paisa (₹0.01)'],
      validate: {
        validator: Number.isInteger,
        message: 'Amount in paise must be a whole integer',
      },
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: EXPENSE_CATEGORIES,
        message: 'Invalid expense category.',
      },
    },
    merchant: {
      type: String,
      required: [true, 'Merchant name is required'],
      trim: true,
      maxlength: [100, 'Merchant cannot exceed 100 characters'],
    },
    item: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
      maxlength: [100, 'Item cannot exceed 100 characters'],
    },
    paymentMethod: {
      type: String,
      enum: {
        values: PAYMENT_METHODS,
        message: 'Invalid payment method.',
      },
      default: 'UPI',
    },
    usageCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

export const QuickAddItem = mongoose.model<IQuickAddItem>('QuickAddItem', QuickAddItemSchema);
