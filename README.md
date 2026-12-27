# LexPay

Payment and invoice management application built using Next.js, TypeScript, Neon PostgreSQL, and Razorpay test-mode integration.

## Technology Stack
- Next.js 16 and React 19
- TypeScript
- Neon PostgreSQL
- Razorpay
- JWT authentication
- bcryptjs
- Zod
- Playwright
- ESLint

## Implemented Features

### Authentication
- Customer login
- Email validation and normalization
- bcrypt password verification
- JWT-based sessions
- HTTP-only session cookie
- Logout
- Login rate limiting: 5 failed attempts trigger a 15-minute email-based block

### Payments
- Payment order API
- Payment verification API
- Webhook signature verification
- Duplicate webhook protection
- Payment history API
- Refund API and refund history

### Invoices
- Invoice API
- PostgreSQL invoice records
- Invoice frontend integration and secure document download remain pending.

## Database Migrations
1. database/001_initial_schema.sql
2. database/002_login_rate_limits.sql

Apply migrations in order using the Neon SQL console.

## Environment Variables

Configure these in `.env.local`:

- DATABASE_URL
- SESSION_SECRET
- PAYMENT_PROVIDER
- MOCK_PAYMENT_SECRET
- RAZORPAY_KEY_ID
- RAZORPAY_KEY_SECRET
- RAZORPAY_WEBHOOK_SECRET

Never commit credentials or `.env.local`.

## Run Locally

Install dependencies:

    npm install

Start development server:

    npm run dev

Open http://localhost:3000

## Available Commands

    npm run dev
    npm run lint
    npx tsc --noEmit
    npm test
    npm run build
    npm run start

## API Routes

Authentication:
- POST /api/auth/login
- POST /api/auth/logout
- GET /api/auth/me

Payments:
- POST /api/payments/orders
- POST /api/payments/verify
- POST /api/payments/webhook
- GET /api/payments/history
- POST /api/payments/refunds

Invoices:
- GET /api/invoices

Health:
- GET /api/health/db

## Testing

Run end-to-end tests:

    npm test

Run TypeScript, lint, and production build checks:

    npx tsc --noEmit
    npm run lint
    npm run build

## Payment Status

Razorpay backend integration is present. Complete checkout and end-to-end payment verification still require testing with Razorpay test credentials.

Do not consider this production-ready until payment and refund workflows are fully verified.

## Deployment

Deploy on a Next.js-compatible hosting platform after configuring environment variables and applying database migrations.

## Project Status

LexPay is under development. Some frontend integrations and complete payment workflows remain pending final verification.
