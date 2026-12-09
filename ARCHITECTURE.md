# Food View — Architecture

This document explains how Food View is built, from the big picture down to individual files and functions. It's written for someone joining the project who wants to understand how a request moves through the system, where each piece of logic lives, and why it's structured the way it is.

For deployment steps, see [`DEPLOYMENT.md`](./DEPLOYMENT.md). For a tour of the app's features from a user's point of view, see [`FEATURES.md`](./FEATURES.md).

---

## Contents

**Part 1 — High level**

1. [What the app does](#1-what-the-app-does)
2. [Technology stack](#2-technology-stack)
3. [System overview](#3-system-overview)
4. [Repository layout](#4-repository-layout)
5. [Roles and permissions](#5-roles-and-permissions)

**Part 2 — Backend in depth**

6. [Backend startup](#6-backend-startup)
7. [The Express app and request pipeline](#7-the-express-app-and-request-pipeline)
8. [Authentication and middleware](#8-authentication-and-middleware)
9. [Data model](#9-data-model)
10. [API reference](#10-api-reference)
11. [Controllers](#11-controllers)
12. [Video storage (ImageKit)](#12-video-storage-imagekit)
13. [Error handling and validation](#13-error-handling-and-validation)

**Part 3 — Frontend in depth**

14. [Frontend startup and routing](#14-frontend-startup-and-routing)
15. [Session state (AuthContext)](#15-session-state-authcontext)
16. [Layout and navigation components](#16-layout-and-navigation-components)
17. [The video feed (ReelFeed)](#17-the-video-feed-reelfeed)
18. [Comments panel (CommentsSheet)](#18-comments-panel-commentssheet)
19. [Pages](#19-pages)
20. [Styling and responsive design](#20-styling-and-responsive-design)

**Part 4 — How it fits together**

21. [End-to-end request flows](#21-end-to-end-request-flows)
22. [Local development vs production](#22-local-development-vs-production)
23. [Build and deployment](#23-build-and-deployment)
24. [Configuration reference](#24-configuration-reference)
25. [Automated tests](#25-automated-tests)
26. [Limitations: what was fixed, and what's left](#26-limitations-what-was-fixed-and-whats-left)

---

# Part 1 — High level

## 1. What the app does

Food View is a short-video food discovery app, similar to Instagram Reels or TikTok, but for food.

There are two kinds of accounts:

- **Customers (users)** scroll a full-screen vertical feed of dish videos. They can like, save, and comment on videos, see their saved videos, and visit the store behind each dish.
- **Food partners** are restaurants or home kitchens. They upload dish videos with a name and description, and have a public store page that lists their videos and stats.

Logged-out visitors see a welcome screen that explains the app and offers sign-up and login for both account types.

---

## 2. Technology stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Frontend framework | React 19 | UI components and state |
| Frontend routing | React Router 7 (`react-router-dom`) | Client-side pages (`/`, `/saved`, `/food-partner/:id`, …) |
| Frontend build tool | Vite 7 | Dev server with hot reload; production bundling |
| HTTP client | Axios | Calls the backend API with cookies |
| Styling | Plain CSS with CSS variables | Theme, dark mode, responsive layouts |
| Backend runtime | Node.js (22 on Render) | Runs the server |
| Backend framework | Express 5 | Routing, middleware, static file serving |
| Database | MongoDB Atlas | Stores accounts, dishes, likes, saves, comments |
| ODM | Mongoose 8 | Schemas, models, queries |
| Auth | JSON Web Tokens (`jsonwebtoken`) in a cookie | Keeps users logged in |
| Password hashing | `bcryptjs` | Stores passwords as salted hashes |
| File upload parsing | Multer (memory storage) | Reads uploaded video files from multipart requests |
| Video storage / CDN | ImageKit | Stores videos and serves them to browsers |
| Hosting | Render (one Web Service) | Runs the backend and serves the built frontend |

---

## 3. System overview

In production, everything runs as **one Node.js process on Render**. That process serves both the React app (as static files) and the JSON API. Videos are stored in ImageKit, and everything else is stored in MongoDB Atlas.

```mermaid
flowchart LR
    subgraph Browser
        UI["React app<br/>(HTML, JS, CSS)"]
        VID["&lt;video&gt; elements"]
    end

    subgraph Render["Render Web Service (Node.js)"]
        STATIC["Static files<br/>frontend/dist"]
        API["Express API<br/>/api/*"]
    end

    DB[("MongoDB Atlas<br/>users, foodpartners, foods,<br/>likes, saves, comments")]
    IK[("ImageKit<br/>video files + CDN")]

    UI -- "GET /, /saved, ..." --> STATIC
    UI -- "fetch /api/... (with cookie)" --> API
    API -- "Mongoose queries" --> DB
    API -- "upload video buffer" --> IK
    VID -- "stream video by URL" --> IK
```

Key points about this design:

- **One origin.** The site and the API share one domain, for example `https://food-view.onrender.com`. The browser sends the login cookie automatically, and there's no CORS or cross-site cookie configuration to get wrong.
- **Videos never pass through the server when watched.** The server only handles uploads. It stores the ImageKit URL in MongoDB, and browsers stream videos directly from ImageKit's CDN.
- **The server is stateless.** Login state lives in a signed token in the browser's cookie, not in server memory. The server could be restarted or scaled without logging anyone out.

---

## 4. Repository layout

```text
Project-food-view/
├── package.json              # Root scripts Render runs: build + start
├── render.yaml               # Render Blueprint (service, region, env vars)
├── DEPLOYMENT.md             # How to deploy
├── ARCHITECTURE.md           # This document
├── FEATURES.md               # What the app does, per role
├── .gitignore                # Ignores .env, node_modules, dist
│
├── backend/
│   ├── package.json          # Backend dependencies; "start", "test"
│   ├── .env.example          # Required environment variables
│   ├── server.js             # Entry point: load env, connect DB, listen on PORT
│   ├── test/                 # node:test suites (npm test); see section 25
│   │   └── support/          # In-memory database fake + app bootstrapping
│   └── src/
│       ├── app.js            # Express app: middleware, routes, static, errors
│       ├── db/
│       │   └── db.js         # MongoDB connection
│       ├── utils/
│       │   └── session.js    # Cookie options, token issuing, password/email rules
│       ├── middlewares/
│       │   ├── auth.middleware.js        # Cookie/JWT checks per role
│       │   ├── rate-limit.middleware.js  # Per-IP request limits
│       │   └── upload.middleware.js      # Multer: video type + 50 MB size limit
│       ├── models/           # Mongoose schemas
│       │   ├── user.model.js
│       │   ├── foodpartner.model.js
│       │   ├── food.model.js
│       │   ├── likes.model.js
│       │   ├── save.model.js
│       │   └── comment.model.js
│       ├── controllers/      # Request handlers (business logic)
│       │   ├── auth.controller.js
│       │   ├── food.controller.js
│       │   ├── food-partner.controller.js
│       │   └── comment.controller.js
│       ├── routes/           # URL -> middleware -> controller wiring
│       │   ├── auth.routes.js
│       │   ├── food.routes.js
│       │   └── food-partner.routes.js
│       └── services/
│           └── storage.service.js   # ImageKit upload + delete wrapper
│
├── frontend/
│   ├── package.json          # Frontend dependencies; "build": "vite build"
│   ├── vite.config.js        # React plugin + dev proxy /api -> :3000
│   ├── index.html            # HTML shell; mounts #root
│   └── src/
│       ├── main.jsx          # React entry: renders <App />
│       ├── App.jsx           # Global CSS + <AppRoutes />
│       ├── App.css           # CSS reset
│       ├── routes/
│       │   └── AppRoutes.jsx # Router, AuthProvider, all routes, 404 page
│       ├── context/
│       │   └── AuthContext.jsx      # Who is logged in; login refresh; logout
│       ├── components/       # Reusable UI
│       │   ├── TopBar.jsx
│       │   ├── BottomNav.jsx
│       │   ├── ReelFeed.jsx
│       │   ├── CommentsSheet.jsx
│       │   ├── EditDishDialog.jsx
│       │   ├── SignInPrompt.jsx
│       │   ├── AuthLayout.jsx
│       │   └── icons.jsx
│       ├── pages/
│       │   ├── general/      # Home.jsx, Saved.jsx
│       │   ├── auth/         # login/register screens
│       │   └── food-partner/ # CreateFood.jsx, Profile.jsx
│       └── styles/           # One CSS file per area + shared theme/ui
│
└── vdeos/                    # Sample clips (not used by the app at runtime)
```

The backend follows a classic **layered** structure:

```text
routes  ->  middlewares  ->  controllers  ->  models / services
(URLs)      (who are you?)   (what to do)     (database / ImageKit)
```

The frontend follows a **pages + components + context** structure. Pages are full screens tied to a URL, components are reusable pieces, and context holds app-wide state, which here is the logged-in account.

---

## 5. Roles and permissions

| Action | Logged out | Customer | Food partner |
| --- | :---: | :---: | :---: |
| See welcome screen | ✅ | — | — |
| Watch feed | ❌ | ✅ | ✅ |
| Like / save videos | ❌ | ✅ | ❌ |
| See saved videos | ❌ | ✅ | ❌ |
| Read comments | ❌ | ✅ | ✅ |
| Post / delete own comments | ❌ | ✅ | Only on their own dishes |
| Remove other people's comments | ❌ | ❌ | Only on their own dishes |
| View a store page | ❌ | ✅ | ✅ |
| Upload dish videos | ❌ | ❌ | ✅ |
| Edit / delete a dish | ❌ | ❌ | Only their own |

These rules are enforced in **two places**:

1. **Backend (authoritative):** the auth middleware rejects requests from the wrong role with `401` or `403`. This is the real security boundary.
2. **Frontend (convenience):** pages hide buttons the current account can't use, and show a login prompt on pages that need a different account. This only improves the experience. Someone calling the API directly is still stopped by the backend.

---

# Part 2 — Backend in depth

## 6. Backend startup

`backend/server.js` is the entry point:

```js
require('dotenv').config();           // 1. load backend/.env into process.env (local only)
const app = require('./src/app');     // 2. build the Express app
const connectDB = require('./src/db/db');
connectDB();                          // 3. start connecting to MongoDB
const PORT = process.env.PORT || 3000;
app.listen(PORT, ...);                // 4. accept HTTP requests
```

- **`dotenv`** reads `backend/.env` during local development. On Render there's no `.env` file. Render injects the environment variables directly, and `dotenv` does nothing.
- **`PORT`** is chosen by Render in production. Locally it defaults to `3000`.
- **`connectDB()`** (`src/db/db.js`) calls `mongoose.connect(process.env.MONGODB_URI)` and logs success or failure. It isn't awaited, so the server starts listening right away. Mongoose buffers any queries made before the connection is ready, then runs them once it connects.

---

## 7. The Express app and request pipeline

`backend/src/app.js` builds the app. Every request passes through these layers **in order**:

```mermaid
flowchart TD
    REQ[Incoming request] --> CORS["cors()<br/>allow CLIENT_URL with credentials"]
    CORS --> CP["cookieParser()<br/>req.cookies.token"]
    CP --> JSON["express.json()<br/>req.body for JSON requests"]
    JSON --> HEALTH{"/api/health?"}
    HEALTH -- yes --> OK["status ok"]
    HEALTH -- no --> RL["limits.api<br/>300 requests per minute per IP"]
    RL --> ROUTES{"/api/auth, /api/food,<br/>/api/food-partner?"}
    ROUTES -- match --> HANDLER["route middleware + controller"]
    ROUTES -- no --> STATIC{"file in frontend/dist?"}
    STATIC -- yes --> FILE["serve JS/CSS/asset"]
    STATIC -- no --> SPA{"path starts with /api?"}
    SPA -- no --> INDEX["send index.html<br/>(React Router takes over)"]
    SPA -- yes --> NF["404 Route not found (JSON)"]
    HANDLER -. "thrown error" .-> ERR["error handler<br/>JSON 4xx/500"]
```

Each layer in detail:

0. **`app.set('trust proxy', 1)`** tells Express that one proxy (Render's load balancer) sits in front of it, so `req.ip` is the visitor's real IP from `X-Forwarded-For` rather than the proxy's. The rate limiter depends on this.

1. **`cors({ origin: CLIENT_URL || 'http://localhost:5173', credentials: true })`**
   Only matters when the frontend runs on a different origin, which is the case for the Vite dev server if you call the API directly. In production the site and API share an origin, so the browser doesn't apply CORS checks.

2. **`cookieParser()`** parses the `Cookie` header into `req.cookies`. The login token is read from `req.cookies.token`.

3. **`express.json()`** parses JSON bodies into `req.body`. Under Express 5, `req.body` is **`undefined`** when there's no parsable body, for example a multipart upload or an empty request. That's why controllers read it as `req.body ?? {}`.

4. **`GET /api/health`** returns `{"status":"ok"}`. Render calls it to decide whether a deploy is healthy. It's registered before the rate limiter, so health checks are never limited.

5. **`app.use('/api', limits.api)`** is a general safety net of 300 API requests per minute per IP. Individual routes add stricter limits; see [section 8.4](#84-rate-limiting).

6. **API routers** are mounted under three prefixes:
   - `/api/auth` → `routes/auth.routes.js`
   - `/api/food` → `routes/food.routes.js`
   - `/api/food-partner` → `routes/food-partner.routes.js`

7. **`express.static(frontend/dist)`** serves the built React files (`index.html`, `assets/index-*.js`, `assets/index-*.css`).

8. **SPA fallback: `app.get(/^(?!\/api).*/)`** sends `index.html` for any GET path that doesn't start with `/api`. This is what makes refreshing `/saved` or `/food-partner/123` work: the server returns the React app, and React Router renders the right page from the URL.

9. **`app.use('/api', ...)`** returns a JSON 404 for unknown API routes. Without it, Express would return an HTML error page.

10. **Error handler `(err, req, res, next)`** catches anything thrown in a route. Express 5 forwards rejected promises from `async` handlers here automatically. See [section 13](#13-error-handling-and-validation).

---

## 8. Authentication and middleware

### 8.1 How login works

Food View uses **stateless JWT authentication stored in a cookie**:

1. On register or login, the server checks the credentials. It then calls `issueSession(res, account._id)` from `src/utils/session.js`, which signs `jwt.sign({ id }, JWT_SECRET, { expiresIn: '7d' })`.
2. The token goes into a cookie named `token` with these options:

   | Option | Value | Why |
   | --- | --- | --- |
   | `httpOnly` | `true` | Page JavaScript can't read the cookie, so an XSS bug can't steal the session |
   | `secure` | `true` when `NODE_ENV=production` | Only sent over HTTPS in production; still works on `http://localhost` |
   | `sameSite` | `"lax"` | Not sent on cross-site POSTs, which blocks most CSRF attacks |
   | `path` | `"/"` | Sent for every path on the site |
   | `maxAge` | 7 days | Matches the token's own expiry |

3. The browser stores the cookie and sends it with every request to the same domain. Axios calls use `withCredentials: true`, which also covers the cross-origin dev setup.
4. Protected routes read `req.cookies.token` and verify the signature and expiry with `JWT_SECRET`. That proves the server issued the token, nobody changed it, and it hasn't expired. The `id` inside is then used to load the account from MongoDB.
5. Logout is a **`POST`** that calls `clearSession(res)`. `clearCookie` must be given the same `path`, `sameSite`, and `secure` options that were used to set the cookie, otherwise the browser ignores it; that's why both functions share `cookieOptions()`.

**Signup rules** (also in `session.js`, and mirrored in the browser by `passwordProblem` in `AuthContext.jsx`):

- The email must look like `name@domain.tld`. Inputs are trimmed first.
- The password must be at least 8 characters and contain at least one letter and one number.

The token only contains the account's `id`, not its role. The role is worked out by **which collection the id is found in**: `users` means customer, and `foodpartners` means food partner.

### 8.2 The middleware (`src/middlewares/auth.middleware.js`)

| Function | Used for | Behaviour |
| --- | --- | --- |
| `verifyToken(req)` | Helper | Returns the decoded token, or `null` if the cookie is missing or the signature is invalid. Never throws. |
| `authUserMiddleware` | Customer-only routes (like, save, saved list) | No cookie → `401 "Please login first"`. Bad token → `401 "Invalid token"`. ID not in `users` → `403 "Please login as a user"`. Otherwise sets `req.user` and continues. |
| `authFoodPartnerMiddleware` | Partner-only routes (upload, edit dish, delete dish) | Same checks against `foodpartners`. Sets `req.foodPartner`. Wrong role → `403 "Please login as a food partner"`. |
| `authAnyMiddleware` | Routes open to both roles (feed, store page, read/post/delete comments; the comment controller then applies the finer rules) | Looks in `users` first, then `foodpartners`. Sets `req.user` **or** `req.foodPartner`. Not found in either → `401 "Account not found"`. |

The middleware always confirms that the account **exists** before calling `next()`. That guarantees controllers never receive a `null` account. The earlier `Cannot read properties of null (reading '_id')` crashes came from skipping this check.

### 8.3 `GET /api/auth/me`

The frontend needs to know who's logged in when the page loads. `getMe` in `auth.controller.js`:

1. Verifies the cookie. If it's missing or invalid, it returns `401`.
2. Looks the ID up in `users`. If found, it returns `{ role: "user", account }`.
3. Otherwise it looks in `foodpartners`. If found, it returns `{ role: "food-partner", account }`.
4. If the ID isn't in either collection (the account was deleted, or the database was swapped), it **clears the stale cookie** and returns `401`.

Passwords are always excluded with `.select('-password')`.

### 8.4 Rate limiting

`src/middlewares/rate-limit.middleware.js` is a small fixed-window limiter with no extra dependency. For each limiter it keeps a `Map` of `IP → { count, resetAt }`. Every request increments the count; once the count passes `max` inside the window, the request gets `429` with a `Retry-After` header (seconds until the window resets). Every response also carries `RateLimit-Limit` and `RateLimit-Remaining`. A background timer, `unref()`-ed so it never keeps Node alive, deletes expired entries every minute.

| Limiter | Applied to | Limit per IP |
| --- | --- | --- |
| `limits.api` | Every `/api` route except health | 300 per minute |
| `limits.auth` | Register and login, both roles (shared counter) | 20 per 15 minutes |
| `limits.upload` | `POST /api/food` | 20 per hour |
| `limits.comment` | `POST /api/food/:foodId/comments` | 10 per minute |
| `limits.reaction` | Like and save toggles | 120 per minute |

The counts live in the server's memory; see the limitations in [section 26](#26-limitations-what-was-fixed-and-whats-left).

---

## 9. Data model

MongoDB stores six collections. Mongoose turns each model name into a lowercase plural collection name.

```mermaid
erDiagram
    USER ||--o{ LIKE : gives
    USER ||--o{ SAVE : makes
    USER ||--o{ COMMENT : writes
    FOODPARTNER ||--o{ COMMENT : replies
    FOODPARTNER ||--o{ FOOD : uploads
    FOOD ||--o{ LIKE : receives
    FOOD ||--o{ SAVE : receives
    FOOD ||--o{ COMMENT : receives

    USER {
        ObjectId _id
        string fullName
        string email "unique"
        string password "bcrypt hash"
        date createdAt
        date updatedAt
    }
    FOODPARTNER {
        ObjectId _id
        string name "business name"
        string contactName
        string phone
        string address
        string email "unique"
        string password "bcrypt hash"
    }
    FOOD {
        ObjectId _id
        string name
        string video "ImageKit URL"
        string videoFileId "ImageKit file id"
        string description
        ObjectId foodPartner "indexed"
        number likeCount
        number savesCount
        number commentsCount
        date createdAt
        date updatedAt
    }
    LIKE {
        ObjectId user "unique with food"
        ObjectId food
        date createdAt
    }
    SAVE {
        ObjectId user "unique with food"
        ObjectId food
        date createdAt
    }
    COMMENT {
        ObjectId user "customer author"
        ObjectId foodPartner "store author"
        ObjectId food "indexed"
        string text "max 500"
        date createdAt
    }
```

| Model file | Collection | Notes |
| --- | --- | --- |
| `user.model.js` | `users` | Customers. `email` is unique. Has timestamps. |
| `foodpartner.model.js` | `foodpartners` | Businesses. All fields required. `email` is unique. |
| `food.model.js` | `foods` | One document per uploaded dish video. Has timestamps. `videoFileId` is ImageKit's id for the file, so the file can be deleted with the dish. Index `{ foodPartner: 1, _id: -1 }` serves store pages. |
| `likes.model.js` | `likes` | One document per (user, food) like. A **unique index** on `{ user, food }` makes a second like for the same pair impossible. |
| `save.model.js` | `saves` | One document per (user, food) save, with the same unique index. |
| `comment.model.js` | `comments` | Written by **either** a customer (`user`) **or** a store (`foodPartner`). A `pre('validate')` hook rejects comments with no author or both. `text` is trimmed, required, and at most 500 characters. Index `{ food: 1, _id: -1 }` serves "newest comments for this dish" pages. |

### Pagination by `_id`

MongoDB ObjectIds start with a timestamp, so sorting by `_id` descending gives newest first without a separate date index. Lists that can grow use **cursor pagination**: the client sends back the `_id` of the last item it has, and the server queries `{ _id: { $lt: cursor } }`. Unlike `skip`, this stays fast on later pages and doesn't repeat or skip items when new ones are added at the top. The server asks for `limit + 1` documents: if the extra one comes back, there's another page, and `nextCursor` is the `_id` of the last item returned. Otherwise `nextCursor` is `null`.

### Denormalized counters

`foods` keeps `likeCount`, `savesCount`, and `commentsCount` directly on each dish document. The source of truth is the `likes`, `saves`, and `comments` collections, but counting them on every feed load would be slow. Instead, the controllers adjust the counters with `$inc` whenever a like, save, or comment is added or removed. Every decrement uses `findOneAndUpdate({ counter: { $gt: 0 } }, { $inc: -1 })`, so a counter can't go negative.

---

## 10. API reference

All endpoints are under `/api`. Request and response bodies are JSON, except the upload, which is `multipart/form-data`.

### Auth — `routes/auth.routes.js`

| Method | Path | Access | Body | Success response |
| --- | --- | --- | --- | --- |
| GET | `/api/auth/me` | Cookie (any) | — | `200 { role, account }` |
| POST | `/api/auth/user/register` | Public, `limits.auth` | `{ fullName, email, password }` | `201 { message, user }` + sets cookie |
| POST | `/api/auth/user/login` | Public, `limits.auth` | `{ email, password }` | `200 { message, user }` + sets cookie |
| POST | `/api/auth/user/logout` | Public | — | `200 { message }` + clears cookie |
| POST | `/api/auth/food-partner/register` | Public, `limits.auth` | `{ name, contactName, phone, email, password, address }` | `201 { message, foodPartner }` + sets cookie |
| POST | `/api/auth/food-partner/login` | Public, `limits.auth` | `{ email, password }` | `200 { message, foodPartner }` + sets cookie |
| POST | `/api/auth/food-partner/logout` | Public | — | `200 { message }` + clears cookie |

Logout used to be `GET`. It's `POST` now, so a link or `<img>` on another site can't log people out; a `GET` to those paths returns `404`.

### Food — `routes/food.routes.js`

| Method | Path | Access | Body / query | Success response |
| --- | --- | --- | --- | --- |
| GET | `/api/food` | User or partner | `?limit=10&cursor=<id>` | `200 { foodItems: Food[], nextCursor }`, newest first. `limit` defaults to 10, max 20. Each dish has `isLiked` and `isSaved` for the current customer (always `false` for partners). |
| POST | `/api/food` | Partner, `limits.upload` | multipart: `video` (MP4, WebM, or MOV, max 50 MB), `name` (max 100), `description` (max 1000) | `201 { food }` |
| PATCH | `/api/food/:foodId` | Owning partner | `{ name?, description? }` | `200 { food }` |
| DELETE | `/api/food/:foodId` | Owning partner | — | `200 { message }`. Also deletes the dish's likes, saves, comments, and ImageKit file. |
| POST | `/api/food/like` | User, `limits.reaction` | `{ foodId }` | `201 { liked: true, likeCount }` or `200 { liked: false, likeCount }` |
| POST | `/api/food/save` | User, `limits.reaction` | `{ foodId }` | `201 { saved: true, savesCount }` or `200 { saved: false, savesCount }` |
| GET | `/api/food/save` | User | — | `200 { savedFoods: [{ food }] }`, most recently saved first, each `food` with `isLiked`/`isSaved` |
| GET | `/api/food/:foodId/comments` | User or partner | `?limit=20&before=<id>` | `200 { comments: Comment[], nextCursor }`, newest first. `limit` defaults to 20, max 50. |
| POST | `/api/food/:foodId/comments` | User, or the partner who owns the dish; `limits.comment` | `{ text }` | `201 { comment, commentsCount }` |
| DELETE | `/api/food/comments/:commentId` | The comment's author, or the partner who owns the dish | — | `200 { commentsCount }` |

Like and save responses return the **new absolute count** rather than "added" or "removed", so the frontend just displays what the server says and can't drift.

A comment is returned in one shape whoever wrote it:

```json
{
  "_id": "665f…",
  "text": "Looks amazing",
  "createdAt": "2026-12-09T10:00:00.000Z",
  "author": { "type": "user", "_id": "665a…", "name": "Asha Rao" }
}
```

`author.type` is `"user"` for customers and `"food-partner"` for store replies; `name` is the customer's full name or the business name.

### Food partner — `routes/food-partner.routes.js`

| Method | Path | Access | Success response |
| --- | --- | --- | --- |
| GET | `/api/food-partner/:id` | User or partner | `200 { foodPartner: { ...partner (no password), foodItems: Food[] } }` |

### Health

| Method | Path | Response |
| --- | --- | --- |
| GET | `/api/health` | `200 { status: "ok" }` |

### Error responses

Every error is JSON in the form `{ "message": "..." }`:

| Status | Meaning | Example |
| --- | --- | --- |
| 400 | Bad input | `"A valid foodId is required"`, `"Comment can't be empty"`, `"Password must be at least 8 characters"`, `"Please choose an MP4, WebM, or MOV video."` |
| 401 | Not logged in / invalid or expired token | `"Please login first"` |
| 403 | Logged in with the wrong role, or not the owner | `"Please login as a user"`, `"You can only change your own dishes"`, `"Food partners can only reply on their own dishes"` |
| 404 | Not found | `"Food not found"`, `"Route not found"` |
| 409 | Duplicate record | `"Already exists"` |
| 413 | Upload too large | `"Video is too large. The limit is 50 MB."` |
| 429 | Rate limit hit | `"Too many login attempts. Please wait a few minutes and try again."` (plus a `Retry-After` header) |
| 500 | Unexpected server error | `"Something went wrong. Please try again."` |

---

## 11. Controllers

Controllers hold the business logic. Each one receives `(req, res)` after the middleware has run.

### 11.1 `auth.controller.js`

- **`registerUser`**: trims the inputs and checks that `fullName`, `email`, and `password` are present. It then checks the email format and the password rules (section 8.1), rejects duplicate emails, hashes the password with `bcrypt.hash(password, 10)` (10 salt rounds), creates the user, calls `issueSession`, and returns the user without the password.
- **`loginUser`**: finds the user by email and compares the password with `bcrypt.compare`. It returns the same generic `"Invalid email or password"` whether the email or the password is wrong, so attackers can't learn which emails are registered.
- **`registerFoodPartner`** and **`loginFoodPartner`**: the same flow for the `foodpartners` collection. Registration requires all six fields.
- **`logoutUser`** and **`logoutFoodPartner`**: call `clearSession`.
- **`getMe`**: see [section 8.3](#83-get-apiauthme).

### 11.2 `food.controller.js`

Shared helpers:

- **`findFoodOrReject(foodId, res)`**: checks that `foodId` is a valid ObjectId (400 if not) and loads the dish (404 if missing). It returns the dish, or `null` after it has already sent the error response.
- **`findOwnedFoodOrReject(req, res)`**: the same for `req.params.foodId`, plus a `403 "You can only change your own dishes"` if the dish belongs to another partner.
- **`dishDetailsProblem({ name, description })`**: name required (on create) and at most 100 characters; description at most 1000.
- **`withViewerFlags(foods, user)`**: for a customer, runs **two** queries in total, one on `likes` and one on `saves`, each `{ user, food: { $in: ids } }`, and adds `isLiked`/`isSaved` to each dish. It doesn't query once per dish. Partners and empty lists get `false` without any query.

Handlers:

- **`createFood`**: requires a video (`req.file`, already type- and size-checked by `uploadVideo`) and a valid name. It uploads the buffer to ImageKit with a random UUID file name and stores both the URL (`video`) and the ImageKit `fileId` (`videoFileId`).
- **`getFoodItems`**: cursor-paginated, newest first (see [Pagination by `_id`](#pagination-by-_id)). It uses `.lean()` because the documents are only serialized, which skips building full Mongoose documents.
- **`updateFood`**: owner only. Updates `name` and/or `description`; an empty body is `400 "Nothing to update"`.
- **`deleteFood`**: owner only. Deletes the dish's likes, saves, and comments, then the dish, then tries to delete the video from ImageKit. If ImageKit fails, the error is logged and the request still succeeds, because the dish is already gone and an orphaned file only costs storage.
- **`likeFood`** and **`saveFood`**: both call `toggleReaction`, which avoids the read-then-write race:
  1. `findOneAndDelete({ user, food })` atomically removes an existing like. If one was removed, the counter is decremented (never below 0) and the response is `200 { liked: false, likeCount }`.
  2. Otherwise it inserts one. If two taps race, the unique index makes the second insert fail with error `11000`; that's treated as "already liked" and returns the current count without incrementing again.
  3. A successful insert increments the counter and returns `201 { liked: true, likeCount }`.
- **`getSaveFood`**: the user's saves, newest first, with each dish populated and flagged. Saves whose dish was deleted are left out.

### 11.3 `comment.controller.js`

- **`serializeComment`**: turns a populated comment into the single `{ _id, text, createdAt, author }` shape shown in section 10, whether a customer or a store wrote it. If the author account no longer exists, `author` is `null` and the comment is left out of lists.
- **`getComments`**: validates the dish ID and checks the dish exists, then returns one page of comments, newest first, with `?before=` as the cursor. Both `user.fullName` and `foodPartner.name` are populated.
- **`addComment`**: requires `text` to be a non-empty string of at most 500 characters after trimming. Customers can comment on any dish. A partner can only comment on a dish they own (`403` otherwise), which is how stores reply to customers. It creates the comment with `user` **or** `foodPartner` set, increments `commentsCount`, and returns the comment and the new count.
- **`deleteComment`**: allowed for the comment's author (customer or store), or for the partner who owns the dish, so stores can moderate their own pages. Anyone else gets `403`. The count is decremented without going below zero.

### 11.4 `food-partner.controller.js`

- **`getFoodPartnerById`**: returns 404 for a malformed or unknown ID. Otherwise it returns the partner (without the password) together with all of their dishes, newest first, as `foodItems`.

---

## 12. Video storage (ImageKit)

```mermaid
sequenceDiagram
    participant P as Partner's browser
    participant S as Express (createFood)
    participant M as Multer (memory)
    participant I as ImageKit
    participant D as MongoDB

    P->>S: POST /api/food (multipart: video, name, description)
    S->>M: uploadVideo = upload.single("video")
    alt not MP4/WebM/MOV, or over 50 MB
        M-->>P: 400 or 413, nothing uploaded
    end
    M-->>S: req.file.buffer (file in RAM)
    S->>I: imagekit.upload(buffer, fileName = uuid)
    I-->>S: url and fileId
    S->>D: foods.create(name, description, video url, videoFileId, foodPartner)
    S-->>P: 201 with the new food
    Note over P,I: Later, every viewer's video element streams straight from ImageKit
```

- **`services/storage.service.js`** creates one ImageKit client from `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, and `IMAGEKIT_URL_ENDPOINT`, and exposes `uploadFile(buffer, fileName)`, which returns `{ url, fileId }`, and `deleteFile(fileId)`.
- **`middlewares/upload.middleware.js`** configures Multer with memory storage, `limits: { fileSize: 50 MB, files: 1 }`, and a `fileFilter` that only accepts `video/mp4`, `video/webm`, and `video/quicktime` (MOV). Multer stops reading as soon as a file passes 50 MB, so an oversized upload can't fill the server's memory. The file field is named `video`; it used to be `mama`.
- Nothing is written to Render's disk, which is temporary anyway: Render wipes it on every deploy.
- **The private key never reaches the browser.** Only the backend talks to ImageKit's upload API.

---

## 13. Error handling and validation

There are three layers of protection:

1. **Validation in controllers.** Each controller checks its inputs before using them: required fields, ObjectId format, text length, and whether the referenced documents exist. Bad input gets a specific `400` or `404` message.
2. **Middleware guarantees.** Controllers behind auth middleware can rely on `req.user` or `req.foodPartner` being a real account, never `null`.
3. **Global error handler (in `app.js`).** Anything still thrown is turned into JSON, checked in this order:
   - Multer `LIMIT_FILE_SIZE` → `413 "Video is too large. The limit is 50 MB."`
   - Any other `MulterError` (for example the wrong field name, or two files) → `400`
   - Malformed JSON body (`entity.parse.failed`) → `400 "Request body is not valid JSON"`
   - Mongoose `CastError` (malformed ID) → `400 "Invalid id"`
   - Mongoose `ValidationError` → `400` with the validation message
   - Duplicate key (`code 11000`) → `409 "Already exists"`
   - An error carrying a 4xx `status`, such as the upload filter's wrong-type error → that status and its message
   - Anything else → logged with `console.error` (visible in Render's logs) and answered with `500 "Something went wrong. Please try again."`

Internal error details are logged but never sent to the browser.

---

# Part 3 — Frontend in depth

## 14. Frontend startup and routing

```text
index.html          <div id="root">  +  <script src="/src/main.jsx">
   └─ main.jsx      createRoot(#root).render(<App />)
       └─ App.jsx   imports App.css (reset), theme.css, ui.css
           └─ AppRoutes.jsx
               └─ <BrowserRouter>
                   └─ <AuthProvider>        (session available everywhere)
                       └─ <Routes> ... pages
```

### Routes (`src/routes/AppRoutes.jsx`)

| Path | Page | Who it's for |
| --- | --- | --- |
| `/` | `Home` | Everyone. Logged out sees the welcome screen; logged in sees the feed. |
| `/saved` | `Saved` | Customers (others see a login prompt) |
| `/create-food` | `CreateFood` | Food partners (others see a partner login prompt) |
| `/food-partner/:id` | `Profile` | Any logged-in account |
| `/register` | `ChooseRegister` | Pick customer or partner sign-up |
| `/user/register`, `/user/login` | Customer auth | Public |
| `/food-partner/register`, `/food-partner/login` | Partner auth | Public |
| `*` | `NotFound` (inline in `AppRoutes.jsx`) | Unknown URLs |

`AuthProvider` sits **inside** `BrowserRouter`, so anything that uses the session can also use navigation hooks like `useNavigate`.

---

## 15. Session state (AuthContext)

`src/context/AuthContext.jsx` is the single source of truth for "who is logged in".

```mermaid
stateDiagram-v2
    [*] --> Loading: app starts
    Loading --> LoggedOut: me returns 401
    Loading --> User: me returns role user
    Loading --> Partner: me returns role food-partner
    LoggedOut --> User: login or register, then refresh
    LoggedOut --> Partner: login or register, then refresh
    User --> LoggedOut: logout
    Partner --> LoggedOut: logout
    User --> LoggedOut: action gets 401 or 403, then refresh
```

**What it stores:** `{ role, account }` and a `loading` flag.

**What it provides through `useAuth()`:**

| Value | Meaning |
| --- | --- |
| `loading` | `true` until the first `/api/auth/me` call finishes. Pages wait for it so they don't flash the wrong screen. |
| `role` | `"user"`, `"food-partner"`, or `null` |
| `account` | The account document (no password) |
| `isUser`, `isFoodPartner`, `isLoggedIn` | Convenience booleans |
| `refresh()` | Re-asks the server who's logged in. Called after login or register, and when an action fails with 401 or 403. |
| `logout()` | `POST`s to the role's logout endpoint, then clears local state |

It also exports two helpers:

- **`getErrorMessage(error, fallback)`** pulls `response.data.message` out of an Axios error. That's how the server's messages ("Invalid email or password", "Comment can't be empty") end up shown in the UI.
- **`passwordProblem(password)`** applies the same password rule as the server, so the register forms can explain it before submitting.

The frontend never reads the JWT itself. It can't decode or trust the cookie; it only asks the server.

---

## 16. Layout and navigation components

### `TopBar.jsx`

The header bar, with two variants:

- **`overlay`**: transparent with a dark gradient, floating over the video feed (Home and Saved).
- **`solid`**: a sticky, opaque bar for regular pages (Profile, Create Food, prompts, 404).

Its contents depend on the role:

| Logged out | Customer | Food partner |
| --- | --- | --- |
| Links: Home, For partners. Buttons: Log in, Sign up | Links: Home, Saved. "Hi, first name", Log out | Links: Home, Upload, My store. "Hi, business name", Log out |

The center links only show at 768 px and wider. On phones, the bottom bar handles navigation.

### `BottomNav.jsx`

A fixed tab bar on phones (hidden at 768 px and wider). Tabs depend on the role:

- Logged out: **Home · Log in · Sign up**
- Customer: **Home · Saved**
- Food partner: **Home · Upload · My store**

It uses `NavLink`, so the current tab is highlighted with an accent bar.

### `SignInPrompt.jsx`

A full page with a title, message, **Log in**, **Create account**, and **Back to home**. Its `role` prop decides whether the buttons go to the customer or partner forms. It's used by Saved, Create Food, and Profile when the current account can't use the page.

### `AuthLayout.jsx`

The shared card used by all login and register screens. It provides a "Back to home" link, the title and subtitle, and the form in a centered card.

### `EditDishDialog.jsx`

The modal a partner uses to rename a dish or change its description (see the Profile page in section 19). Its styles (`.dialog-*`) live in `profile.css`.

### `icons.jsx`

Small inline SVG icon components (Home, Bookmark, Heart, Comment, Plus, User, Store, Login, Logout, ArrowLeft), so icons look the same everywhere and need no extra network requests.

---

## 17. The video feed (ReelFeed)

`src/components/ReelFeed.jsx` is the core UI, shared by **Home** and **Saved**.

### Props

| Prop | Purpose |
| --- | --- |
| `items` | Dishes to show |
| `onLike(item)` | If provided, shows the like button. Home and Saved pass it only for customers. |
| `onSave(item)` | If provided, shows the save button |
| `onEndReached()`, `hasMore` | Infinite scroll. When a video within the last two becomes visible and `hasMore` is true, `onEndReached` is called to load the next page. |
| `emptyMessage`, `emptyAction` | What to show when there are no items (text plus an optional button) |

Because the like and save buttons are hidden when their handlers aren't passed, food partners and logged-out visitors never see buttons that would fail.

### How it works

- **Full-screen snapping.** `.reels-feed` scrolls vertically with `scroll-snap-type: y mandatory`, and each `.reel` is `100dvh` tall with `scroll-snap-align: start`. Every swipe lands exactly on one video.
- **Autoplay only the visible video.** An `IntersectionObserver` watches every `<video>`. When at least 60% of a video is on screen it plays, and otherwise it pauses. Only one video plays at a time, which saves battery and data.
- **Muted by default.** Browsers block autoplay with sound, so videos start muted. The sound button flips a shared `muted` state that applies to every video in the feed.
- **Tap to pause.** Clicking or tapping a video toggles play and pause.
- **Overlay.** A gradient keeps the text readable. The bottom-left shows the dish name, a two-line description, and **Visit store**. The right side has the action column: like, save, comments, and sound.
- **Liked and saved state.** When a dish's `isLiked` or `isSaved` is true, the button gets `is-liked` (rose) or `is-saved` (yellow), a filled icon, and `aria-pressed="true"`, so screen readers announce it as a pressed toggle.
- **Loading more.** The same `IntersectionObserver` reads each video's `data-index`. Reaching index `items.length - 2` calls `onEndReached`, so the next page usually arrives before the user gets to the end. The latest `onEndReached` and `hasMore` are kept in a ref, so the observer doesn't have to be recreated when they change.
- **Comment counts.** `commentCounts` holds counts updated by the comments panel, keyed by dish ID. The displayed count is `commentCounts[id] ?? item.commentsCount`, so it updates right away without reloading the feed.

---

## 18. Comments panel (CommentsSheet)

`src/components/CommentsSheet.jsx` opens when the comment button on a video is pressed.

- **Loading:** on open it calls `GET /api/food/:id/comments?limit=20`. A `cancelled` flag stops a late response from updating a panel that's already closed.
- **Older comments:** if the response has a `nextCursor`, a **Load older comments** button at the bottom fetches the next page with `?before=<nextCursor>` and appends it (skipping any IDs already shown).
- **Posting:** customers, and the partner who owns this dish (`food.foodPartner === account._id`), get a textarea with a 500-character limit. For the owner the placeholder is "Reply as your store…". **Enter** posts and **Shift+Enter** adds a new line. A "characters left" counter appears in the last 50 characters. The new comment is added to the top of the list, and `onCountChange(foodId, count)` updates the count on the video.
- **Store replies** have an orange avatar and a **Store** badge next to the name.
- **Deleting:** your own comments show **Delete**. The dish owner also sees **Remove** on everyone's comments. Ownership is worked out from `comment.author.type` and `comment.author._id`, and the server checks it again.
- **Other partners** see the comments with the note "Partners can reply only on their own dishes."
- **Closing:** the X button, a click on the dark backdrop, or **Escape**.
- **Accessibility:** `role="dialog"` with `aria-modal`, a labelled title, and focus moved to the input (or the close button) on open.
- **Layout:** a bottom sheet on phones (75% of the screen height, with rounded top corners and a drag-handle look), and a full-height side panel on the right from 768 px.

---

## 19. Pages

### `pages/general/Home.jsx`

1. While the session is loading, it shows "Loading…".
2. **Logged out:** it shows the **welcome screen**: a hero headline plus two cards, "I'm hungry" (Create account / Log in) and "I run a food business" (Register as partner / Partner login).
3. **Logged in:** it fetches the first page, `GET /api/food?limit=10`, and renders `ReelFeed`. It keeps `nextCursor` and passes `loadMore` as `onEndReached`. `loadMore` fetches `?cursor=<nextCursor>` and appends the results; a ref guards against two loads running at once, and duplicate IDs are skipped. The feed reloads if a different account logs in, so the liked and saved flags always belong to the current user.
   - Customers get like and save handlers. Each one calls the toggle endpoint and copies `liked`/`likeCount` (or `saved`/`savesCount`) from the response onto the dish.
   - If like or save fails with 401 or 403 (for example an expired session), it calls `refresh()`, which sends the user back to the welcome screen.
   - A partner with an empty feed sees **Upload your first video**.

### `pages/general/Saved.jsx`

Customers only. It fetches `GET /api/food/save` and shows each saved dish, which already carries `isLiked`/`isSaved`. Un-saving **removes the video from the list** once the server confirms `saved: false`. When the list is empty it shows **Browse videos**.

### `pages/food-partner/Profile.jsx`

The store page at `/food-partner/:id`:

- A header with an initials avatar, business name, address, and contact name with a tap-to-call phone link.
- **Stats** worked out from the dishes: number of videos, total likes, total saves.
- **Upload video** button, only when the logged-in partner is viewing their own store (`account._id === id`).
- **Video grid**: 3 columns on phones, 4 on tablets, 5 on desktop, newest first. Videos preview on mouse hover (only for an actual mouse, `pointerType === 'mouse'`) or on tap.
- **Owner controls**: on their own store, each tile has **Edit** and **Delete** buttons.
  - **Edit** opens `EditDishDialog`, a modal with the name and description. It sends `PATCH /api/food/:id`, and the tile updates from the response. Escape or a backdrop click closes it.
  - **Delete** asks for confirmation (it warns that likes, saves, and comments go too), sends `DELETE /api/food/:id`, and removes the tile. Failures show an inline alert above the grid.
- Loading, error ("Store unavailable"), and "No videos yet" states.

### `pages/food-partner/CreateFood.jsx`

Partners only. The upload form has:

- A drag-and-drop or tap-to-pick video area. MP4, WebM, and MOV up to 50 MB are accepted; anything else is rejected in the browser with a clear message before any upload starts, and the server checks again. There's a file chip with name, size, Change, and Remove, and an inline preview using `URL.createObjectURL`. The temporary URL is released when the file changes or the page closes.
- Name (required) and description fields.
- Submit sends `FormData` with `video`, `name`, and `description`. While uploading, the button shows **Uploading…**. Errors show inline. On success it goes to the partner's store page.

### `pages/auth/*`

`UserLogin`, `UserRegister`, `FoodPartnerLogin`, `FoodPartnerRegister`, and `ChooseRegister` all use `AuthLayout`. Each form:

1. Checks required fields in the browser first (instant feedback). The register forms also run `passwordProblem` and show the rule under the password field: "At least 8 characters, with a letter and a number."
2. Disables the submit button and shows "Signing in…" or "Creating account…".
3. Shows the server's error message on failure.
4. On success, calls `refresh()` so the navigation updates right away, then redirects: customers go to `/`, partners go to `/create-food`.
5. Links to the other forms (customer ↔ partner, login ↔ register).

---

## 20. Styling and responsive design

### Organisation

| File | Scope |
| --- | --- |
| `App.css` | CSS reset (margins, `box-sizing`) |
| `styles/theme.css` | Design tokens as CSS variables: colors, spacing, radii, shadows, font stack. Dark mode through `prefers-color-scheme: dark`. |
| `styles/ui.css` | Shared pieces: `.btn` variants, `.page-shell`, `.notice`, `.form-alert`, `.back-link`, `.visually-hidden`, and layout variables `--top-bar-h` and `--bottom-nav-h` |
| `styles/top-bar.css`, `bottom-nav.css` | Navigation |
| `styles/reels.css` | Feed |
| `styles/comments.css` | Comments panel |
| `styles/home.css` | Welcome screen |
| `styles/profile.css`, `create-food.css`, `auth-shared.css` | Their pages |

Each component imports its own CSS file. Vite bundles all CSS into one file for production.

### Dark mode

The colors in `theme.css` switch automatically when the device is in dark mode. The feed, welcome screen, and navigation bars use a dark design regardless, because video looks best on black.

### Breakpoints

The design is **mobile-first**: base styles target phones, and `min-width` media queries add layout for larger screens.

| Width | What changes |
| --- | --- |
| ≤ 360–380 px | Smaller action buttons; the brand text in the top bar hides, leaving just the logo |
| ≤ 480 px | Auth and upload cards get tighter padding; form buttons stack full-width |
| ≥ 560 px | "Hi, name" greeting appears in the top bar |
| ≥ 640 px | Welcome cards sit side by side; store header goes horizontal; grid gets 4 columns |
| **≥ 768 px** | **Main switch:** bottom bar hides and the top bar shows links; the feed becomes a centred phone-shaped column (`max-width: min(480px, 100dvh × 9/16)`); comments become a right side panel |
| ≥ 1024 px | Store grid gets 5 columns |

### Mobile details

- `100dvh` (dynamic viewport height) instead of `100vh`, so mobile browser toolbars don't cut off content.
- `env(safe-area-inset-*)` padding, plus `viewport-fit=cover` in `index.html`, so content clears notches and the iPhone home indicator.
- Pages that have the fixed bottom bar get matching bottom padding (`.page-shell`), so content isn't hidden behind it.

---

# Part 4 — How it fits together

## 21. End-to-end request flows

### 21.1 Opening the app

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant D as MongoDB

    B->>S: GET /
    S-->>B: index.html (+ JS, CSS)
    B->>B: React starts, AuthProvider mounts
    B->>S: GET /api/auth/me (cookie if any)
    alt no cookie / invalid
        S-->>B: 401
        B->>B: Home shows welcome screen
    else valid cookie
        S->>D: find account by id
        S-->>B: 200 with role and account
        B->>S: GET /api/food?limit=10
        S->>D: foods.find().sort(_id desc).limit(11)
        S->>D: likes and saves for these 10 dishes
        S-->>B: 200 with foodItems and nextCursor
        B->>B: ReelFeed renders; first visible video autoplays from ImageKit
        B->>S: near the end: GET /api/food?limit=10&cursor=...
    end
```

### 21.2 Logging in

1. The user submits the form on `/user/login`.
2. `POST /api/auth/user/login` sends `{ email, password }`.
3. `limits.auth` counts the attempt. The server finds the user, runs `bcrypt.compare`, signs a 7-day JWT, and sends `Set-Cookie: token=...; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax` (plus `Secure` in production) with `200`.
4. The frontend calls `refresh()`, which calls `GET /api/auth/me` and gets `{ role: "user" }`.
5. The frontend navigates to `/`. The top bar and bottom bar now show customer options, and the feed loads.

### 21.3 Liking a video

1. The customer taps ♥, and `Home.likeVideo(item)` runs.
2. It sends `POST /api/food/like` with `{ foodId }` and the cookie.
3. `authUserMiddleware` confirms the account is a customer and sets `req.user`. `limits.reaction` counts the request.
4. `likeFood` validates the dish, then toggles:
   - Existing like: `findOneAndDelete` removes it, `$inc likeCount −1` runs (not below 0), and the response is `200 { liked: false, likeCount }`.
   - No existing like: it inserts one, runs `$inc likeCount +1`, and responds `201 { liked: true, likeCount }`. If a parallel tap already inserted it, the unique index rejects the duplicate and the current count is returned unchanged.
5. The frontend sets `isLiked` and `likeCount` from the response, and the heart fills in.

Saving follows the same flow.

### 21.4 Uploading a dish

See the sequence diagram in [section 12](#12-video-storage-imagekit). On success, the partner is taken to their store page, and the new video also shows up in everyone's feed.

### 21.5 Commenting

1. The customer taps the comment button. `CommentsSheet` opens and calls `GET /api/food/:id/comments?limit=20`.
2. The customer types and presses Enter, which sends `POST /api/food/:id/comments` with `{ text }`.
3. `limits.comment` counts the request. The server validates the text, creates the comment, increments `commentsCount`, and returns `{ comment, commentsCount }`.
4. The panel adds the comment to the top of the list, and the count under the button updates.
5. When the store owner opens the same panel, they can reply (shown with a **Store** badge) or remove comments. Another partner opening it gets a 403 if they try to post, and the UI doesn't offer them an input box.

---

## 22. Local development vs production

| | Local development | Production (Render) |
| --- | --- | --- |
| Processes | Two: backend `node --watch server.js` on `:3000`, Vite dev server on `:5173` | One: `node server.js` on Render's `PORT` |
| Frontend served by | Vite (hot reload, unbundled modules) | Express from `frontend/dist` (bundled, minified) |
| How `/api` calls reach the backend | Vite proxy forwards `localhost:5173/api/*` to `localhost:3000` (`vite.config.js`) | Same origin, so Express handles them directly |
| Environment variables | `backend/.env` loaded by `dotenv` | Render's Environment settings |
| Database | Atlas (same or a separate dev database) | Atlas |

Because the frontend always calls **relative** URLs (`/api/food`, never `http://localhost:3000/...`), the same code works in both setups with no configuration.

Run locally:

```powershell
npm install --prefix backend
npm install --prefix frontend
npm run dev:backend      # terminal 1
npm run dev:frontend     # terminal 2 -> http://localhost:5173
npm test --prefix backend   # backend tests, no database needed
```

---

## 23. Build and deployment

Root `package.json`:

```json
"build": "npm install --prefix backend && npm install --prefix frontend --include=dev && npm run build --prefix frontend",
"start": "npm start --prefix backend"
```

```mermaid
flowchart LR
    PUSH["git push origin main"] --> GH[GitHub]
    GH -- auto-deploy --> BUILD["Render build:<br/>npm run build"]
    BUILD --> I1["install backend deps"]
    I1 --> I2["install frontend deps<br/>(incl. Vite)"]
    I2 --> VB["vite build -> frontend/dist"]
    VB --> START["npm start -> node server.js"]
    START --> HC{"GET /api/health<br/>= 200?"}
    HC -- yes --> LIVE["Live: traffic switches<br/>to the new version"]
    HC -- no --> FAIL["Deploy fails;<br/>previous version keeps running"]
```

`render.yaml` defines one free-plan Node web service in **Singapore** (the closest Render region to India). It sets the build and start commands, the health check path, Node 22, and the environment variables. `JWT_SECRET` is generated by Render, and the database and ImageKit secrets are entered in the dashboard, so they never live in git.

Every push to `main` triggers a new deploy. See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for the full walkthrough.

---

## 24. Configuration reference

| Variable | Required | Used in | Purpose |
| --- | :---: | --- | --- |
| `MONGODB_URI` | ✅ | `db/db.js` | Atlas connection string, including the database name |
| `JWT_SECRET` | ✅ | auth controller and middleware | Signs and verifies login tokens. Changing it logs everyone out. |
| `IMAGEKIT_PUBLIC_KEY` | ✅ | `storage.service.js` | ImageKit client |
| `IMAGEKIT_PRIVATE_KEY` | ✅ | `storage.service.js` | ImageKit uploads (server only) |
| `IMAGEKIT_URL_ENDPOINT` | ✅ | `storage.service.js` | Base URL for stored files, for example `https://ik.imagekit.io/foodview` |
| `PORT` | Set by Render | `server.js` | Port to listen on (default `3000`) |
| `CLIENT_URL` | Optional | `app.js` (CORS) | Only needed if the frontend is hosted on a different origin |
| `NODE_VERSION` | Render only | Render | Pins Node 22 |
| `NODE_ENV` | Render only | `utils/session.js`, Render | `production` turns on the cookie's `Secure` flag. Leave it unset locally, so the login cookie also works over plain `http://`. |

---

## 25. Automated tests

Run them with:

```powershell
npm test --prefix backend
```

That runs `node --test "test/*.test.js"` using Node's built-in test runner, so there's no test framework to install. The suite needs no MongoDB, ImageKit, or internet connection, and it finishes in a few seconds.

| File | Kind | What it covers |
| --- | --- | --- |
| `session.test.js` | Unit | Password and email rules; token expiry; cookie flags (`httpOnly`, `sameSite`, `maxAge`, and `secure` only in production); `clearSession` using matching options |
| `rate-limit.test.js` | Unit | Allows `max` requests then answers `429` with `Retry-After`; counts each IP separately; resets after the window |
| `models.test.js` | Unit (real Mongoose schemas) | Unique `{ user, food }` indexes on likes and saves; the exactly-one-author rule on comments; comment trimming and the 500-character cap; new food fields |
| `auth.api.test.js` | API | Register validation, cookie flags in the real `Set-Cookie` header, password hashing, duplicate accounts, generic login error, `/me`, `POST` logout, `GET` logout returning 404, bad tokens, malformed JSON, login rate limit |
| `food.api.test.js` | API | Feed pagination and cursor errors, `isLiked` per viewer, like/save toggles and the duplicate-key race, saved list, upload success/wrong type/old `mama` field/over 50 MB/customer rejected, edit and delete ownership, delete cascade (likes, saves, comments, ImageKit file), store page order |
| `comments.api.test.js` | API | Posting, validation, partner replies only on own dishes, `before` pagination, author vs dish-owner vs stranger deletion, comment rate limit |

**How the API tests work.** `test/support/server.js` swaps each Mongoose model and the ImageKit service for in-memory fakes (`test/support/fake-db.js`) by pre-filling Node's `require.cache`. Then it starts the **real** `app.js` on a random port and sends real HTTP requests with `fetch`. Everything between the socket and the database is the production code: routing, cookies, auth middleware, rate limits, Multer, controllers, and the error handler. Each test file runs in its own process, so every file starts with an empty database and fresh rate-limit counters.

---

## 26. Limitations: what was fixed, and what's left

### Fixed in this update

Everything listed as a limitation in the previous version of this document has been addressed:

| Previous limitation | Status | What changed |
| --- | :---: | --- |
| Login tokens never expired | ✅ Done | Tokens expire after 7 days; the cookie has a matching `maxAge` ([8.1](#81-how-login-works)) |
| Cookie had default options | ✅ Done | `httpOnly`, `sameSite: "lax"`, `path: "/"`, and `secure` in production ([8.1](#81-how-login-works)) |
| Logout used GET | ✅ Done | Both logout routes are `POST`; `GET` now returns 404 |
| No rate limiting | ✅ Done | Per-IP limits on all API calls, with stricter ones for auth, uploads, comments, and reactions ([8.4](#84-rate-limiting)) |
| No password rules | ✅ Done | At least 8 characters with a letter and a number, checked in the browser and on the server; email format is checked too |
| Feed loaded every dish, unsorted | ✅ Done | Newest first, 10 per page, cursor pagination, infinite scroll in `ReelFeed` |
| Uploads had no size limit | ✅ Done | 50 MB limit (`413` if exceeded), MP4/WebM/MOV only, checked by Multer before the controller runs and in the browser before uploading |
| No unique index on likes/saves | ✅ Done | Unique `{ user, food }` index, plus a toggle that handles the duplicate-key race without double counting |
| Feed didn't know what you'd liked or saved | ✅ Done | `isLiked`/`isSaved` on every dish; the buttons fill in and use `aria-pressed` |
| Comments capped at 100 | ✅ Done | Paginated with a **Load older comments** button |
| Partners couldn't reply to comments | ✅ Done | The owning partner can reply (shown with a **Store** badge) and remove comments on their dishes |
| Partners couldn't edit or delete dishes | ✅ Done | **Edit** and **Delete** on their store page; deleting also removes the dish's likes, saves, comments, and ImageKit file |
| No automated tests | ✅ Done | 41 backend tests ([section 25](#25-automated-tests)) |
| No profile photo upload | ❌ Not done | Still an initials avatar. Moved to the list below. |
| No search or filtering | ❌ Not done | Moved to the list below. |

### Current limitations

These are what's left, roughly in order of importance. Some of them come from the changes above.

#### Before or right after the next deploy

- **Existing duplicate likes or saves would block the new unique index.** Mongoose builds indexes when the server starts. If the database already holds two likes for the same user and dish (possible under the old code), MongoDB refuses to build the index and logs an error, and duplicates stay possible. *Action:* after deploying, check the index exists in Atlas (**Collections → likes → Indexes**). If it's missing, delete the duplicates and restart the service.
- **Videos uploaded before this update have no `videoFileId`.** Deleting one of those dishes removes it from the app but leaves the file in ImageKit. *Improvement:* delete those files by hand in the ImageKit media library, or write a one-off script that looks files up by URL.

#### Security

- **Sessions can't be revoked early.** Logout deletes the cookie in that browser, but a copied token keeps working until it expires (up to 7 days). There's also no "log out everywhere". *Improvement:* store a `tokenVersion` on each account, include it in the token, and increment it to revoke all sessions.
- **No sliding sessions.** Everyone is logged out 7 days after logging in, even if they use the app daily. *Improvement:* reissue the token from `/api/auth/me` when it's more than halfway through its life.
- **Rate limits live in memory.** Counts reset whenever the service restarts or redeploys, which on the free plan includes waking from sleep. They also wouldn't be shared if the service ran on several instances. *Improvement:* a shared store such as Redis, once there's more than one instance.
- **Rate limits are per IP.** People behind one office or college network share an address, so 20 login attempts per 15 minutes is shared between them. And if a CDN or a second proxy is put in front of Render, `trust proxy` must be raised or every visitor will look like the same IP.
- **The upload type check trusts the browser.** Multer checks the `Content-Type` the client declares, not the file's actual bytes, so a renamed non-video file would be accepted and stored (browsers just won't play it). *Improvement:* inspect the first bytes of the file (the MP4/WebM signatures) before uploading to ImageKit.
- **Emails are case-sensitive.** `Asha@x.com` and `asha@x.com` are separate accounts, and logging in needs the same capitalisation used at signup. *Improvement:* lowercase emails when saving and when looking them up, after merging any existing duplicates.
- **No password reset or email verification.** A forgotten password means a new account, and nothing proves an email address belongs to the person who signed up.
- **No CSRF token.** `SameSite=Lax` stops other sites from sending the cookie on POST, PATCH, and DELETE requests in current browsers, which covers the main risk, but there's no second layer for very old browsers.

#### Data and performance

- **Uploads still pass through the server's memory.** Each upload is held in RAM (up to 50 MB) while it's forwarded to ImageKit. Several partners uploading at once could approach the free plan's 512 MB. *Improvement:* signed direct uploads from the browser to ImageKit, so video bytes never touch the server.
- **The saved list and store pages aren't paginated.** `GET /api/food/save` and `GET /api/food-partner/:id` return everything. That's fine for dozens of items but slow for hundreds. *Improvement:* reuse the cursor pattern from the feed.
- **The feed keeps every loaded video in the page.** After a long scroll there are many `<video>` elements in memory. *Improvement:* render only the few videos around the current one (virtualization).
- **The feed is strictly newest first.** There's no ranking or personalisation, and videos uploaded after the feed opens don't appear until it's reloaded.
- **Counters can drift after a crash.** Creating or deleting a like and updating `likeCount` are two separate writes, without a transaction. If the server stops between them, the counter is off by one. *Improvement:* a periodic job that recounts from the `likes`, `saves`, and `comments` collections.
- **Deleting a dish isn't atomic.** It removes the likes, saves, and comments first, then the dish. If it fails halfway, some of those may already be gone while the dish remains. Trying the delete again finishes it.

#### Features

- Store replies aren't threaded: a reply is a normal comment with a badge, not attached to the comment it answers. Comments can't be edited, and customers can't report them.
- A dish's video can't be replaced; only the name and description can be edited.
- Store pages have no profile photo upload; an initials avatar is used instead.
- There's no search or filtering by location or cuisine.

#### Testing

- **The API tests use an in-memory stand-in for MongoDB.** They prove the routes, middleware, and controllers behave correctly, but not real MongoDB behaviour like index builds or query performance. *Improvement:* run the same tests against `mongodb-memory-server` or a test Atlas database.
- **There are no frontend tests.** The React pages are checked by the linter and the production build, not by automated UI tests. *Improvement:* component tests with Vitest and React Testing Library, or a few end-to-end tests with Playwright.
- **The tests don't run automatically yet.** Nothing runs `npm test` before Render deploys. *Improvement:* a GitHub Actions workflow, with Render set to deploy only after the checks pass.
- **The password rule is in two places.** `passwordProblem` exists in both `backend/src/utils/session.js` and `frontend/src/context/AuthContext.jsx`. If one changes, the other must change too, or the browser and server will disagree.
