import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  name: string;
  username: string;
  email: string;
  password: string;
  agreedToTerms: boolean;
  agreedToTermsAt?: Date;
  isEmailVerified: boolean;
  emailVerificationCode?: string | null;
  emailVerificationExpires?: Date | null;
  emailVerificationAttempts?: number;
  resetPasswordCode?: string | null;
  resetPasswordAttempts?: number;
  resetPasswordExpires?: Date | null;
  /** New address waiting for its code. The current email stays in use until then. */
  pendingEmail?: string | null;
  emailChangeCode?: string | null;
  emailChangeAttempts?: number;
  emailChangeExpires?: Date | null;
  /** Raised to sign the user out everywhere. Tokens carry the value they were issued with. */
  sessionVersion?: number;
  /** Raised by every balance change, so two changes to one account cannot overlap. */
  ledgerRevision?: number;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
      default: function (this: any) {
        return this.username || '';
      },
    },
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [20, 'Username cannot exceed 20 characters'],
      match: [/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'],
      lowercase: true,
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
    },
    agreedToTerms: {
      type: Boolean,
      required: [true, 'Agreement to terms and conditions is mandatory'],
      default: false,
    },
    agreedToTermsAt: {
      type: Date,
      default: null,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationCode: {
      type: String,
      default: null,
    },
    emailVerificationExpires: {
      type: Date,
      default: null,
    },
    emailVerificationAttempts: {
      type: Number,
      default: 0,
    },
    resetPasswordAttempts: {
      type: Number,
      default: 0,
    },
    resetPasswordCode: {
      type: String,
      default: null,
    },
    resetPasswordExpires: {
      type: Date,
      default: null,
    },
    pendingEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    emailChangeCode: {
      type: String,
      default: null,
    },
    emailChangeAttempts: {
      type: Number,
      default: 0,
    },
    emailChangeExpires: {
      type: Date,
      default: null,
    },
    sessionVersion: {
      type: Number,
      default: 0,
    },
    ledgerRevision: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Automatically delete unverified accounts after their verification expires (20 minutes)
UserSchema.index(
  { emailVerificationExpires: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { isEmailVerified: false } }
);

export const User = mongoose.model<IUser>('User', UserSchema);
