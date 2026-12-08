# Food View — Architecture

This document explains how Food View is built, from the big picture down to individual files and functions. It's written for someone joining the project who wants to understand how a request moves through the system, where each piece of logic lives, and why it's structured the way it is.

For deployment steps, see [`DEPLOYMENT.md`](./DEPLOYMENT.md).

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
25. [Known limitations and future improvements](#25-known-limitations-and-future-improvements)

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
├── .gitignore                # Ignores .env, node_modules, dist
│
├── backend/
│   ├── package.json          # Backend dependencies; "start": "node server.js"
│   ├── .env.example          # Required environment variables
│   ├── server.js             # Entry point: load env, connect DB, listen on PORT
│   └── src/
│       ├── app.js            # Express app: middleware, routes, static, errors
│       ├── db/
│       │   └── db.js         # MongoDB connection
│       ├── middlewares/
│       │   └── auth.middleware.js   # Cookie/JWT checks per role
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
│           └── storage.service.js   # ImageKit upload wrapper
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
| Post / delete own comments | ❌ | ✅ | ❌ |
| View a store page | ❌ | ✅ | ✅ |
| Upload dish videos | ❌ | ❌ | ✅ |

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
    HEALTH -- no --> ROUTES{"/api/auth, /api/food,<br/>/api/food-partner?"}
    ROUTES -- match --> HANDLER["route middleware + controller"]
    ROUTES -- no --> STATIC{"file in frontend/dist?"}
    STATIC -- yes --> FILE["serve JS/CSS/asset"]
    STATIC -- no --> SPA{"path starts with /api?"}
    SPA -- no --> INDEX["send index.html<br/>(React Router takes over)"]
    SPA -- yes --> NF["404 Route not found (JSON)"]
    HANDLER -. "thrown error" .-> ERR["error handler<br/>JSON 400/500"]
```

Each layer in detail:

1. **`cors({ origin: CLIENT_URL || 'http://localhost:5173', credentials: true })`**
   Only matters when the frontend runs on a different origin, which is the case for the Vite dev server if you call the API directly. In production the site and API share an origin, so the browser doesn't apply CORS checks.

2. **`cookieParser()`** parses the `Cookie` header into `req.cookies`. The login token is read from `req.cookies.token`.

3. **`express.json()`** parses JSON bodies into `req.body`. Under Express 5, `req.body` is **`undefined`** when there's no parsable body, for example a multipart upload or an empty request. That's why controllers read it as `req.body ?? {}`.

4. **`GET /api/health`** returns `{"status":"ok"}`. Render calls it to decide whether a deploy is healthy.

5. **API routers** are mounted under three prefixes:
   - `/api/auth` → `routes/auth.routes.js`
   - `/api/food` → `routes/food.routes.js`
   - `/api/food-partner` → `routes/food-partner.routes.js`

6. **`express.static(frontend/dist)`** serves the built React files (`index.html`, `assets/index-*.js`, `assets/index-*.css`).

7. **SPA fallback: `app.get(/^(?!\/api).*/)`** sends `index.html` for any GET path that doesn't start with `/api`. This is what makes refreshing `/saved` or `/food-partner/123` work: the server returns the React app, and React Router renders the right page from the URL.

8. **`app.use('/api', ...)`** returns a JSON 404 for unknown API routes. Without it, Express would return an HTML error page.

9. **Error handler `(err, req, res, next)`** catches anything thrown in a route. Express 5 forwards rejected promises from `async` handlers here automatically. See [section 13](#13-error-handling-and-validation).

---

## 8. Authentication and middleware

### 8.1 How login works

Food View uses **stateless JWT authentication stored in a cookie**:

1. On register or login, the server checks the credentials. It then creates a token with `jwt.sign({ id: account._id }, JWT_SECRET)`.
2. It sends the token in a cookie: `res.cookie("token", token)`.
3. The browser stores the cookie and sends it with every request to the same domain. Axios calls use `withCredentials: true`, which also covers the cross-origin dev setup.
4. Protected routes read `req.cookies.token` and verify the signature with `JWT_SECRET`. That proves the server issued the token and nobody changed it. The `id` inside is then used to load the account from MongoDB.
5. Logout clears the cookie with `res.clearCookie("token")`.

The token only contains the account's `id`, not its role. The role is worked out by **which collection the id is found in**: `users` means customer, and `foodpartners` means food partner.

### 8.2 The middleware (`src/middlewares/auth.middleware.js`)

| Function | Used for | Behaviour |
| --- | --- | --- |
| `verifyToken(req)` | Helper | Returns the decoded token, or `null` if the cookie is missing or the signature is invalid. Never throws. |
| `authUserMiddleware` | Customer-only routes (like, save, saved list, post/delete comment) | No cookie → `401 "Please login first"`. Bad token → `401 "Invalid token"`. ID not in `users` → `403 "Please login as a user"`. Otherwise sets `req.user` and continues. |
| `authFoodPartnerMiddleware` | Partner-only routes (upload) | Same checks against `foodpartners`. Sets `req.foodPartner`. Wrong role → `403 "Please login as a food partner"`. |
| `authAnyMiddleware` | Routes open to both roles (feed, store page, read comments) | Looks in `users` first, then `foodpartners`. Sets `req.user` **or** `req.foodPartner`. Not found in either → `401 "Account not found"`. |

The middleware always confirms that the account **exists** before calling `next()`. That guarantees controllers never receive a `null` account. The earlier `Cannot read properties of null (reading '_id')` crashes came from skipping this check.

### 8.3 `GET /api/auth/me`

The frontend needs to know who's logged in when the page loads. `getMe` in `auth.controller.js`:

1. Verifies the cookie. If it's missing or invalid, it returns `401`.
2. Looks the ID up in `users`. If found, it returns `{ role: "user", account }`.
3. Otherwise it looks in `foodpartners`. If found, it returns `{ role: "food-partner", account }`.
4. If the ID isn't in either collection (the account was deleted, or the database was swapped), it **clears the stale cookie** and returns `401`.

Passwords are always excluded with `.select('-password')`.

---

## 9. Data model

MongoDB stores six collections. Mongoose turns each model name into a lowercase plural collection name.

```mermaid
erDiagram
    USER ||--o{ LIKE : gives
    USER ||--o{ SAVE : makes
    USER ||--o{ COMMENT : writes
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
        string description
        ObjectId foodPartner
        number likeCount
        number savesCount
        number commentsCount
    }
    LIKE {
        ObjectId user
        ObjectId food
        date createdAt
    }
    SAVE {
        ObjectId user
        ObjectId food
        date createdAt
    }
    COMMENT {
        ObjectId user
        ObjectId food "indexed"
        string text "max 500"
        date createdAt
    }
```

| Model file | Collection | Notes |
| --- | --- | --- |
| `user.model.js` | `users` | Customers. `email` is unique. Has timestamps. |
| `foodpartner.model.js` | `foodpartners` | Businesses. All fields required. `email` is unique. |
| `food.model.js` | `foods` | One document per uploaded dish video. |
| `likes.model.js` | `likes` | One document per (user, food) like. |
| `save.model.js` | `saves` | One document per (user, food) save. |
| `comment.model.js` | `comments` | `text` is trimmed, required, and at most 500 characters. `food` is indexed so listing a dish's comments is fast. |

### Denormalized counters

`foods` keeps `likeCount`, `savesCount`, and `commentsCount` directly on each dish document. The source of truth is the `likes`, `saves`, and `comments` collections, but counting them on every feed load would be slow. Instead, the controllers adjust the counters with `$inc` whenever a like, save, or comment is added or removed. Deleting a comment uses `findOneAndUpdate({ commentsCount: { $gt: 0 } }, { $inc: -1 })`, so the counter can't go negative.

---

## 10. API reference

All endpoints are under `/api`. Request and response bodies are JSON, except the upload, which is `multipart/form-data`.

### Auth — `routes/auth.routes.js`

| Method | Path | Access | Body | Success response |
| --- | --- | --- | --- | --- |
| GET | `/api/auth/me` | Cookie (any) | — | `200 { role, account }` |
| POST | `/api/auth/user/register` | Public | `{ fullName, email, password }` | `201 { message, user }` + sets cookie |
| POST | `/api/auth/user/login` | Public | `{ email, password }` | `200 { message, user }` + sets cookie |
| GET | `/api/auth/user/logout` | Public | — | `200 { message }` + clears cookie |
| POST | `/api/auth/food-partner/register` | Public | `{ name, contactName, phone, email, password, address }` | `201 { message, foodPartner }` + sets cookie |
| POST | `/api/auth/food-partner/login` | Public | `{ email, password }` | `200 { message, foodPartner }` + sets cookie |
| GET | `/api/auth/food-partner/logout` | Public | — | `200 { message }` + clears cookie |

### Food — `routes/food.routes.js`

| Method | Path | Access | Body | Success response |
| --- | --- | --- | --- | --- |
| GET | `/api/food` | User or partner | — | `200 { foodItems: Food[] }` |
| POST | `/api/food` | Partner | multipart: `mama` (video file), `name`, `description` | `201 { food }` |
| POST | `/api/food/like` | User | `{ foodId }` | `201 { like }` if liked, `200 { message }` if unliked |
| POST | `/api/food/save` | User | `{ foodId }` | `201 { save }` if saved, `200 { message }` if unsaved |
| GET | `/api/food/save` | User | — | `200 { savedFoods: [{ food: Food, ... }] }` |
| GET | `/api/food/:foodId/comments` | User or partner | — | `200 { comments: Comment[] }` (newest first, max 100, `user.fullName` populated) |
| POST | `/api/food/:foodId/comments` | User | `{ text }` | `201 { comment, commentsCount }` |
| DELETE | `/api/food/comments/:commentId` | User (author only) | — | `200 { commentsCount }` |

The upload's file field is named **`mama`**, a name chosen when the project was first written. The frontend uses the same name in `formData.append("mama", videoFile)`.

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
| 400 | Bad input | `"A valid foodId is required"`, `"Comment can't be empty"` |
| 401 | Not logged in / invalid token | `"Please login first"` |
| 403 | Logged in with the wrong role, or not the owner | `"Please login as a user"`, `"You can only delete your own comments"` |
| 404 | Not found | `"Food not found"`, `"Route not found"` |
| 500 | Unexpected server error | `"Something went wrong. Please try again."` |

---

## 11. Controllers

Controllers hold the business logic. Each one receives `(req, res)` after the middleware has run.

### 11.1 `auth.controller.js`

- **`registerUser`**: validates that `fullName`, `email`, and `password` are present. It rejects duplicate emails, hashes the password with `bcrypt.hash(password, 10)` (10 salt rounds), creates the user, signs a JWT, sets the cookie, and returns the user without the password.
- **`loginUser`**: finds the user by email and compares the password with `bcrypt.compare`. It returns the same generic `"Invalid email or password"` whether the email or the password is wrong, so attackers can't learn which emails are registered.
- **`registerFoodPartner`** and **`loginFoodPartner`**: the same flow for the `foodpartners` collection. Registration requires all six fields.
- **`logoutUser`** and **`logoutFoodPartner`**: clear the cookie.
- **`getMe`**: see [section 8.3](#83-get-apiauthme).

### 11.2 `food.controller.js`

- **`findFoodOrReject(req, res)`**: a shared helper. It reads `foodId` from the body, checks that it's a valid ObjectId (400 if not), and loads the dish (404 if missing). It returns the dish, or `null` after it has already sent the error response.
- **`createFood`**: requires a video file (`req.file`) and a non-empty name. It uploads the file buffer to ImageKit with a random UUID file name, then creates the `food` document with the returned URL and `foodPartner: req.foodPartner._id`.
- **`getFoodItems`**: returns every dish (`foodModel.find({})`).
- **`likeFood`** and **`saveFood`**: toggle. If a like or save already exists for this user and dish, the controller deletes it and decrements the counter. Otherwise it creates one and increments the counter. The response tells the frontend which happened: the `like` or `save` key is only present when one was added.
- **`getSaveFood`**: returns the user's saves with the `food` field populated. Saves whose dish no longer exists are left out.

### 11.3 `comment.controller.js`

- **`getComments`**: validates the dish ID and checks that the dish exists. It returns the 100 newest comments with the author's `fullName` populated, and leaves out comments whose author account was deleted.
- **`addComment`**: requires `text` to be a non-empty string of at most 500 characters after trimming. It creates the comment, increments `commentsCount`, populates the author, and returns the comment along with the new count, so the frontend can update the number under the button.
- **`deleteComment`**: validates the ID, loads the comment, and checks ownership with `comment.user.equals(req.user._id)` (403 if it isn't yours). It then deletes the comment and decrements the count without letting it go below zero.

### 11.4 `food-partner.controller.js`

- **`getFoodPartnerById`**: returns 404 for a malformed or unknown ID. Otherwise it returns the partner (without the password) together with all of their dishes as `foodItems`.

---

## 12. Video storage (ImageKit)

```mermaid
sequenceDiagram
    participant P as Partner's browser
    participant S as Express (createFood)
    participant M as Multer (memory)
    participant I as ImageKit
    participant D as MongoDB

    P->>S: POST /api/food (multipart: mama=video, name, description)
    S->>M: upload.single("mama")
    M-->>S: req.file.buffer (whole file in RAM)
    S->>I: imagekit.upload(buffer, fileName = uuid)
    I-->>S: url = https://ik.imagekit.io/id/uuid
    S->>D: foods.create(name, description, video url, foodPartner)
    S-->>P: 201 with the new food
    Note over P,I: Later, every viewer's video element streams straight from ImageKit
```

- **`services/storage.service.js`** creates one ImageKit client from `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, and `IMAGEKIT_URL_ENDPOINT`, and exposes `uploadFile(buffer, fileName)`.
- **Multer memory storage** holds the uploaded file in RAM while it's forwarded to ImageKit. Nothing is written to Render's disk, which is temporary anyway: Render wipes it on every deploy.
- **The private key never reaches the browser.** Only the backend talks to ImageKit's upload API.

---

## 13. Error handling and validation

There are three layers of protection:

1. **Validation in controllers.** Each controller checks its inputs before using them: required fields, ObjectId format, text length, and whether the referenced documents exist. Bad input gets a specific `400` or `404` message.
2. **Middleware guarantees.** Controllers behind auth middleware can rely on `req.user` or `req.foodPartner` being a real account, never `null`.
3. **Global error handler (in `app.js`).** Anything still thrown is logged with `console.error`, which shows up in Render's logs, and turned into JSON:
   - Mongoose `CastError` (malformed ID) → `400 "Invalid id"`
   - Mongoose `ValidationError` → `400` with the validation message
   - Duplicate key (`code 11000`, for example a duplicate email) → `400 "Account already exists"`
   - Anything else → `500 "Something went wrong. Please try again."`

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
| `logout()` | Calls the role's logout endpoint, then clears local state |

It also exports **`getErrorMessage(error, fallback)`**, which pulls `response.data.message` out of an Axios error. That's how the server's messages ("Invalid email or password", "Comment can't be empty") end up shown in the UI.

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
| `emptyMessage`, `emptyAction` | What to show when there are no items (text plus an optional button) |

Because the like and save buttons are hidden when their handlers aren't passed, food partners and logged-out visitors never see buttons that would fail.

### How it works

- **Full-screen snapping.** `.reels-feed` scrolls vertically with `scroll-snap-type: y mandatory`, and each `.reel` is `100dvh` tall with `scroll-snap-align: start`. Every swipe lands exactly on one video.
- **Autoplay only the visible video.** An `IntersectionObserver` watches every `<video>`. When at least 60% of a video is on screen it plays, and otherwise it pauses. Only one video plays at a time, which saves battery and data.
- **Muted by default.** Browsers block autoplay with sound, so videos start muted. The sound button flips a shared `muted` state that applies to every video in the feed.
- **Tap to pause.** Clicking or tapping a video toggles play and pause.
- **Overlay.** A gradient keeps the text readable. The bottom-left shows the dish name, a two-line description, and **Visit store**. The right side has the action column: like, save, comments, and sound.
- **Comment counts.** `commentCounts` holds counts updated by the comments panel, keyed by dish ID. The displayed count is `commentCounts[id] ?? item.commentsCount`, so it updates right away without reloading the feed.

---

## 18. Comments panel (CommentsSheet)

`src/components/CommentsSheet.jsx` opens when the comment button on a video is pressed.

- **Loading:** on open it calls `GET /api/food/:id/comments`. A `cancelled` flag stops a late response from updating a panel that's already closed.
- **Posting (customers only):** a textarea with a 500-character limit. **Enter** posts and **Shift+Enter** adds a new line. A "characters left" counter appears in the last 50 characters. The new comment is added to the top of the list, and `onCountChange(foodId, count)` updates the count on the video.
- **Deleting:** your own comments show **Delete**. Ownership is checked by comparing `comment.user._id` with the logged-in `account._id`, and the server checks it again.
- **Food partners:** they see the comments but no input box, just "Only customers can comment" with a customer login link.
- **Closing:** the X button, a click on the dark backdrop, or **Escape**.
- **Accessibility:** `role="dialog"` with `aria-modal`, a labelled title, and focus moved to the input (or the close button) on open.
- **Layout:** a bottom sheet on phones (75% of the screen height, with rounded top corners and a drag-handle look), and a full-height side panel on the right from 768 px.

---

## 19. Pages

### `pages/general/Home.jsx`

1. While the session is loading, it shows "Loading…".
2. **Logged out:** it shows the **welcome screen**: a hero headline plus two cards, "I'm hungry" (Create account / Log in) and "I run a food business" (Register as partner / Partner login).
3. **Logged in:** it fetches `GET /api/food` and renders `ReelFeed`.
   - Customers get like and save handlers. Each handler calls the toggle endpoint and adjusts the count by +1 or −1 based on the response.
   - If like or save fails with 401 or 403 (for example an expired session), it calls `refresh()`, which sends the user back to the welcome screen.
   - A partner with an empty feed sees **Upload your first video**.

### `pages/general/Saved.jsx`

Customers only. It fetches `GET /api/food/save` and maps each save to its dish. Un-saving **removes the video from the list**. When the list is empty it shows **Browse videos**.

### `pages/food-partner/Profile.jsx`

The store page at `/food-partner/:id`:

- A header with an initials avatar, business name, address, and contact name with a tap-to-call phone link.
- **Stats** worked out from the dishes: number of videos, total likes, total saves.
- **Upload video** button, only when the logged-in partner is viewing their own store (`account._id === id`).
- **Video grid**: 3 columns on phones, 4 on tablets, 5 on desktop. Videos preview on mouse hover (only for an actual mouse, `pointerType === 'mouse'`) or on tap.
- Loading, error ("Store unavailable"), and "No videos yet" states.

### `pages/food-partner/CreateFood.jsx`

Partners only. The upload form has:

- A drag-and-drop or tap-to-pick video area (only `video/*` files are accepted), a file chip with name, size, Change, and Remove, and an inline preview using `URL.createObjectURL`. The temporary URL is released when the file changes or the page closes.
- Name (required) and description fields.
- Submit sends `FormData` with `mama`, `name`, and `description`. While uploading, the button shows **Uploading…**. Errors show inline. On success it goes to the partner's store page.

### `pages/auth/*`

`UserLogin`, `UserRegister`, `FoodPartnerLogin`, `FoodPartnerRegister`, and `ChooseRegister` all use `AuthLayout`. Each form:

1. Checks required fields in the browser first (instant feedback).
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
        B->>S: GET /api/food
        S->>D: foods.find()
        S-->>B: 200 with foodItems
        B->>B: ReelFeed renders; first visible video autoplays from ImageKit
    end
```

### 21.2 Logging in

1. The user submits the form on `/user/login`.
2. `POST /api/auth/user/login` sends `{ email, password }`.
3. The server finds the user, runs `bcrypt.compare`, signs the JWT, and sends `Set-Cookie: token=...` with `200`.
4. The frontend calls `refresh()`, which calls `GET /api/auth/me` and gets `{ role: "user" }`.
5. The frontend navigates to `/`. The top bar and bottom bar now show customer options, and the feed loads.

### 21.3 Liking a video

1. The customer taps ♥, and `Home.likeVideo(item)` runs.
2. It sends `POST /api/food/like` with `{ foodId }` and the cookie.
3. `authUserMiddleware` confirms the account is a customer and sets `req.user`.
4. `likeFood` validates the dish, then toggles:
   - No existing like: it creates one, runs `$inc likeCount +1`, and responds `201 { like }`.
   - Existing like: it deletes it, runs `$inc likeCount −1`, and responds `200`.
5. The frontend applies +1 if `response.data.like` exists, otherwise −1.

Saving follows the same flow.

### 21.4 Uploading a dish

See the sequence diagram in [section 12](#12-video-storage-imagekit). On success, the partner is taken to their store page, and the new video also shows up in everyone's feed.

### 21.5 Commenting

1. The customer taps the comment button. `CommentsSheet` opens and calls `GET /api/food/:id/comments`.
2. The customer types and presses Enter, which sends `POST /api/food/:id/comments` with `{ text }`.
3. The server validates the text, creates the comment, increments `commentsCount`, and returns `{ comment, commentsCount }`.
4. The panel adds the comment to the top of the list, and the count under the button updates.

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
| `NODE_ENV` | Render only | Render | `production` |

---

## 25. Known limitations and future improvements

These are current behaviours worth knowing about, roughly in order of importance.

### Security

- **Login tokens never expire.** `jwt.sign` is called without `expiresIn`, so a stolen token works until `JWT_SECRET` changes. *Improvement:* add `expiresIn: '7d'` and a matching cookie `maxAge`.
- **The cookie has default options.** `res.cookie("token", token)` doesn't set `httpOnly`, `secure`, or `sameSite`, so page JavaScript could read it. *Improvement:* `res.cookie("token", token, { httpOnly: true, secure: true, sameSite: "lax", maxAge })`.
- **Logout uses GET.** A link on another site could log a user out. *Improvement:* change it to `POST`.
- **No rate limiting** on login, registration, or comments. *Improvement:* add `express-rate-limit`.
- **No password rules.** Any non-empty password is accepted.

### Data and performance

- **The feed loads every dish at once** (`foods.find({})`), unsorted. *Improvement:* sort by newest and paginate (for example 10 at a time, loading more as the user scrolls).
- **Uploads have no size limit and are held in RAM.** Multer's memory storage keeps the whole video in memory, which could exhaust the free plan's memory with large files. *Improvement:* set `limits: { fileSize: 100 * 1024 * 1024 }` and check the file type on the server, or upload from the browser straight to ImageKit with signed upload tokens.
- **No unique index on likes or saves for each (user, food) pair.** Two very fast taps could create duplicates and skew the counters. *Improvement:* add `schema.index({ user: 1, food: 1 }, { unique: true })`.
- **The feed doesn't know what you've already liked or saved.** The buttons look the same either way, and tapping toggles on the server. *Improvement:* return `isLiked` and `isSaved` for each dish and highlight the buttons.
- **Comments are capped at the 100 newest**, with no "load more".

### Features

- Food partners can't reply to comments or edit or delete their dishes.
- Store pages have no profile photo upload; an initials avatar is used instead.
- There's no search or filtering by location or cuisine.
- There are no automated tests in the repository yet.
