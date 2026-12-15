import mongoose, { Schema, Document } from 'mongoose';
import { EXPENSE_CATEGORIES, ExpenseCategory } from './Expense';

export type AllocationSource = 'ai' | 'manual' | 'starter';
export type BudgetAllocationMode = 'ai' | 'manual' | 'starter' | 'hybrid';
export type BudgetAlertLevel = 'none' | 'warning' | 'exceeded';

export interface ICategoryAllocation {
  category: ExpenseCategory;
  allocatedInPaise: number;
  source: AllocationSource;
  rationale?: string | null;
}

export interface IFixedExpenseItem {
  id: string;
  label: string;
  amountInPaise: number;
  category: ExpenseCategory;
  isFromDetectedRecurring?: boolean;
}

export interface IBudgetGoal {
  type?: string | null;
  targetSavingsInPaise?: number | null;
  notes?: string | null;
}

export interface IBudgetAllocationMeta {
  mode: BudgetAllocationMode;
  isAiRecommended: boolean;
  hasManualEdits: boolean;
  summary?: string | null;
  adviceNotes?: string[];
  promptVersion?: string | null;
  generatedAt?: Date | null;
}

export interface IBudgetAlertState {
  overallLevel: BudgetAlertLevel;
  categoryLevels: Record<string, BudgetAlertLevel>;
}

export interface IBudget extends Document {
  userId: mongoose.Types.ObjectId;
  monthKey: string; // e.g. "2026-12" or legacy "default"
  month?: number | null; // 1..12
  year?: number | null; // e.g. 2026
  amountInPaise: number;
  category?: string | null; // null for overall monthly budget plan
  allocations: ICategoryAllocation[];
  fixedExpenses: IFixedExpenseItem[];
  goal?: IBudgetGoal | null;
  allocationMeta?: IBudgetAllocationMeta | null;
  alertState?: IBudgetAlertState | null;
  status: 'active' | 'archived';
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const CategoryAllocationSchema = new Schema<ICategoryAllocation>(
  {
    category: {
      type: String,
      required: true,
      enum: EXPENSE_CATEGORIES,
    },
    allocatedInPaise: {
      type: Number,
      required: true,
      min: [0, 'Category allocation cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Category allocation in paise must be an integer',
      },
    },
    source: {
      type: String,
      enum: ['ai', 'manual', 'starter'],
      default: 'manual',
    },
    rationale: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
  },
  { _id: false }
);

const FixedExpenseSchema = new Schema<IFixedExpenseItem>(
  {
    id: {
      type: String,
      required: true,
      trim: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    amountInPaise: {
      type: Number,
      required: true,
      min: [1, 'Fixed expense must be at least 1 paisa'],
      validate: {
        validator: Number.isInteger,
        message: 'Fixed expense amount in paise must be an integer',
      },
    },
    category: {
      type: String,
      required: true,
      enum: EXPENSE_CATEGORIES,
      default: 'Bills & Utilities',
    },
    isFromDetectedRecurring: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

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
    month: {
      type: Number,
      min: 1,
      max: 12,
      default: null,
    },
    year: {
      type: Number,
      min: 2000,
      max: 2100,
      default: null,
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
    allocations: {
      type: [CategoryAllocationSchema],
      default: [],
    },
    fixedExpenses: {
      type: [FixedExpenseSchema],
      default: [],
    },
    goal: {
      type: {
        type: String,
        trim: true,
        maxlength: 80,
        default: null,
      },
      targetSavingsInPaise: {
        type: Number,
        min: 0,
        default: null,
      },
      notes: {
        type: String,
        trim: true,
        maxlength: 400,
        default: null,
      },
    },
    allocationMeta: {
      type: {
        mode: {
          type: String,
          enum: ['ai', 'manual', 'starter', 'hybrid'],
          default: 'manual',
        },
        isAiRecommended: {
          type: Boolean,
          default: false,
        },
        hasManualEdits: {
          type: Boolean,
          default: false,
        },
        summary: {
          type: String,
          trim: true,
          maxlength: 600,
          default: null,
        },
        adviceNotes: {
          type: [String],
          default: [],
        },
        promptVersion: {
          type: String,
          default: null,
        },
        generatedAt: {
          type: Date,
          default: null,
        },
      },
      default: null,
    },
    alertState: {
      type: {
        overallLevel: {
          type: String,
          enum: ['none', 'warning', 'exceeded'],
          default: 'none',
        },
        categoryLevels: {
          type: Schema.Types.Mixed,
          default: {},
        },
      },
      default: () => ({ overallLevel: 'none', categoryLevels: {} }),
    },
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
  }
);

// Ensure a user can only have one budget per monthKey + category combination
BudgetSchema.index({ userId: 1, monthKey: 1, category: 1 }, { unique: true });

export const Budget = mongoose.model<IBudget>('Budget', BudgetSchema);
