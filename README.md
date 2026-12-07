# WasteWise â€” AI-Powered Waste Segregation & Rewards Platform

WasteWise is a full-stack smart waste segregation platform that incentivizes citizens to correctly sort household waste into categories (wet, dry, recyclable, e-waste, hazardous) using computer vision AI. Verified contributions reward citizens with **Green Coins**, an immutable ledger-backed digital currency redeemable for discounts at approved local merchant partners.

---

## Table of Contents
1. [Key Features](#key-features)
2. [Architecture Overview](#architecture-overview)
3. [Technology Stack](#technology-stack)
4. [Prerequisites](#prerequisites)
5. [Quick Start (Single Command)](#quick-start-single-command)
6. [Environment Variables](#environment-variables)
7. [API Endpoints Reference](#api-endpoints-reference)
8. [User Roles & Workflows](#user-roles--workflows)
9. [Automated Verification & E2E Testing](#automated-verification--e2e-testing)
10. [Deployment & Production Hosting](#deployment--production-hosting)

---

## Key Features

- **AI Waste Verification**: Real-time image classification using Google Gemini 2.5 Flash Vision. Verifies waste category and confidence score against municipal guidelines.
- **Fraud Prevention**: Client & server-side SHA-256 duplicate image hash detection prevents duplicate photo submissions. Enforces daily contribution quotas.
- **Append-Only Coin Ledger**: Financial-grade immutable transaction log (`earn`, `redeem`, `refund`) for Green Coins, ensuring zero currency manipulation.
- **Merchant Partner Economy**: Citizens exchange Green Coins for 24-hour merchant discount vouchers (WW-XXXXXX). Merchants scan or enter codes at checkout to apply discounts.
- **Automated Voucher Refunding**: Expired or citizen-cancelled vouchers automatically credit coins back to the user's wallet.
- **Comprehensive Admin Portal**:
  - Live analytics (users, submissions, circulating coins, partner stores).
  - Manual review pipeline for borderline AI classifications.
  - Merchant partner approval and status management.
  - Dynamic program rules editor (coin rewards, confidence thresholds, daily limits).
- **Hardened Security**:
  - In-memory sliding-window rate limiting on auth and upload routes.
  - Strict input validation on all endpoints (email syntax, password complexity, ObjectId sanitization).
  - Role-based access control (RBAC) with JWT authentication.

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph Client["Next.js Frontend (Port 3000)"]
        UI["Tailwind UI & Pages"]
        AuthContext["AuthContext (JWT in localStorage)"]
        APIClient["Axios Client (lib/api.js)"]
    end

    subgraph Server["Express Backend (Port 5000)"]
        Router["Express Router & Rate Limiters"]
        AuthMW["JWT Auth & RBAC Middleware"]
        Controllers["Controllers (Auth, Contribution, Wallet, Admin, etc.)"]
        CoinLedger["Coin Ledger Service (Append-Only)"]
    end

    subgraph Storage["Databases & Cloud Services"]
        MongoDB[("MongoDB Database")]
        Cloudinary["Cloudinary (Image Storage)"]
        Gemini["Google Gemini 2.5 Flash (Vision AI)"]
    end

    UI --> AuthContext
    AuthContext --> APIClient
    APIClient -->|HTTP / JSON + Bearer Token| Router
    Router --> AuthMW
    AuthMW --> Controllers
    Controllers --> CoinLedger
    CoinLedger --> MongoDB
    Controllers --> MongoDB
    Controllers -->|Upload Image| Cloudinary
    Controllers -->|Classify Waste| Gemini
```

---

## Technology Stack

- **Frontend**: Next.js 16 (App Router), React 19, Tailwind CSS v4, Axios, Lucide Icons.
- **Backend**: Node.js, Express 5, Mongoose 9.
- **Database**: MongoDB (with indexed append-only ledger collection).
- **AI / Cloud Services**:
  - Google Gemini 2.5 Flash (`@google/genai`) for multi-modal waste image classification.
  - Cloudinary for scalable image hosting (with base64 data-URL offline fallbacks).
- **Security & Utilities**:
  - `bcryptjs` for salted password hashing.
  - `jsonwebtoken` (JWT) for stateless session management.
  - In-memory sliding-window rate limiting.
  - `multer` for 5 MB memory-buffered multipart uploads.

---

## Prerequisites

- [Node.js](https://nodejs.org/) (version 18.x or higher)
- [MongoDB](https://www.mongodb.com/) (local instance running on `localhost:27017` or MongoDB Atlas URI)
- (Optional) [Google Gemini API Key](https://aistudio.google.com/) for live AI classification
- (Optional) [Cloudinary Account](https://cloudinary.com/) for cloud image storage

---

## Quick Start (Single Command)

### 1. Clone the repository
```bash
git clone https://github.com/your-username/WasteWise.git
cd WasteWise
```

### 2. Configure Environment Variables
Copy the example environment files for both server and client:
```bash
# Server environment
cp server/.env.example server/.env

# Client environment
cp client/.env.example client/.env.local
```
*(Adjust keys in `server/.env` as needed. The platform includes full offline fallbacks if Gemini or Cloudinary keys are omitted!)*

### 3. Install All Dependencies
```bash
npm run install:all
```

### 4. Seed Default Administrator Account
```bash
npm run seed:admin
```
*Creates initial administrator (`admin@wastewise.com` / `Admin@123456`).*

### 5. Start the Entire Platform with a Single Command
```bash
# For development (with live reload & nodemon):
npm run dev

# OR for production:
npm start
```

Both services will boot up concurrently:
- **Frontend Application**: [http://localhost:3000](http://localhost:3000)
- **Backend API Server**: [http://localhost:5000](http://localhost:5000)

---

## Environment Variables

### Backend (`server/.env`)
| Variable | Description | Default |
|---|---|---|
| `PORT` | Express HTTP server port | `5000` |
| `NODE_ENV` | Application environment (`development` / `production`) | `development` |
| `MONGODB_URI` | MongoDB connection connection string | `mongodb://127.0.0.1:27017/wastewise` |
| `JWT_SECRET` | Secret key used to sign and verify JWT tokens | `wastewise_super_secret_jwt_key_2026` |
| `JWT_EXPIRES_IN` | Token expiration period | `7d` |
| `CLIENT_URL` | Allowed client origin for CORS | `http://localhost:3000` |
| `ADMIN_EMAIL` | Default admin email for seed script | `admin@wastewise.com` |
| `ADMIN_PASSWORD` | Default admin password for seed script | `Admin@123456` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name | *(Optional, fallback used if blank)* |
| `CLOUDINARY_API_KEY` | Cloudinary API Key | *(Optional, fallback used if blank)* |
| `CLOUDINARY_API_SECRET` | Cloudinary API Secret | *(Optional, fallback used if blank)* |
| `GEMINI_API_KEY` | Google Gemini API Key | *(Optional, fallback classifier used if blank)* |
| `GEMINI_MODEL` | Gemini vision model identifier | `gemini-2.5-flash` |

### Frontend (`client/.env.local`)
| Variable | Description | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Base URL for backend API requests | `http://localhost:5000/api` |

---

## API Endpoints Reference

### Health & Auth (`/api/auth`)
- `GET  /api/health` â€” Server operational health check
- `POST /api/auth/register` â€” Register Citizen or Business account (rate-limited)
- `POST /api/auth/login` â€” Authenticate user and receive JWT (rate-limited)
- `GET  /api/auth/me` â€” Retrieve authenticated user profile (protected)

### Waste Contributions (`/api/contributions`)
- `POST /api/contributions` â€” Upload waste photo for AI classification (rate-limited, citizen only)
- `GET  /api/contributions/my` â€” Get all submissions for logged-in citizen
- `GET  /api/contributions/:id` â€” Retrieve detailed contribution verdict

### Wallet & Ledger (`/api/wallet`)
- `GET  /api/wallet` â€” Retrieve current coin balance and ledger transaction history

### Business Partners (`/api/business`)
- `GET  /api/business/partners` â€” Public directory of approved local partner merchants
- `POST /api/business/register` â€” Create or update merchant profile (business only)
- `GET  /api/business/profile` â€” View logged-in merchant profile

### Redemptions & Vouchers (`/api/redemptions`)
- `POST /api/redemptions` â€” Generate discount voucher using Green Coins (citizen only)
- `POST /api/redemptions/confirm` â€” Confirm and fulfill voucher at checkout (merchant only)
- `POST /api/redemptions/:id/cancel` â€” Cancel pending voucher and receive coin refund
- `GET  /api/redemptions/my` â€” Citizen active vouchers and redemption history
- `GET  /api/redemptions/business` â€” Merchant incoming customer redemptions log

### Administrator Management (`/api/admin`)
- `GET  /api/admin/stats` â€” Platform aggregate metrics & economic statistics
- `GET  /api/admin/contributions` â€” List submissions with status filter & pagination
- `PUT  /api/admin/contributions/:id/review` â€” Manual approve/reject with auto coin credit
- `GET  /api/admin/businesses` â€” List merchant partner applications
- `PUT  /api/admin/businesses/:id/status` â€” Approve or suspend partner merchants
- `GET  /api/admin/rules` â€” Get singleton program rules
- `PUT  /api/admin/rules` â€” Update coin rewards, AI confidence threshold, and limits

---

## User Roles & Workflows

### 1. Citizen
1. Register account with **Citizen** role.
2. Navigate to **Upload** and submit a photo of segregated waste (wet, dry, recyclable, e-waste, hazardous).
3. Gemini AI classifies photo in real-time. If confidence â‰¥ 75%, Green Coins are instantly awarded to your wallet.
4. Navigate to **Partners** to browse local stores and redeem coins for discount vouchers (`WW-XXXXXX`).
5. Present voucher code at store checkout.

### 2. Business Partner
1. Register account with **Business Partner** role.
2. Complete business store profile on the Dashboard.
3. Once approved by an Admin, your store appears in the public Partners directory.
4. When citizens present voucher codes, enter the code in your Dashboard to verify and apply checkout discounts.

### 3. Administrator
1. Sign in using seed credentials (`admin@wastewise.com` / `Admin@123456`).
2. Access the **Admin Portal** from navigation.
3. Review borderline submissions that require human verification. Approving automatically awards coins.
4. Approve new merchant partner registrations.
5. Customize system-wide program rules (rewards per category, confidence cutoff, daily limits).

---

## Automated Verification & E2E Testing

Run the automated end-to-end integration test:
```bash
npm run test:e2e
```
This runs a 12-step automated verification suite:
- MongoDB connection & program rules validation
- User registration, password hashing & JWT authentication
- Initial wallet balance verification
- Waste contribution creation with SHA-256 deduplication
- Green Coin append-only ledger transaction audit
- Business partner registration & directory check
- Discount voucher generation, ledger debit, cancellation & auto-refund
- Post-execution test data cleanup

---

## Deployment & Production Hosting

### Option A: Monorepo Deployment (Render / Railway / VPS)
WasteWise includes a root launcher (`run.js`) for single-command production hosting:
1. Set environment variables on your hosting provider matching `server/.env.example` and `client/.env.example`.
2. Build command:
   ```bash
   npm run build
   ```
3. Start command:
   ```bash
   npm start
   ```

### Option B: Separate Frontend & Backend Deployment
- **Frontend (Vercel)**:
  - Set root directory to `client`.
  - Set `NEXT_PUBLIC_API_URL` to your production backend URL (e.g. `https://api.yourdomain.com/api`).
- **Backend (Render / Railway / Heroku)**:
  - Set root directory to `server`.
  - Set `CLIENT_URL` to your frontend production domain (for CORS).
  - Configure `MONGODB_URI`, `JWT_SECRET`, and API keys.

---

## License

This project is licensed under the ISC License.
