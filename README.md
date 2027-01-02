# BucksBunny

A personal finance application foundation built with a decoupled architecture featuring **React 19**, **Vite**, **Tailwind CSS v4**, **Node.js with Express**, **TypeScript**, and **MongoDB with Mongoose**.

BucksBunny helps users understand their spending, track expenses, manage budgets and keep track of money they owe others or are owed.

---

## Architecture Overview

The project is structured into two completely independent, decoupled applications:
- **`backend/`**: A TypeScript Express REST API with strict configuration validation, centralized error handling, explicit CORS origin protection, native cryptographic authentication, and a Mongoose database connection that retries until it succeeds.
- **`frontend/`**: A React 19 single-page application built with Vite and Tailwind CSS v4, featuring a typed API client, accessible typography, approved brand assets, and dedicated Sign In, Sign Up, Privacy Policy, and Terms and Conditions screens.

```
BucksBunny/
├── .gitignore                      # Workspace-level gitignore (env, dependencies, builds, logs)
├── package.json                    # Root task runner scripts (optional convenience)
├── README.md                       # Complete documentation, setup guide and architectural breakdown
│
├── backend/                        # Express + TypeScript + Mongoose REST API
│   ├── .env.example                # Example backend environment variables template
│   ├── .gitignore                  # Backend-specific ignore rules
│   ├── package.json                # Backend scripts and dependencies
│   ├── tsconfig.json               # Backend TypeScript configuration
│   └── src/
│       ├── config/
│       │   ├── env.ts              # Strongly-typed environment validator (throws actionable errors)
│       │   └── database.ts         # Mongoose connection manager
│       ├── controllers/
│       │   ├── auth.controller.ts  # Handles signup, signin with token generation
│       │   ├── expense.controller.ts# Handles expense creation, validation and paise storage
│       │   └── health.controller.ts# GET /api/v1/health handler
│       ├── errors/
│       │   └── AppError.ts         # Custom operational error class
│       ├── middlewares/
│       │   ├── auth.middleware.ts  # Bearer token verification and req.user attachment
│       │   ├── cors.middleware.ts  # Origin-checked CORS policy middleware
│       │   ├── error.middleware.ts # Centralized JSON error-handling middleware
│       │   └── notFound.middleware.ts# Catch-all 404 middleware
│       ├── models/
│       │   ├── Debt.ts             # Debt schema for tracking receivables and payables from splits
│       │   ├── Expense.ts          # Expense schema with integer paise, categories and payment methods
│       │   └── User.ts             # User schema with mandatory agreedToTerms tracking
│       ├── routes/
│       │   ├── api/v1/
│       │   │   ├── auth.routes.ts  # Authentication routes (/signup, /signin, /verify-email, /resend-verification)
│       │   │   ├── expense.routes.ts# Protected expense creation route (/expenses)
│       │   │   ├── health.routes.ts# Health endpoint router
│       │   │   └── index.ts        # API v1 aggregator router
│       │   └── index.ts            # Top-level API router mounting /api/v1
│       ├── services/
│       │   └── email.service.ts    # Brevo transactional HTTPS email delivery service
│       ├── utils/
│       │   ├── auth.token.ts       # Cryptographic HMAC-SHA256 JWT generation and verification
│       │   └── password.ts         # Native cryptographic password hashing and verification
│       ├── app.ts                  # Express application setup and middleware pipeline
│       └── server.ts               # Server bootstrap, DB connection and graceful shutdown
│
└── frontend/                       # React 19 + TypeScript + Vite + Tailwind CSS v4
    ├── .env.example                # Example frontend environment variables template
    ├── .gitignore                  # Frontend-specific ignore rules
    ├── index.html                  # HTML entry point with approved favicon, fonts and metadata
    ├── package.json                # Frontend scripts and dependencies
    ├── public/
    │   ├── favicon.png             # Approved BucksBunny favicon
    │   ├── logo.png                # Approved BucksBunny logo (transparent)
    │   └── logo-dark.jpg           # Approved BucksBunny logo (dark background)
    ├── tsconfig.json               # Root TypeScript configuration
    ├── tsconfig.app.json           # Application TypeScript configuration
    ├── tsconfig.node.json          # Node/Vite build TypeScript configuration
    ├── vite.config.ts              # Vite configuration with React and Tailwind v4 plugins
    └── src/
        ├── config/
        │   └── env.ts              # Frontend environment config and validation (VITE_API_BASE_URL)
        ├── types/
        │   └── api.ts              # Strongly-typed API and Health response interfaces
        ├── services/
        │   ├── apiClient.ts        # Reusable typed fetch wrapper with timeouts and error handling
        │   ├── authService.ts      # Authentication service calling signup, signin and verification APIs
        │   ├── expenseService.ts   # Expense service for creating and validating expenses
        │   └── healthService.ts    # Service calling the backend health check API
        ├── pages/
        │   ├── AddExpense.tsx      # Add Expense form with amount in INR, categories, and inline validation
        │   ├── SignIn.tsx          # Sign In form with password toggle, validation and error handling
        │   ├── SignUp.tsx          # Sign Up form with mandatory terms checkbox and API integration
        │   ├── EmailVerification.tsx# 6-digit code verification form with resend timer
        │   ├── ForgotPassword.tsx  # Forgot password form requesting 6-digit reset code
        │   ├── ResetPassword.tsx   # Reset password form validating code and updating credentials
        │   ├── PrivacyPolicy.tsx   # Preserved Privacy Policy page
        │   └── TermsAndConditions.tsx # Preserved Terms and Conditions page
        ├── components/
        │   ├── common/
        │   │   ├── Badge.tsx       # Semantic status badge component (restrained border radius)
        │   │   └── StatusIndicator.tsx # Calm status indicator
        │   ├── expenses/
        │   │   └── AddNewExpenseModal.tsx# Add New Expense modal with split calculation and payer controls
        │   ├── layout/
        │   │   ├── Header.tsx      # Main application header with brand logo and page navigation
        │   │   └── Footer.tsx      # Application footer linking to Privacy Policy and Terms
        │   └── health/
        │       └── HealthStatusCard.tsx# Diagnostic health monitoring component
        ├── App.tsx                 # Application controller managing authentication and legal views
        ├── main.tsx                # React 19 DOM root mounting
        ├── vite-env.d.ts           # Vite client environment TypeScript definitions
        └── index.css               # Tailwind CSS v4 import, neutral surface tokens and typography
```

---

## Environment Variables

### Backend Configuration (`backend/.env`)

| Variable | Type | Required | Default | Description |
|---|---|---|---|---|
| `PORT` | Number | No | `5000` | Port for the Express server to listen on. |
| `NODE_ENV` | String | No | `development` | Environment mode (development, production, test). |
| `MONGODB_URI` | String | **Yes** | None | MongoDB connection string (e.g., `mongodb://localhost:27017/bucksbunny`). |
| `CORS_ORIGIN` | String | **Yes** | None | Exact authorized frontend origin (e.g., `http://localhost:5173`). Wildcard `*` is denied. |
| `BREVO_API_KEY` | String | In production | None | Brevo (Sendinblue) API key for verification and password reset emails. In development, codes are printed in the server log when it is empty. |
| `BREVO_SENDER_EMAIL` | String | No | `bucksbunnyft@gmail.com` | Verified transactional email sender address registered with Brevo. |
| `BREVO_SENDER_NAME` | String | No | `BucksBunny` | Display name attached to outgoing transactional emails. |

> **Missing Configuration**: If `MONGODB_URI` or `CORS_ORIGIN` is omitted, the backend refuses to start and logs a clear, human-readable error with resolution instructions.

### Frontend Configuration (`frontend/.env`)

| Variable | Type | Required | Default | Description |
|---|---|---|---|---|
| `VITE_API_BASE_URL` | String | **Yes** | `http://localhost:5000/api/v1` | Base URL of the backend API, including protocol, host, port, and version prefix. |

---

## Getting Started

### Prerequisites

- **Node.js**: v20.19.0 or later (Tested with Node v24)
- **npm**: v9.0.0 or later
- **MongoDB**: MongoDB Atlas connection string, or a local instance. Balance changes use transactions, which need Atlas or a local replica set. A plain local instance works for development only.

### 1. Installation

Install dependencies for both applications from the root or inside each directory:

```bash
# Option A: From root directory
npm run install:all

# Option B: Individually
cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure Environment Files

Create your local `.env` files from their respective `.env.example` templates:

```bash
# In backend/
cp .env.example .env

# In frontend/
cp .env.example .env
```

### 3. Running in Development Mode

Run the backend and frontend concurrently in two terminal tabs:

**Terminal 1 (Backend API):**
```bash
cd backend
npm run dev
# Starts with tsx watch on http://localhost:5000
```

**Terminal 2 (Frontend Client):**
```bash
cd frontend
npm run dev
# Starts with Vite on http://localhost:5173
```

Now open [http://localhost:5173](http://localhost:5173) in your browser. It opens on the landing page, or on the Dashboard if you are already signed in.

---

## Automated Tests

Run these from the root directory before pushing a change that touches balances or splitting:

```bash
npm test
```

- **Backend** (`cd backend && npm test`): Type-checks, then tests the balance rules through the real API: splits, edits, deletions, repayments, offsets, access by other users, failed saves and changes made at the same time. Also tests changing the password.
- **Frontend** (`cd frontend && npm test`): Tests that equal and percentage splits always add up to the bill, and that every address opens the right page.

The backend tests need MongoDB Community Server installed. They start their own empty database in a temporary folder and delete it afterwards, so they never use the database in `backend/.env`. If MongoDB is installed somewhere unusual, set `MONGOD_PATH` to the `mongod` program.

A test marked `todo` describes a known bug. It is reported, but does not fail the run. Remove the mark when the bug is fixed.

---

## Production Builds

Both frontend and backend are configured with standalone production build commands:

### Backend Production Build

```bash
cd backend
npm run build
npm run start
```
- `npm run build`: Cleans `dist/` with `rimraf` and compiles TypeScript to JavaScript via `tsc`.
- `npm run start`: Runs `node dist/server.js`.

### Frontend Production Build

```bash
cd frontend
npm run build
npm run preview
```
- `npm run build`: Type-checks via `tsc -b` and compiles an optimized production bundle using Vite.
- `npm run preview`: Locally previews the production build on a local server.

Every page has its own address, such as `/budgets`, but there is only one HTML file. The host must send `index.html` for any address that is not a file. Cloudflare Pages does this by itself as long as the build has no `404.html`.

---

## API Endpoints

### 1. `GET /api/v1/health`

Returns operational health diagnostics of the API and its database connection.

**Request:**
```http
GET /api/v1/health HTTP/1.1
Host: localhost:5000
```

**Success Response (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "name": "BucksBunny API",
    "status": "ok",
    "timestamp": "2026-10-16T22:28:34.615Z",
    "uptimeSeconds": 11,
    "environment": "development",
    "database": {
      "status": "connected",
      "isConnected": true
    }
  }
}
```

### 2. `POST /api/v1/auth/signup`

Creates a new user account. Requires mandatory agreement to Terms and Conditions and Privacy Policy.

**Request:**
```http
POST /api/v1/auth/signup HTTP/1.1
Host: localhost:5000
Content-Type: application/json

{
  "username": "rahul_sharma",
  "email": "rahul@example.com",
  "password": "Password123!",
  "agreedToTerms": true
}
```

**Success Response (HTTP 201 Created):**
```json
{
  "success": true,
  "data": {
    "message": "Account created successfully.",
    "user": {
      "id": "6ad2a51cce782cca405bd98c",
      "username": "rahul_sharma",
      "email": "rahul@example.com",
      "agreedToTerms": true,
      "agreedToTermsAt": "2026-10-16T22:28:44.167Z",
      "createdAt": "2026-10-16T22:28:44.174Z"
    }
  }
}
```

**Validation Error Response (HTTP 400 Bad Request if agreedToTerms is false):**
```json
{
  "success": false,
  "error": {
    "message": "You must agree to the Terms and Conditions and Privacy Policy to proceed.",
    "statusCode": 400
  }
}
```

### 3. `POST /api/v1/auth/signin`

Authenticates an existing user via username or email and password.

**Request:**
```http
POST /api/v1/auth/signin HTTP/1.1
Host: localhost:5000
Content-Type: application/json

{
  "identifier": "rahul_sharma",
  "password": "Password123!"
}
```

**Success Response (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "message": "Signed in successfully.",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "6ad2a51cce782cca405bd98c",
      "username": "rahul_sharma",
      "email": "rahul@example.com",
      "agreedToTerms": true,
      "createdAt": "2026-10-16T22:28:44.174Z"
    }
  }
}
```

### 4. `POST /api/v1/auth/verify-email`

Verifies a user account using the 6-digit code sent via Brevo transactional email.

**Request:**
```http
POST /api/v1/auth/verify-email HTTP/1.1
Host: localhost:5000
Content-Type: application/json

{
  "email": "rahul@example.com",
  "code": "839214"
}
```

**Success Response (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "message": "Email address verified successfully. You can now sign in.",
    "isEmailVerified": true,
    "user": {
      "id": "6ad2a51cce782cca405bd98c",
      "username": "rahul_sharma",
      "email": "rahul@example.com",
      "isEmailVerified": true
    }
  }
}
```

### 5. `POST /api/v1/auth/resend-verification`

Generates and delivers a fresh 6-digit verification code to the registered email address.

**Request:**
```http
POST /api/v1/auth/resend-verification HTTP/1.1
Host: localhost:5000
Content-Type: application/json

{
  "email": "rahul@example.com"
}
```

**Success Response (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "message": "A fresh verification code has been sent to your email address.",
    "email": "rahul@example.com"
  }
}
```

### 6. `POST /api/v1/auth/forgot-password`

Initiates a password reset request and dispatches a 6-digit code via Brevo transactional email.

**Request:**
```http
POST /api/v1/auth/forgot-password HTTP/1.1
Host: localhost:5000
Content-Type: application/json

{
  "email": "rahul@example.com"
}
```

**Success Response (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "message": "If an account exists with this email address, a 6-digit password reset code has been sent.",
    "email": "rahul@example.com"
  }
}
```

### 7. `POST /api/v1/auth/reset-password`

Validates the 6-digit reset code and sets a new password.

**Request:**
```http
POST /api/v1/auth/reset-password HTTP/1.1
Host: localhost:5000
Content-Type: application/json

{
  "email": "rahul@example.com",
  "code": "837963",
  "newPassword": "NewStrongPassword123!"
}
```

**Success Response (HTTP 200 OK):**
```json
{
  "success": true,
  "data": {
    "message": "Password has been reset successfully. You can now sign in with your new password."
  }
}
```

### 8. `POST /api/v1/expenses`

Records a manual expense for the authenticated user. User identity is derived exclusively from the verified Bearer token. Monetary amounts are validated on the server and persisted as integer paise to prevent precision loss.

**Headers:**
- `Authorization: Bearer <auth_token>`
- `Content-Type: application/json`

**Supported Categories:**
- Food & Dining
- Transport
- Shopping
- Bills & Utilities
- Entertainment
- Health
- Education
- Other

**Supported Payment Methods:**
- UPI
- Cash
- Card
- Other

**Request:**
```http
POST /api/v1/expenses HTTP/1.1
Host: localhost:5000
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "amount": 249.50,
  "title": "Grocery run",
  "item": "Groceries",
  "category": "Food & Dining",
  "date": "2026-10-17",
  "paymentMethod": "UPI",
  "notes": "Weekly fruits and vegetables"
}
```

**Success Response (HTTP 201 Created):**
```json
{
  "success": true,
  "data": {
    "message": "Expense saved successfully.",
    "expense": {
      "id": "6ad3f821b023910c2847a12b",
      "userId": "6ad2a51cce782cca405bd98c",
      "amountInPaise": 24950,
      "amountInRupees": 249.5,
      "title": "Grocery run",
      "item": "Groceries",
      "category": "Food & Dining",
      "date": "2026-10-17T00:00:00.000Z",
      "paymentMethod": "UPI",
      "notes": "Weekly fruits and vegetables",
      "createdAt": "2026-10-17T16:45:10.892Z"
    }
  }
}
```

**Error Responses:**
- `HTTP 401 Unauthorized`: Missing, invalid, or expired Bearer token.
- `HTTP 400 Bad Request`: Missing title, non-positive or invalid amount, unsupported category, malformed date, or notes exceeding 500 characters.

### Centralized Error Handling

All unhandled exceptions, operational errors, and 404s return a structured JSON response:

```json
{
  "success": false,
  "error": {
    "message": "Endpoint not found: [GET] /api/v1/unknown",
    "statusCode": 404
  }
}
```

### CORS Enforcement

Requests from origins not matching `CORS_ORIGIN` are rejected with `HTTP 403 Forbidden`:
```json
{
  "success": false,
  "error": {
    "message": "Access denied by CORS policy. Origin \"http://malicious-site.com\" is not authorized.",
    "statusCode": 403
  }
}
```

---

## File Inventory and Explanation

Here is an explanation of every file in the BucksBunny project and why it exists:

### Root Directory
- **`.gitignore`**: Excludes dependencies (`node_modules`), build artifacts (`dist`, `build`), environment secret files (`.env`, `.env.*.local`), and local system logs from git commits.
- **`package.json`**: Provides convenient root-level scripts (`dev:backend`, `dev:frontend`, `build`, `install:all`) to manage both workspaces from one place.
- **`README.md`**: Complete architectural documentation, environment variables guide, execution instructions, API contracts, and file explanations.

### Backend (`backend/`)
- **`package.json`**: Defines backend dependencies (`express`, `mongoose`, `cors`, `dotenv`) and dev tools (`typescript`, `tsx`, `rimraf`).
- **`tsconfig.json`**: Configures TypeScript compiler settings (`ES2022`, `CommonJS`, strict mode, output to `dist/`).
- **`.env.example`**: Documents required backend environment variables (`PORT`, `NODE_ENV`, `MONGODB_URI`, `CORS_ORIGIN`) without containing secrets.
- **`.gitignore`**: Backend-specific ignore rules for local builds and env files.
- **`src/config/env.ts`**: Centralized environment loader that validates required variables at startup and throws descriptive, actionable errors if configuration is missing.
- **`src/config/database.ts`**: Encapsulates the Mongoose connection lifecycle, handles connection event listeners (`connected`, `error`, `disconnected`), and provides readyState status. It only ever uses `MONGODB_URI`. If that is unreachable, the API answers 503 and the server keeps retrying.
- **`src/errors/AppError.ts`**: Operational error class attaching HTTP status codes and metadata to differentiate client errors from internal bugs.
- **`src/middlewares/cors.middleware.ts`**: Strict CORS configuration that verifies incoming origins against the `CORS_ORIGIN` variable.
- **`src/middlewares/notFound.middleware.ts`**: Middleware that catches any unmapped HTTP route and passes a 404 `AppError` to the error handler.
- **`src/middlewares/error.middleware.ts`**: Centralized error-handling middleware that catches all errors and formats them into a clean, uniform JSON response.
- **`src/models/User.ts`**: Mongoose model representing user accounts, storing hashed passwords, unique usernames/emails, and mandatory `agreedToTerms` consent tracking.
- **`src/controllers/auth.controller.ts`**: Handles account registration (`signUp`) with mandatory consent enforcement and password authentication (`signIn`).
- **`src/controllers/health.controller.ts`**: Handles the health check request, querying database ready state, server uptime, and environment.
- **`src/routes/api/v1/auth.routes.ts`**: Declares routes for authentication (/signup, /signin, /verify-email, /resend-verification).
- **`src/routes/api/v1/health.routes.ts`**: Declares routes for the health subsystem (GET /).
- **`src/routes/api/v1/index.ts`**: Aggregator for all API version 1 sub-routes.
- **`src/routes/index.ts`**: Primary router mounting the /api/v1 namespace.
- **`src/services/email.service.ts`**: Brevo (Sendinblue) transactional email delivery service using native HTTPS requests.
- **`src/utils/password.ts`**: Native cryptographic password hashing and verification using crypto.scryptSync.
- **`src/app.ts`**: Initializes Express, configures security headers/CORS, attaches JSON and URL-encoded body parsers, and mounts routes and error middlewares.
- **`tests/splitting.test.ts`**: Tests rupee to paise conversion, who owes whom after a split, and name matching.
- **`tests/balances.test.ts`**: Tests balances through the real API, including random sequences of splits, edits and deletions.
- **`tests/password.test.ts`**: Tests changing the password: refusals, signing out other devices, and the limit on attempts.
- **`tests/support/`**: Starts the private test database and the API for the tests.
- **`src/server.ts`**: Application entry point that loads config, connects to MongoDB, starts the HTTP server, and handles OS termination signals (SIGINT, SIGTERM) for graceful shutdown.

### Frontend (`frontend/`)
- **`package.json`**: Defines frontend dependencies (react 19, react-dom 19, lucide-react) and dev tools (vite, @tailwindcss/vite, tailwindcss v4, typescript).
- **`src/utils/routes.ts`**: The address of each page, and which page to show for an address.
- **`tests/routes.test.mjs`**: Tests the page addresses, including that signed-out visitors never reach a dashboard page.
- **`src/utils/csv.ts`**: Quoting, formula protection and download for CSV exports.
- **`src/utils/expenseCsv.ts`**: Turns the expenses shown on the Transactions page into a CSV file.
- **`tests/expenseCsv.test.mjs`**: Tests the exported file: amounts, splits, quoting and text that looks like a formula.
- **`tests/splitting.test.mjs`**: Tests the equal and percentage split calculations used by the expense form.
- **`vite.config.ts`**: Vite configuration enabling React 19 fast refresh and the official @tailwindcss/vite plugin.
- **`tsconfig.json`**, **`tsconfig.app.json`**, **`tsconfig.node.json`**: Modular TypeScript project references config separating application source code from build configuration.
- **`index.html`**: Root HTML5 document with approved favicon (/favicon.png), Google Fonts (Plus Jakarta Sans, JetBrains Mono), and title.
- **`public/`**: Stores approved brand assets (logo.png, logo-dark.jpg, favicon.png).
- **`.env.example`**: Documents frontend environment variables (VITE_API_BASE_URL).
- **`.gitignore`**: Frontend-specific ignore rules.
- **`src/index.css`**: Tailwind CSS v4 entry point with @import "tailwindcss";, dark neutral surfaces, warm off-white canvas styling, accessible typography, and zero glassmorphism.
- **`src/config/env.ts`**: Loads and validates VITE_API_BASE_URL with helpful console warnings if missing.
- **`src/types/api.ts`**: TypeScript definitions for API responses and the health check data model.
- **`src/services/apiClient.ts`**: Reusable HTTP client wrapper around the browser fetch API supporting configurable base URLs, timeouts, JSON headers, and typed responses.
- **`src/services/authService.ts`**: Authentication service calling the backend /signup, /signin, /verify-email, /resend-verification, /forgot-password, and /reset-password endpoints.
- **`src/services/healthService.ts`**: API service exposing the checkHealth() function.
- **`src/pages/SignIn.tsx`**: Sign In page with visible labels, password visibility control, forgot password action, and backend signin integration.
- **`src/pages/SignUp.tsx`**: Sign Up page with username, email, password, and the mandatory terms agreement checkbox with backend persistence.
- **`src/pages/EmailVerification.tsx`**: Email Verification page with 6-digit OTP code entry, auto-focus digit jumping, paste support, and a 60-second resend cooldown timer.
- **`src/pages/ForgotPassword.tsx`**: Forgot Password page allowing users to request a 6-digit password reset code delivered to their email.
- **`src/pages/ResetPassword.tsx`**: Reset Password page that validates the 6-digit code, ensures password strength, and updates user credentials.
- **`src/pages/PrivacyPolicy.tsx`**: Preserved Privacy Policy page with clear information regarding data collection, storage, and user isolation.
- **`src/pages/TermsAndConditions.tsx`**: Preserved Terms and Conditions page with financial disclaimers and permitted use policies.
- **`src/components/common/Badge.tsx`**: Reusable status and category badge component with restrained border radii.
- **`src/components/common/StatusIndicator.tsx`**: Calm indicator for service status.
- **`src/components/layout/Header.tsx`**: Header with approved brand logo, application title, and navigation for Sign In and Sign Up.
- **`src/components/layout/CrashScreen.tsx`**: Shows a message with a reload button when a page crashes, instead of a blank screen.
- **`src/components/layout/Footer.tsx`**: Footer with brand identity and links to Privacy Policy and Terms and Conditions.
- **`src/components/health/HealthStatusCard.tsx`**: Diagnostic component displaying API connection status, MongoDB connection state, uptime, and collapsible connection details.
- **`src/App.tsx`**: Main application component managing active views (Sign In, Sign Up, Email Verification, Forgot Password, Reset Password, Privacy Policy, Terms and Conditions).
- **`src/main.tsx`**: React 19 entry point mounting the root application into the DOM.
- **`src/vite-env.d.ts`**: Vite client environment type declarations.
