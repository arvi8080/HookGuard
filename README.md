# HookGuard — Webhook Management & Monitoring Platform

HookGuard is a full-stack MERN application for registering webhook endpoints, creating application events, delivering JSON payloads over HTTP, and monitoring delivery attempts and retries.

The repository includes a React/Vite frontend and an Express/MongoDB backend. The backend sends real HTTP requests, applies SSRF protections before delivery, records delivery outcomes, and processes retryable failures through a MongoDB-backed worker.

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Folder Structure](#project-folder-structure)
- [Installation and Setup](#installation-and-setup)
- [Environment Variables](#environment-variables)
- [API Documentation](#api-documentation)
- [Webhook Delivery and Retry Workflow](#webhook-delivery-and-retry-workflow)
- [Security](#security)
- [Testing](#testing)
- [AI-Assisted Development — Frigga CodeZero](#ai-assisted-development--frigga-codezero)
- [Limitations and Future Improvements](#limitations-and-future-improvements)
- [Application Screenshots](#application-screenshots)
- [Author](#author)

---

## Overview

A webhook is an HTTP callback used by an application to notify another system when an event occurs. Instead of requiring the receiving system to repeatedly poll for changes, the sender POSTs event data to a registered endpoint.

HookGuard provides a management and monitoring interface for that workflow:

1. A user registers an enabled HTTP or HTTPS endpoint.
2. The user creates an event associated with that endpoint.
3. The event is delivered as a JSON POST request with a unique delivery identifier.
4. The backend records the HTTP status, timing, attempt number, errors, and next retry time.
5. Temporary failures can be retried automatically by a MongoDB-backed worker.

HookGuard is designed to help users observe delivery outcomes, investigate attempt history, and isolate webhook configuration by authenticated user.

---

## Key Features

### Authentication and Authorization

- User registration and login.
- Password hashing with bcrypt.
- JWT login tokens signed with HS256.
- Protected endpoint, event, and delivery routes.
- Ownership checks on all user-owned resources.
- Frontend protected routes and authenticated 401 handling.

### Endpoint Management

- Create, list, view, edit, enable/disable, and delete endpoints.
- Paginated endpoint listing.
- Endpoint URL and name validation.
- HTTP/HTTPS-only destination URLs without embedded credentials.
- Endpoint enable/disable control.

### Event Management

- Create events for enabled endpoints owned by the authenticated user.
- Supported event types:
  - `order.created`
  - `order.updated`
  - `payment.completed`
  - `user.registered`
- JSON-object payload validation.
- Paginated event listing and event detail lookup.

### Webhook Delivery

- Manual delivery triggering through an authenticated API.
- Real HTTP POST delivery using Node.js HTTP/HTTPS modules.
- JSON payload body.
- `Content-Type: application/json`, `Accept: application/json`, and `X-HookGuard-Delivery-Id` headers.
- Configurable connection and response timeout handling.
- 2xx responses are recorded as successful; non-2xx responses are recorded as failures or retryable failures.
- Redirect responses are not followed.

### Delivery Monitoring and Retries

- Delivery statuses:
  - `pending`
  - `processing`
  - `succeeded`
  - `failed`
  - `retry_scheduled`
- Attempt history with attempt number, status, HTTP status, timing, timestamp, and sanitized error.
- Exponential backoff with jitter.
- Configurable maximum attempts and retry timing.
- MongoDB lease tokens to reduce overlapping worker claims.
- Recovery of expired processing jobs after worker interruption.
- Paginated delivery history with status and endpoint filters.

### Dashboard

- Real endpoint and event totals.
- Delivery totals for succeeded, failed, pending, processing, and retry-scheduled statuses.
- Recent delivery records.
- Delivery success/failure chart based on the latest 100 delivery records returned by the API.
- Responsive frontend layout with loading, empty, error, and confirmation states.

---

## Technology Stack

### Frontend

| Area | Technology |
|---|---|
| Framework | React 19 |
| Build tool | Vite 6 |
| Routing | React Router 7 |
| HTTP client | Axios |
| Styling | Tailwind CSS 4 with a custom CSS stylesheet |
| Charts | Recharts |
| Icons | Lucide React |
| Testing | Vitest, Testing Library, jsdom |

### Backend

| Area | Technology |
|---|---|
| Runtime | Node.js 20+ |
| Framework | Express 5 |
| Database | MongoDB |
| ODM | Mongoose 9 |
| Authentication | JSON Web Tokens and bcrypt |
| Password hashing | bcrypt with 12 salt rounds |
| HTTP delivery | Native Node.js `http` and `https` modules |
| API testing | Node.js `node:test` and Supertest |

### Existing Development Dependencies

Backend dependencies include `bcrypt`, `dotenv`, `express`, `jsonwebtoken`, `mongoose`, and `supertest`.
The backend also uses `cors`, `helmet`, and `express-rate-limit` for origin policy, HTTP security headers, and API throttling.

Frontend dependencies include `axios`, `lucide-react`, `react`, `react-dom`, `react-router-dom`, `recharts`, Tailwind CSS, Vite, Vitest, Testing Library, and jsdom.

---

## System Architecture

```mermaid
flowchart LR
    U[Browser User] --> FE[React SPA<br/>Vite]
    FE -->|Axios /api requests| API[Express API]
    API --> AUTH[JWT Authentication Middleware]
    AUTH --> ROUTES[Routes]

    ROUTES --> C1[Auth Controller]
    ROUTES --> C2[Endpoint Controller]
    ROUTES --> C3[Event Controller]
    ROUTES --> C4[Delivery History/Trigger Controller]

    C1 --> S1[Auth Service]
    C2 --> S2[Webhook Endpoint Service]
    C3 --> S3[Webhook Event Service]
    C4 --> S4[Webhook Delivery Service]

    S1 --> DB[(MongoDB)]
    S2 --> DB
    S3 --> DB
    S4 --> DB

    S4 --> SSRF[SSRF and DNS Validation]
    SSRF --> DEST[Registered Public Webhook URL]

    WORKER[MongoDB Retry Worker] --> DB
    WORKER --> S4
    S4 --> DELIVERY[Delivery Records and Attempts]
    DELIVERY --> DB
```

### Request Flow

1. React pages call API services in `frontend/src/services`.
2. The Axios client attaches the in-memory Bearer token to authenticated requests.
3. Express routes use authentication middleware where required.
4. Controllers validate input and call services.
5. Services enforce ownership and query Mongoose models.
6. MongoDB stores users, endpoints, events, and deliveries.

### Delivery Flow

1. A delivery is triggered for an existing event.
2. The service verifies event ownership and that the associated endpoint belongs to the same user and is enabled.
3. It creates a unique UUID delivery record.
4. MongoDB atomic claiming assigns a lease and attempt count.
5. DNS and destination addresses are validated.
6. The service sends an actual JSON HTTP POST.
7. The delivery and event statuses are updated from the actual outcome.
8. A retry worker polls MongoDB for pending, scheduled, or expired processing records.

---

## Project Folder Structure

```text
HookGuard/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── config/
│       │   ├── auth.js
│       │   └── database.js
│       ├── constants/
│       │   ├── webhookDeliveryStatuses.js
│       │   └── webhookEventTypes.js
│       ├── controllers/
│       │   ├── authController.js
│       │   ├── webhookController.js
│       │   ├── webhookDeliveryController.js
│       │   ├── webhookDeliveryHistoryController.js
│       │   └── webhookEventController.js
│       ├── middleware/
│       │   ├── authenticate.js
│       │   └── errorHandler.js
│       ├── models/
│       │   ├── User.js
│       │   ├── WebhookDelivery.js
│       │   ├── WebhookEndpoint.js
│       │   └── WebhookEvent.js
│       ├── routes/
│       │   ├── authRoutes.js
│       │   ├── webhookRoutes.js
│       │   ├── webhookEventRoutes.js
│       │   └── webhookDeliveryRoutes.js
│       ├── services/
│       │   ├── authService.js
│       │   ├── webhookService.js
│       │   ├── webhookEventService.js
│       │   ├── webhookDeliveryService.js
│       │   ├── webhookDeliveryHistoryService.js
│       │   └── webhookDeliveryMigrationService.js
│       ├── utils/
│       │   └── AppError.js
│       ├── validation/
│       │   ├── auth.js
│       │   ├── deliveryHistory.js
│       │   ├── webhookEndpoint.js
│       │   └── webhookEvent.js
│       └── workers/
│           └── webhookDeliveryWorker.js
│   └── test/
│       ├── auth.test.js
│       ├── webhookCrud.test.js
│       ├── webhookEndpoint.test.js
│       ├── webhookEvent.test.js
│       ├── webhookDelivery.test.js
│       └── webhookRetryHistory.test.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── vite.config.js
    ├── public/
    │   └── favicon.svg
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── index.css
        ├── components/
        ├── context/
        ├── hooks/
        ├── layouts/
        ├── pages/
        ├── services/
        ├── test/
        └── utils/
```

Important directories:

- `backend/src/routes` defines HTTP routes.
- `backend/src/controllers` validates requests and returns API responses.
- `backend/src/services` contains authentication, endpoint, event, delivery, retry, and history logic.
- `backend/src/models` defines Mongoose schemas and indexes.
- `backend/src/middleware` contains JWT authentication and error handling.
- `backend/src/workers` polls MongoDB for due deliveries.
- `frontend/src/services` isolates backend API calls from UI components.
- `frontend/src/context` manages authentication and toast state.
- `frontend/src/pages` contains application screens.

---

## Installation and Setup

### Prerequisites

- Node.js 20 or newer
- npm
- A running MongoDB instance
- Windows, macOS, or Linux terminal

### 1. Clone the Repository

```bash
git clone https://github.com/arvi8080/HookGuard.git
cd HookGuard
```

### 2. Configure MongoDB and the Backend

Copy the example backend environment file:

```bash
cd backend
cp .env.example .env
npm install
```

PowerShell users can use:

```powershell
Copy-Item .env.example .env
npm install
```

Make sure `MONGO_URI` points to an available MongoDB database. For local MongoDB, the example is:

```text
mongodb://127.0.0.1:27017/hookguard
```

Set `JWT_SECRET` to a random string of at least 32 bytes. Do not reuse the example placeholder or commit `.env`.

Start the backend:

```bash
npm run dev
```

The backend package defines these scripts:

| Command | Effect |
|---|---|
| `npm start` | Starts `node src/server.js` |
| `npm run dev` | Starts the backend with Node watch mode |
| `npm test` | Runs the Node.js test suite |

The example backend configuration uses port `3000`. The running server can use another port only if `PORT` is set in `backend/.env`.

### 3. Configure and Start the Frontend

Open a second terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

PowerShell users can use:

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

The frontend package defines these scripts:

| Command | Effect |
|---|---|
| `npm run dev` | Starts the Vite development server |
| `npm run build` | Creates a production build |
| `npm run preview` | Serves the production build locally |
| `npm test` | Runs Vitest once |

Vite normally serves the frontend at `http://localhost:5173`.

The frontend uses `/api` as its default API base URL. During development, Vite proxies `/api` to `BACKEND_PROXY_URL`, which defaults to `http://localhost:3000`.

If the backend uses a different port, update `frontend/.env`:

```env
VITE_API_URL=/api
BACKEND_PROXY_URL=http://127.0.0.1:5000
```

For separate frontend/backend origins, set `CORS_ORIGIN` to a comma-separated origin allowlist such as `https://app.example.com,https://admin.example.com`. Leaving `CORS_ORIGIN` empty keeps cross-origin browser access disabled.

---

## Environment Variables

### Backend: `backend/.env.example`

| Variable | Example | Purpose |
|---|---|---|
| `PORT` | `3000` | Express listening port |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/hookguard` | MongoDB connection URI |
| `JWT_SECRET` | `replace-with-a-random-secret-at-least-32-bytes-long` | HS256 JWT signing secret; minimum 32 bytes |
| `JWT_EXPIRES_IN` | `1h` | Positive JWT duration such as `30m`, `1h`, or `1d` |
| `CORS_ORIGIN` | *(empty)* | Optional comma-separated allowed browser origins; leave empty for same-origin only |
| `WEBHOOK_MAX_ATTEMPTS` | `5` | Maximum attempts per delivery, from 1 to 10 |
| `WEBHOOK_RETRY_BASE_DELAY_MS` | `1000` | Base exponential-backoff delay |
| `WEBHOOK_RETRY_MAX_DELAY_MS` | `300000` | Maximum retry delay |
| `WEBHOOK_WORKER_POLL_INTERVAL_MS` | `1000` | Worker polling interval |
| `WEBHOOK_DELIVERY_LEASE_MS` | `60000` | Processing lease duration |

Retry configuration validation requires `WEBHOOK_RETRY_MAX_DELAY_MS` to be at least `WEBHOOK_RETRY_BASE_DELAY_MS`. The delivery lease minimum is derived from the DNS, connection, and response timeout constants plus 5 seconds.

### Frontend: `frontend/.env.example`

| Variable | Example | Purpose |
|---|---|---|
| `VITE_API_URL` | `/api` | Axios API base URL |
| `BACKEND_PROXY_URL` | `http://localhost:3000` | Vite development proxy destination |

Do not place database URIs or JWT secrets in `VITE_*` variables because Vite exposes them to browser code.

---

## API Documentation

All API responses use JSON.

### Authentication Header

Protected routes expect:

```http
Authorization: Bearer <jwt>
```

### Standard Error Response

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "field": "email",
        "message": "Email must be valid"
      }
    ]
  }
}
```

Validation details are present on some validation errors. Authentication and resource errors use the shared `{ error: { code, message } }` shape.

### Authentication APIs

#### Register

`POST /api/auth/register`

No authentication required.

```json
{
  "name": "Alex Morgan",
  "email": "alex@example.com",
  "password": "secure-password"
}
```

Example success:

```json
{
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "name": "Alex Morgan",
      "email": "alex@example.com",
      "createdAt": "2026-12-20T02:20:13.365Z"
    }
  }
}
```

Registration does not return a JWT. The user must log in afterward.

#### Login

`POST /api/auth/login`

No authentication required.

```json
{
  "email": "alex@example.com",
  "password": "secure-password"
}
```

Example success:

```json
{
  "data": {
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "name": "Alex Morgan",
      "email": "alex@example.com",
      "createdAt": "2026-12-20T02:20:13.365Z"
    },
    "token": "<jwt>",
    "tokenType": "Bearer"
  }
}
```

### Endpoint APIs

All endpoint routes require authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/webhooks` | Create an endpoint |
| `GET` | `/api/webhooks?page=1&limit=20` | List owned endpoints |
| `GET` | `/api/webhooks/:endpointId` | Get an owned endpoint |
| `PATCH` | `/api/webhooks/:endpointId` | Update name, URL, or enabled state |
| `DELETE` | `/api/webhooks/:endpointId` | Delete an owned endpoint |

Create endpoint request:

```json
{
  "name": "Production order service",
  "url": "https://hooks.example.com/orders"
}
```

Update endpoint request:

```json
{
  "name": "Production order service",
  "url": "https://hooks.example.com/orders",
  "enabled": false
}
```

At least one of `name`, `url`, or `enabled` must be supplied for update.

Example endpoint response:

```json
{
  "data": {
    "id": "507f191e810c19729de860ea",
    "name": "Production order service",
    "url": "https://hooks.example.com/orders",
    "enabled": true,
    "createdAt": "2026-12-20T02:20:13.365Z",
    "updatedAt": "2026-12-20T02:20:13.365Z"
  }
}
```

Delete returns `204 No Content`.

Paginated endpoint list response:

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "pages": 0
  }
}
```

### Event APIs

All event routes require authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/events` | Create an event for an owned, enabled endpoint |
| `GET` | `/api/events?page=1&limit=20` | List owned events |
| `GET` | `/api/events/:eventId` | Get an owned event |
| `POST` | `/api/events/:eventId/deliver` | Trigger a real delivery |

Create event request:

```json
{
  "endpointId": "507f191e810c19729de860ea",
  "eventType": "order.created",
  "payload": {
    "orderId": "ord-1001",
    "currency": "USD",
    "total": 49.95
  }
}
```

Supported event types are:

- `order.created`
- `order.updated`
- `payment.completed`
- `user.registered`

Example event response:

```json
{
  "data": {
    "id": "507f1f77bcf86cd799439012",
    "endpointId": "507f191e810c19729de860ea",
    "eventType": "order.created",
    "payload": {
      "orderId": "ord-1001",
      "currency": "USD",
      "total": 49.95
    },
    "status": "received",
    "createdAt": "2026-12-20T02:20:13.365Z"
  }
}
```

Event list metadata uses `page`, `limit`, `total`, and `pages`.

Trigger delivery success example:

```json
{
  "data": {
    "id": "507f1f77bcf86cd799439013",
    "deliveryId": "de305d54-75b4-431b-adb2-eb6b9e546014",
    "endpointId": "507f191e810c19729de860ea",
    "eventId": "507f1f77bcf86cd799439012",
    "attemptNumber": 1,
    "attemptCount": 1,
    "maxAttempts": 5,
    "status": "succeeded",
    "nextAttemptAt": null,
    "httpStatusCode": 204,
    "responseTimeMs": 42,
    "attemptedAt": "2026-12-20T02:20:13.365Z",
    "completedAt": "2026-12-20T02:20:13.407Z",
    "error": null,
    "attempts": [
      {
        "attemptNumber": 1,
        "status": "succeeded",
        "httpStatusCode": 204,
        "responseTimeMs": 42,
        "attemptedAt": "2026-12-20T02:20:13.365Z",
        "completedAt": "2026-12-20T02:20:13.407Z",
        "error": null
      }
    ]
  }
}
```

The attempt array is returned by the trigger controller and is also used in delivery history.

### Delivery History APIs

All delivery routes require authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/deliveries?page=1&limit=20` | List owned deliveries |
| `GET` | `/api/deliveries?status=succeeded&endpointId=<id>` | Filter delivery history |
| `GET` | `/api/deliveries/:deliveryId` | Get an owned delivery by UUID or MongoDB ID |

Valid status filters:

- `pending`
- `processing`
- `succeeded`
- `failed`
- `retry_scheduled`

Example delivery history response:

```json
{
  "data": [
    {
      "id": "507f1f77bcf86cd799439013",
      "deliveryId": "de305d54-75b4-431b-adb2-eb6b9e546014",
      "endpointId": "507f191e810c19729de860ea",
      "eventId": "507f1f77bcf86cd799439012",
      "attemptNumber": 1,
      "attemptCount": 1,
      "maxAttempts": 5,
      "status": "retry_scheduled",
      "nextAttemptAt": "2026-12-20T02:20:14.365Z",
      "httpStatusCode": 500,
      "responseTimeMs": 31,
      "attemptedAt": "2026-12-20T02:20:13.365Z",
      "completedAt": "2026-12-20T02:20:13.396Z",
      "error": {
        "code": "HTTP_ERROR",
        "message": "Endpoint responded with a non-success status"
      },
      "attempts": [
        {
          "attemptNumber": 1,
          "status": "retry_scheduled",
          "httpStatusCode": 500,
          "responseTimeMs": 31,
          "attemptedAt": "2026-12-20T02:20:13.365Z",
          "completedAt": "2026-12-20T02:20:13.396Z",
          "error": {
            "code": "HTTP_ERROR",
            "message": "Endpoint responded with a non-success status"
          }
        }
      ],
      "createdAt": "2026-12-20T02:20:13.365Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "pages": 1
  }
}
```

History responses omit event payloads and stored response bodies. The public attempt objects expose only status, HTTP status, response time, timestamps, and sanitized error fields.

---

## Webhook Delivery and Retry Workflow

### Event Creation

Event creation only stores the event and its payload. It does not send the webhook automatically.

The event is created in `received` status. A later authenticated call to `POST /api/events/:eventId/deliver` creates a delivery record and begins processing.

### Delivery Attempt

The delivery service:

1. Verifies the event belongs to the authenticated user.
2. Verifies the event endpoint belongs to the same user and is enabled.
3. Creates a delivery record with a random UUID `deliveryId`.
4. Sends `POST` to the endpoint URL.
5. Sets `Content-Type`, `Content-Length`, `Accept`, and `X-HookGuard-Delivery-Id`.
6. Records response status and elapsed response time.

The delivery identifier header is a random UUID unique to the delivery record.

### Success and Failure

- HTTP 200–299 is successful.
- HTTP 408, 429, and 5xx are retryable.
- Permanent HTTP 4xx responses are not retried.
- Network, connection, DNS, and timeout failures can be retryable when categorized by the sanitizer.
- Disabled endpoints and missing events are permanent failures.
- HTTP redirect responses are not followed.

Event status is updated to `delivered` after success, `failed` after terminal failure, or the relevant processing/retry status while an attempt is active or scheduled.

### Retry Scheduling

Retry delay uses:

```text
exponentialDelay = min(maxDelay, baseDelay * 2^(attemptNumber - 1))
retryDelay = floor(exponentialDelay / 2 + random * exponentialDelay / 2)
```

The random factor adds jitter within approximately 50–100% of the exponential delay. Default values are:

- Maximum attempts: `5`
- Base delay: `1000 ms`
- Maximum delay: `300000 ms`
- Worker poll interval: `1000 ms`
- Lease duration: `60000 ms`

The worker polls MongoDB for `pending`, `retry_scheduled`, and expired `processing` deliveries.

### Concurrency and Recovery

- Delivery claims use MongoDB `findOneAndUpdate` operations.
- Claimed records receive a random lease token and lease expiration.
- An expired processing record can be re-claimed after the worker lease expires.
- Successful deliveries are terminal and are not eligible for repeated claims.
- Startup migration removes an obsolete attempt-index shape and normalizes legacy delivery records.
- `markAbandonedAttempt` records worker interruption for a still-processing attempt.

These mechanisms reduce duplicate or overlapping attempts, but exactly-once delivery is not guaranteed across infrastructure failures.

---

## Security

### Authentication

- Passwords are hashed with bcrypt before storage.
- Login uses a signed HS256 JWT.
- A valid token must contain a valid MongoDB user ID subject and the user must still exist.
- Protected API routes verify the Bearer token.
- API resource queries include the authenticated `userId`.
- Endpoint IDs, event IDs, and delivery UUID/MongoDB IDs are validated before lookup.

### CORS, Security Headers, and Rate Limiting

- The backend uses Helmet for standard HTTP security headers.
- `CORS_ORIGIN` optionally defines a comma-separated origin allowlist. Same-origin requests remain allowed without it.
- Authentication routes are limited to 100 requests per 15-minute window per client IP.
- Webhook endpoint, event, and delivery routes are limited to 300 requests per 15-minute window per client IP.
- Limit responses use the project JSON error shape with `RATE_LIMIT_EXCEEDED`.

### Frontend Token Storage

The frontend stores the JWT only in an in-memory variable. It does not use local storage or session storage. This avoids persistent token storage but:

- A page refresh removes the authenticated session.
- In-memory JavaScript storage is still vulnerable to malicious code executing in the same page.
- The implementation does not use HttpOnly cookies or a refresh-token flow.

### SSRF and Network Protection

Before delivery, the backend:

- Accepts only HTTP or HTTPS destinations.
- Rejects embedded credentials.
- Rejects localhost names and `*.localhost`, `*.local`, and `*.internal` names.
- Rejects literal private, loopback, link-local, reserved, multicast, and metadata-like IPv4 ranges.
- Rejects non-global IPv6 ranges through its public-address validation.
- Performs DNS lookup and rejects mixed or all-private DNS results.
- Pins the selected resolved address in the HTTP request lookup callback to reduce DNS rebinding exposure.
- Does not follow redirects.

The SSRF implementation is an application-level defense. It should be reviewed and tested again when deployment networking changes.

### Delivery Timeouts and Response Safety

- Connection timeout: `5000 ms`.
- Response timeout: `10000 ms`.
- DNS lookup timeout: `5000 ms`.
- Stored response body limit: `2048 bytes`.
- Delivery history and trigger responses do not expose stored response bodies or event payloads.
- Errors are converted to controlled codes and messages.
- Server log output from the request error handler does not log payload bodies or stored secrets.

These controls reduce certain risks but do not provide a formal security certification or guarantee against every network attack.

### Input and Body Limits

- Express JSON request bodies are limited to 16 KB.
- Endpoint names and URLs are length-limited.
- Endpoint URLs are HTTP/HTTPS-only.
- Event payloads must be JSON objects.
- Passwords must be 8–72 UTF-8 bytes.
- MongoDB validation and indexes enforce additional model constraints.

---

## Testing

### Backend Test Command

```bash
cd backend
npm test
```

The backend package uses `node --test`. The suite currently contains tests in:

- `backend/test/auth.test.js`
- `backend/test/webhookCrud.test.js`
- `backend/test/webhookEndpoint.test.js`
- `backend/test/webhookEvent.test.js`
- `backend/test/webhookDelivery.test.js`
- `backend/test/webhookRetryHistory.test.js`
- `backend/test/securityHeaders.test.js`

Backend test areas include:

- Registration, login, bcrypt hashing, and duplicate email handling.
- JWT authentication and expired/invalid tokens.
- Endpoint ownership and CRUD validation.
- Event validation, ownership, pagination, and cross-user access.
- Successful and failed real HTTP delivery.
- 500, 400, 408, 429, timeout, connection failure, redirect, and SSRF behavior.
- Exponential backoff and retry configuration.
- Concurrent claim prevention and worker-crash recovery.
- Delivery history pagination, filters, sanitization, and cross-user access.
- Legacy delivery migration.
- Security headers, CORS origin allowlisting, and authentication rate limiting.

Verified by a rerun on 2026-12-20:

- **34 backend tests passed**
- **0 backend tests failed**

An additional live integration check was performed through the running Vite proxy and backend with MongoDB. It verified registration, login, endpoint creation/update/enable/disable/delete, event creation, unauthorized access, delivery trigger, delivery history, and delivery failure through SSRF protection. It did not claim public endpoint success or external webhook delivery.

### Frontend Test Command

```bash
cd frontend
npm test
npm run build
```

Frontend tests cover:

- Protected route behavior.
- Login success and expired-session handling.
- Endpoint form URL validation and creation.
- Event JSON validation and submission.
- Delivery filtering and pagination behavior.
- Pagination control behavior.
- Dashboard metric summarization.

Verified by a rerun on 2026-12-20:

- **7 frontend test files passed**
- **8 frontend tests passed**
- **0 frontend tests failed**
- **Frontend production build passed**

The standalone runtime-validation plan also performs an HTTP probe against the Vite development entry page. It verifies build, tests, and HTTP 200 from the Vite server. It is not a substitute for manual authenticated browser testing.

---

## AI-Assisted Development — Frigga CodeZero

The repository was developed with assistance from Frigga CodeZero, an AI development assistant used for implementation and repository work. The exact original prompts and verification log for every development decision are not stored in a repository artifact. The table below documents activities evidenced by the implemented code, package configuration, tests, and development notes.

| Development Activity | What I Asked CodeZero | What CodeZero Assisted With | What I Independently Verified |
|---|---|---|---|
| Backend feature implementation | `<PLACEHOLDER: Insert the original Phases 4–6 request summary>` | Implemented or reviewed event models/routes/services, real delivery logic, SSRF protections, retry state, MongoDB worker behavior, delivery history, and migration logic according to repository requests. | Run backend tests and inspect routes, services, models, and test failures. |
| Frontend implementation | `<PLACEHOLDER: Insert the original Phase 7 request summary>` | Created the React/Vite structure, authentication context, protected routes, API services, dashboard, endpoint/event/delivery pages, and Vitest tests. | Run `npm test`, `npm run build`, and verify API response shapes against backend controllers. |
| Dependency and runtime validation | `<PLACEHOLDER: Insert the exact validation request, if available>` | Configured the standalone runtime-validation plan for build, tests, and Vite HTTP probing. | Review runtime-validation result output and rerun build/tests. |
| README documentation | “Create a professional, GitHub-ready README from the existing repository.” | Inspected package files, routes, controllers, services, models, middleware, validation, tests, and frontend structure; prepared this root README. | Replace placeholder prompts and verify repository links, ports, environment variables, and API endpoints before publishing. |

Do not present placeholder text as an exact conversation. Replace the `<PLACEHOLDER: ...>` entries with the owner's original notes if they are available.

---

## Limitations and Future Improvements

### Current Limitations

- Event creation does not automatically deliver the event; the user or API caller must trigger delivery.
- Direct cross-origin browser use requires `CORS_ORIGIN` to be configured; same-origin Vite proxy use is the intended local integration path.
- The frontend stores the JWT in memory. It cannot restore login after refresh and has no cookie or refresh-token flow.
- Registration does not issue a JWT.
- The dashboard chart is derived only from the latest 100 delivery records; it is not a server-side analytics aggregation.
- Delivery history public responses do not expose response bodies or event payloads.
- The worker uses a MongoDB polling interval and atomic lease fields. It is not a durable distributed queue or external job system.
- No external queue, dead-letter queue, worker dashboard, or horizontally scaled worker coordination service is implemented.
- Exactly-once delivery is not guaranteed.
- No signing-secret or webhook signature header is implemented.
- No secret redelivery-signature verification UI or destination verification handshake is implemented.
- No frontend live WebSocket or server-sent-event updates are implemented.
- No Docker, Docker Compose, deployment manifest, or CI workflow is present in the repository.
- No OpenAPI/Swagger specification is present.
- The existing HTTP delivery tests use controlled local servers; this README does not claim live public webhook delivery was performed.

### Possible Future Improvements

- Cookie-based authentication or short-lived access tokens with refresh tokens.
- Webhook signing secrets and signature verification helpers.
- Automatic event delivery on an event-created workflow, if product requirements add it.
- External queue-backed workers for larger-scale delivery.
- Operational alerting and dead-letter handling.
- Delivery response-body viewing under a strict redaction policy.
- Server-side dashboard analytics instead of charting a recent delivery window.
- CORS configuration for directly hosted frontend/backend deployments.
- OpenAPI documentation.
- Docker Compose setup for MongoDB and application services.
- CI test and build workflows.
- Persistent screenshot/demo assets and a deployed demo URL.

---

## Application Screenshots

The following screenshots were captured from the running HookGuard application in a browser at `http://127.0.0.1:5173` using real MongoDB-backed test data. The data shown includes test endpoint names and test event/delivery records; no password, JWT, database credential, or secret is displayed.

### Authentication

#### Login

![HookGuard login page](docs/screenshots/login.png)

The login page provides email and password authentication and redirects the user into the protected workspace after a successful login.

#### Registration

![HookGuard registration page](docs/screenshots/register.png)

The registration page collects a name, work email, and password before creating a HookGuard account.

### Dashboard

#### Workspace Overview

![HookGuard dashboard](docs/screenshots/dashboard.png)

The dashboard displays real endpoint, event, successful delivery, failed delivery, pending delivery, and retry-scheduled totals. It also shows recent delivery activity and quick navigation actions.

### Webhook Management

#### Endpoint List

![HookGuard webhook endpoints](docs/screenshots/webhook-endpoints.png)

The endpoint page lists registered webhook destinations, enabled state, creation time, and available edit, disable, and delete actions.

#### Create Endpoint

![HookGuard endpoint form](docs/screenshots/endpoint-form.png)

The endpoint form collects an endpoint name and HTTP/HTTPS destination URL and shows the existing SSRF validation guidance.

#### Edit Endpoint

![HookGuard endpoint edit form](docs/screenshots/endpoint-edit.png)

The edit form loads the existing endpoint name, destination URL, and enabled state so a user can update or disable the endpoint.

### Event Management

#### Event List

![HookGuard events](docs/screenshots/events.png)

The event page lists created events with event type, endpoint, status, and creation time.

#### Create Event

![HookGuard event form](docs/screenshots/event-form.png)

The event form supports selecting an enabled endpoint, choosing a supported event type, and entering a JSON object payload.

### Delivery Monitoring

#### Delivery History

![HookGuard delivery monitoring](docs/screenshots/delivery-monitoring.png)

The delivery monitoring page provides paginated history, status and endpoint filters, HTTP response codes, duration, attempt count, and creation timestamps.

#### Delivery Detail

![HookGuard delivery detail](docs/screenshots/delivery-history.png)

The delivery detail page shows the final status, HTTP 500 response, five recorded attempts, error information, event and endpoint links, and timestamps.

---

## Author

**Arvin**

- GitHub: [https://github.com/arvi8080](https://github.com/arvi8080)
- Repository: [https://github.com/arvi8080/HookGuard](https://github.com/arvi8080/HookGuard)
