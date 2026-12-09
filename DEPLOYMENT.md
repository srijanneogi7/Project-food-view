# Deploying Food View on Render

This guide walks through every step needed to put Food View live on [Render](https://render.com), from creating accounts to checking that the deployed site works.

The app is deployed as **one Render Web Service**. During the build, Render installs both apps and builds the React frontend into `frontend/dist`. The Express backend then serves that build and the API from the same URL. For example, if your service is `https://food-view.onrender.com`:

| URL | What it serves |
| --- | --- |
| `https://food-view.onrender.com/` | The React app |
| `https://food-view.onrender.com/user/login` | The React app (React Router handles the page) |
| `https://food-view.onrender.com/api/...` | The Express API |
| `https://food-view.onrender.com/api/health` | Health check that returns `{"status":"ok"}` |

Because the site and the API share one domain, you don't need any CORS or cross-site cookie setup.

---

## Contents

1. [What you need before starting](#1-what-you-need-before-starting)
2. [Project files that make deployment work](#2-project-files-that-make-deployment-work)
3. [Set up MongoDB Atlas (database)](#3-set-up-mongodb-atlas-database)
4. [Get your ImageKit keys (video storage)](#4-get-your-imagekit-keys-video-storage), including [how videos load](#41-how-videos-load-in-the-deployed-app)
5. [Test the production build locally (optional but recommended)](#5-test-the-production-build-locally-optional-but-recommended)
6. [Push the code to GitHub](#6-push-the-code-to-github)
7. [Create a Render account and connect GitHub](#7-create-a-render-account-and-connect-github)
8. [Deploy with the Blueprint (recommended)](#8-deploy-with-the-blueprint-recommended)
9. [Alternative: deploy as a manual Web Service](#9-alternative-deploy-as-a-manual-web-service)
10. [Watch the build and deploy logs](#10-watch-the-build-and-deploy-logs)
11. [Verify the live site](#11-verify-the-live-site)
12. [Deploying updates later](#12-deploying-updates-later)
13. [Changing environment variables](#13-changing-environment-variables)
14. [Optional: custom domain](#14-optional-custom-domain)
15. [Troubleshooting](#15-troubleshooting)
16. [Local development after these changes](#16-local-development-after-these-changes)
17. [Final checklist](#17-final-checklist)

---

## 1. What you need before starting

- **A GitHub account** that can push to the repository, which is `https://github.com/srijanneogi7/Project-food-view`.
- **A Render account** (free). You'll create it in step 7.
- **A MongoDB Atlas account** (free). You'll create it in step 3.
- **An ImageKit account** (free). The app uploads food videos there. You'll set it up in step 4.
- **Node.js 20.19 or newer** on your computer, only if you want to test locally. Check your version:

  ```powershell
  node -v
  # example output: v22.11.0
  ```

- **Git** installed:

  ```powershell
  git --version
  # example output: git version 2.47.0.windows.1
  ```

---

## 2. Project files that make deployment work

These are already in the repository. This section explains what each one does, so you know what to look at if something breaks.

### Folder structure

```text
Project-food-view/
├── package.json          <- root scripts Render runs (build + start)
├── render.yaml           <- Render Blueprint: service settings + env vars
├── DEPLOYMENT.md         <- this guide
├── .gitignore            <- ignores .env, node_modules, dist
├── backend/
│   ├── package.json      <- has "start": "node server.js"
│   ├── server.js         <- listens on process.env.PORT
│   ├── .env.example      <- list of required env vars
│   └── src/
│       └── app.js        <- API routes + serves frontend/dist
└── frontend/
    ├── package.json      <- has "build": "vite build"
    ├── vite.config.js    <- dev proxy: /api -> http://localhost:3000
    └── src/              <- React code, calls relative /api/... URLs
```

### Root `package.json`

```json
"scripts": {
  "build": "npm install --prefix backend && npm install --prefix frontend --include=dev && npm run build --prefix frontend",
  "start": "npm start --prefix backend"
}
```

- `npm run build` installs the backend packages, then the frontend packages (`--include=dev` makes sure Vite gets installed, since it's a dev dependency), then builds React into `frontend/dist`.
- `npm start` runs `node server.js` inside `backend/`.

### `render.yaml`

Tells Render to create one Node web service named `food-view` on the free plan in the Singapore region. It sets the build and start commands, uses `/api/health` as the health check, pins Node 22, and lists the environment variables. `JWT_SECRET` is generated automatically. The MongoDB and ImageKit values are marked `sync: false`, which means Render asks you for them, so secrets never live in git.

### `backend/server.js`

```js
const PORT = process.env.PORT || 3000;
```

Render picks the port and passes it in through `PORT`. A hardcoded port would fail the deploy.

### `backend/src/app.js`

- `GET /api/health` returns `{"status":"ok"}`, which Render uses to tell whether the app is up.
- Express serves the static files in `frontend/dist`.
- Any non-`/api` URL, such as `/saved` or `/food-partner/123`, returns `index.html`. That way, refreshing a page doesn't give a 404.

### Frontend API calls

All calls use relative URLs, for example:

```js
axios.get("/api/food", { withCredentials: true })
```

They automatically go to whatever domain the site is served from.

---

## 3. Set up MongoDB Atlas (database)

If you already have an Atlas cluster and connection string, skip to **step 3.6** to make sure network access is open to Render.

### 3.1 Create an account

1. Go to <https://www.mongodb.com/cloud/atlas/register>.
2. Sign up with Google or with an email address and password.
3. Answer the welcome questions, or skip them.

### 3.2 Create a free cluster

1. On the **Overview** page, click **Create** (or **Build a Database**).
2. Choose **M0 (Free)**.
3. **Provider:** AWS (any is fine).
4. **Region:** **Singapore (ap-southeast-1)**. This is the same region the Render service runs in (`region: singapore` in `render.yaml`). Every request makes database calls from the Render server, so keeping both in one region keeps the app fast. Render has no India region, so don't choose Mumbai here.
5. **Name:** for example `food-view-cluster`.
6. Click **Create Deployment**.

### 3.3 Create a database user

Atlas usually shows a "Connect to cluster" pop-up right away. If it doesn't, go to **Security → Database Access → Add New Database User**.

1. **Authentication method:** Password.
2. **Username:** for example `foodview_app`.
3. **Password:** click **Autogenerate Secure Password** and **copy it somewhere safe**. For example: `Xk29fLmQp7RtVb4N`.
   - Avoid `@ : / ? # [ ]` and `%` in the password. If you use them, you must URL-encode them in the connection string (for example, `@` becomes `%40`).
4. **Database user privileges:** **Read and write to any database**.
5. Click **Add User** (or **Create Database User**).

### 3.4 Get the connection string

1. Go to **Database → Clusters**, then click **Connect** on your cluster.
2. Choose **Drivers**.
3. **Driver:** Node.js, **Version:** 6.7 or later.
4. Copy the connection string. It looks like this:

   ```text
   mongodb+srv://foodview_app:<db_password>@food-view-cluster.ab12cde.mongodb.net/?retryWrites=true&w=majority&appName=food-view-cluster
   ```

### 3.5 Finish the connection string

1. Replace `<db_password>` with the real password, without the `< >`.
2. Add a database name right after `.mongodb.net/`. For example, use `foodview`.

The final value looks like this (example only):

```text
mongodb+srv://foodview_app:Xk29fLmQp7RtVb4N@food-view-cluster.ab12cde.mongodb.net/foodview?retryWrites=true&w=majority&appName=food-view-cluster
```

This is your **`MONGODB_URI`**. Keep it private.

### 3.6 Allow Render to connect (important)

Render's free plan has no fixed outgoing IP address, so Atlas has to accept connections from anywhere. Your username and password still protect the database.

1. Go to **Security → Network Access**.
2. Click **Add IP Address**.
3. Click **Allow Access from Anywhere**. This fills in `0.0.0.0/0`.
4. **Comment:** for example `Render`.
5. Click **Confirm**.
6. Wait until the status shows **Active**, which takes about a minute.

> If you skip this step, the deploy can look successful while every login and signup fails. The logs will show something like `MongoDB connection error: ... Could not connect to any servers in your MongoDB Atlas cluster`.

### 3.7 No collections to create

You don't need to create any collections or tables. The first time data is written, the app's Mongoose models create the `foodview` database and these collections automatically: `users`, `foodpartners`, `foods`, `likes`, and `saves`.

The project doesn't include a `backend/.env`, so there's no existing database to reuse. A new Atlas database starts empty, which means the feed shows "No videos available." until a food partner uploads a video (see [section 4.1](#41-how-videos-load-in-the-deployed-app)).

---

## 4. Get your ImageKit keys (video storage)

Food partners upload videos through `/create-food`, and the backend stores them in ImageKit.

1. Go to <https://imagekit.io/registration> and sign up. The free plan is enough.
2. Choose an **ImageKit ID** when asked, for example `foodview`. It becomes part of your URL endpoint.
3. In the dashboard, open **Developer options**. Depending on the UI version, it's in the left sidebar, or under the settings gear as **API keys**.
4. Copy these three values:

| Render env var | Where it appears in ImageKit | Example |
| --- | --- | --- |
| `IMAGEKIT_PUBLIC_KEY` | Public key | `public_aBcD1234EfGh5678IjKl=` |
| `IMAGEKIT_PRIVATE_KEY` | Private key (click to reveal) | `private_ZyXw9876VuTs5432RqPo=` |
| `IMAGEKIT_URL_ENDPOINT` | URL-endpoint | `https://ik.imagekit.io/foodview` |

> The private key can upload and delete files in your account. Never commit it to git or paste it into frontend code.

### 4.1 How videos load in the deployed app

Videos aren't served from the repository or from Render, so you don't need to move any video files.

1. A food partner uploads a video on `/create-food`.
2. The backend sends the file to ImageKit and saves the returned ImageKit URL, for example `https://ik.imagekit.io/foodview/3f2a9c1e-....mp4`, in the `foods` collection.
3. The feed (`/`), saved (`/saved`), and partner profile (`/food-partner/:id`) pages put that URL into a `<video>` tag. The browser streams the video directly from ImageKit.

What this means for you:

- **The `vdeos/` folder in the repo isn't used by the app.** It holds sample clips only. Moving it into `frontend/public/` wouldn't make the clips appear, because the feed only shows videos stored in the database. It would also add about 39 MB to every deploy.
- **To fill a new deployment with content,** log in as a food partner on the live site and upload the clips from `vdeos/` one at a time through `/create-food`.
- **Existing videos carry over only if** Render uses the same MongoDB database and ImageKit account that the videos were uploaded with.

---

## 5. Test the production build locally (optional but recommended)

This runs exactly what Render will run, so you can catch problems before deploying.

1. Open a terminal in the project root:

   ```powershell
   cd "C:\Users\sneogi011\Food app\Project-food-view"
   ```

2. Create `backend/.env` by copying the example file:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

3. Open `backend/.env` and fill in real values, for example:

   ```env
   PORT=3000
   JWT_SECRET=any-long-random-string-for-local-testing
   MONGODB_URI=mongodb+srv://foodview_app:Xk29fLmQp7RtVb4N@food-view-cluster.ab12cde.mongodb.net/foodview?retryWrites=true&w=majority
   IMAGEKIT_PUBLIC_KEY=public_aBcD1234EfGh5678IjKl=
   IMAGEKIT_PRIVATE_KEY=private_ZyXw9876VuTs5432RqPo=
   IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/foodview
   CLIENT_URL=http://localhost:5173
   ```

   `backend/.env` is listed in `.gitignore`, so it won't be committed.

4. Run the build:

   ```powershell
   npm run build
   ```

   It should end with something like:

   ```text
   vite v7.x.x building for production...
   ✓ 45 modules transformed.
   dist/index.html                   0.46 kB
   dist/assets/index-AbC123.css      8.12 kB
   dist/assets/index-DeF456.js     245.30 kB
   ✓ built in 2.1s
   ```

5. Start the server:

   ```powershell
   npm start
   ```

   You should see:

   ```text
   Server is running on port 3000
   MongoDB connected
   ```

6. Check that it works:
   - Open <http://localhost:3000/api/health>. It should show `{"status":"ok"}`.
   - Open <http://localhost:3000/register>. The register page should load.
   - Register a test user and log in.

7. Stop the server with `Ctrl + C`.

---

## 6. Push the code to GitHub

Render deploys from GitHub, so everything has to be pushed first.

1. Check what has changed:

   ```powershell
   git status
   ```

2. Make sure **`.env` does not appear** in the list. If it does, stop and check `.gitignore`.
3. Commit and push:

   ```powershell
   git add -A
   git commit -m "Add Render deployment guide"
   git push origin main
   ```

4. Confirm the push worked:

   ```powershell
   git fetch origin
   git status
   # should say: Your branch is up to date with 'origin/main'.
   ```

5. Open <https://github.com/srijanneogi7/Project-food-view> and check that `render.yaml` and the root `package.json` are visible.

> If `git push` fails with `HTTP 503` or `the remote end hung up unexpectedly`, check <https://www.githubstatus.com>. If GitHub is fine, your network (often an office proxy) is probably blocking pushes. Try again later or from another network, such as a phone hotspot.

---

## 7. Create a Render account and connect GitHub

1. Go to <https://dashboard.render.com/register>.
2. Click **GitHub** to sign up with your GitHub account. This is the easiest option because it links the account right away.
3. Authorize Render when GitHub asks.
4. If Render asks which repositories it can access, choose either:
   - **All repositories**, or
   - **Only select repositories**, then pick `Project-food-view`.
5. Click **Install & Authorize**.

If you signed up with email instead, connect GitHub later from **Account Settings → Git Deployment Credentials → Connect GitHub**, or when Render asks during step 8.

---

## 8. Deploy with the Blueprint (recommended)

A Blueprint reads `render.yaml` and creates the service with all its settings already filled in.

1. In the Render dashboard, click **New +** (top right), then **Blueprint**.
2. Under **Connect a repository**, find `srijanneogi7/Project-food-view` and click **Connect**.
   - If it's not listed, click **Configure account** and give Render access to the repo (see step 7.4).
3. **Blueprint Name:** for example `food-view`.
4. **Branch:** `main`.
5. **Blueprint Path:** leave it as `render.yaml`.
6. Render shows the resources it will create, which is one web service called **`food-view`**.
7. Render then asks for the variables marked `sync: false`. Paste the values from steps 3 and 4:

| Key | Value to paste (examples) |
| --- | --- |
| `MONGODB_URI` | `mongodb+srv://foodview_app:Xk29fLmQp7RtVb4N@food-view-cluster.ab12cde.mongodb.net/foodview?retryWrites=true&w=majority` |
| `IMAGEKIT_PUBLIC_KEY` | `public_aBcD1234EfGh5678IjKl=` |
| `IMAGEKIT_PRIVATE_KEY` | `private_ZyXw9876VuTs5432RqPo=` |
| `IMAGEKIT_URL_ENDPOINT` | `https://ik.imagekit.io/foodview` |

   You don't enter these yourself, because Render sets them:
   - `JWT_SECRET` is generated as a random secret.
   - `NODE_VERSION` is set to `22`.
   - `NODE_ENV` is set to `production`.
   - `PORT` is provided by Render at runtime.

8. Click **Apply** (or **Deploy Blueprint**).
9. Render creates the service and starts the first deploy. Continue with [step 10](#10-watch-the-build-and-deploy-logs).

> **Service name already taken?** The URL comes from the service name, such as `food-view.onrender.com`. If someone else already has that name, Render adds a suffix, for example `food-view-x7k2.onrender.com`. Your real URL is shown at the top of the service page.

> **Region:** `render.yaml` sets `region: singapore`, the closest Render region to India. Render's only regions are Oregon, Ohio, Virginia, Frankfurt, and Singapore. The region can't be changed after the service is created, so if you want a different one, edit `render.yaml` **before** creating the Blueprint.

---

## 9. Alternative: deploy as a manual Web Service

Use this only if you don't want to use the Blueprint. Skip it if step 8 worked.

1. In the Render dashboard, click **New +**, then **Web Service**.
2. Choose **Build and deploy from a Git repository**, then **Next**.
3. Connect `srijanneogi7/Project-food-view`.
4. Fill in the form exactly as follows:

| Field | Value |
| --- | --- |
| Name | `food-view` |
| Region | `Singapore` (the closest region to India, and the same region as your Atlas cluster) |
| Branch | `main` |
| Root Directory | *(leave empty, so it uses the repo root)* |
| Runtime / Language | `Node` |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Instance Type | `Free` |

5. Scroll to **Environment Variables**, click **Add Environment Variable**, and add each of these:

| Key | Example value |
| --- | --- |
| `NODE_VERSION` | `22` |
| `NODE_ENV` | `production` |
| `JWT_SECRET` | A long random string. Generate one with the command below. |
| `MONGODB_URI` | Your Atlas connection string from step 3.5 |
| `IMAGEKIT_PUBLIC_KEY` | From step 4 |
| `IMAGEKIT_PRIVATE_KEY` | From step 4 |
| `IMAGEKIT_URL_ENDPOINT` | From step 4 |

   To generate a `JWT_SECRET`:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   # example output: 3f9c1a7e5b2d...(96 characters)
   ```

6. Open **Advanced** and set **Health Check Path** to `/api/health`.
7. Leave **Auto-Deploy** set to **On Commit**.
8. Click **Create Web Service**.

> Don't set **Root Directory** to `backend` or `frontend`. The root `package.json` has to run so that both apps are built.

---

## 10. Watch the build and deploy logs

1. Open the `food-view` service in the Render dashboard.
2. Click the **Events** tab (or **Logs**) to watch the deploy as it happens.
3. A healthy first deploy shows roughly these stages:

   ```text
   ==> Cloning from https://github.com/srijanneogi7/Project-food-view
   ==> Using Node.js version 22.x.x via environment variable NODE_VERSION
   ==> Running build command 'npm run build'...
   > project-food-view@1.0.0 build
   > npm install --prefix backend && npm install --prefix frontend --include=dev && npm run build --prefix frontend
   added 140 packages ...
   added 230 packages ...
   > frontend@0.0.0 build
   > vite build
   ✓ built in 3.45s
   ==> Build successful 🎉
   ==> Deploying...
   ==> Running 'npm start'
   > project-food-view@1.0.0 start
   > npm start --prefix backend
   > backend@1.0.0 start
   > node server.js
   Server is running on port 10000
   MongoDB connected
   ==> Your service is live 🎉
   ```

4. The first build usually takes **3–6 minutes**.
5. When the status badge at the top turns **Live** (green), the site is up.

If the build or deploy fails, see [Troubleshooting](#15-troubleshooting).

---

## 11. Verify the live site

Replace `food-view.onrender.com` with your real URL, which is shown at the top of the service page.

1. **Health check:** open `https://food-view.onrender.com/api/health`.
   - Expected: `{"status":"ok"}`
2. **Frontend loads:** open `https://food-view.onrender.com/register`.
   - Expected: the "choose register" page.
3. **Page refresh works:** open `https://food-view.onrender.com/user/login` and press `F5`.
   - Expected: the login page reloads with no "Not Found" error.
4. **User signup:** go to `/user/register` and create a test user, for example:
   - Full name: `Test User`
   - Email: `testuser@example.com`
   - Password: `Test@12345`
   - Expected: you're taken to the home feed.
5. **Database check:** in Atlas, go to **Database → Browse Collections → foodview → users**.
   - Expected: the new `testuser@example.com` document is there.
6. **Food partner signup:** go to `/food-partner/register` and register a partner, for example `Test Kitchen` / `kitchen@example.com`.
7. **Video upload:** while logged in as the partner, go to `/create-food`, upload a short `.mp4`, enter a name and description, and submit.
   - Expected: the upload succeeds, and the file appears in the ImageKit dashboard under **Media Library**.
8. **Feed, like, and save:** log in as the test user and go to `/`.
   - Expected: the uploaded video appears in the feed, and liking or saving it works.
   - Go to `/saved` and check that the saved item is listed.
9. **API test from a terminal (optional):**

   ```powershell
   curl.exe -i https://food-view.onrender.com/api/health
   # HTTP/1.1 200 OK
   # {"status":"ok"}

   curl.exe -i -X POST https://food-view.onrender.com/api/auth/user/login `
     -H "Content-Type: application/json" `
     -d '{\"email\":\"testuser@example.com\",\"password\":\"Test@12345\"}'
   # HTTP/1.1 200 OK
   # set-cookie: token=...
   # {"message":"User logged in successfully", ...}
   ```

---

## 12. Deploying updates later

Auto-deploy is on, so every push to `main` redeploys the site automatically.

1. Make your code changes, then run the backend tests. They need no database or internet connection:

   ```powershell
   npm test --prefix backend
   ```

2. Commit and push:

   ```powershell
   git add -A
   git commit -m "Describe your change"
   git push origin main
   ```

3. Render detects the push and starts a new deploy. You can watch it on the **Events** tab.

To redeploy by hand (for example, after changing an environment variable), go to the service, click **Manual Deploy**, then choose **Deploy latest commit**. If you suspect a stale cache, choose **Clear build cache & deploy**.

To roll back, go to **Events**, find an earlier successful deploy, and click **Rollback**.

> **One-time check after deploying the like/save index update:** in Atlas, open **Browse Collections → likes → Indexes**, and do the same for `saves`. Each should list a unique index named `user_1_food_1`. If it's missing, the logs will show an `E11000 duplicate key` error from the index build. That means old duplicate likes or saves exist. Delete the extra documents, then restart the service so the index is built.

---

## 13. Changing environment variables

1. Open the service in Render, then go to **Environment**.
2. Click **Edit**, change or add the value, and click **Save Changes**.
3. Render restarts the service with the new values. If it doesn't, use **Manual Deploy → Deploy latest commit**.

Example: if you change your Atlas password, update `MONGODB_URI` here. Otherwise the app can't reach the database.

> Changing `JWT_SECRET` logs everyone out, because existing login cookies stop being valid.

---

## 14. Optional: custom domain

1. In the service, go to **Settings → Custom Domains → Add Custom Domain**.
2. Enter your domain, for example `www.foodview.in`.
3. Render shows the DNS record to add, usually a `CNAME` pointing to `food-view.onrender.com`.
4. Add that record at your domain registrar (GoDaddy, Namecheap, Cloudflare, etc.).
5. Wait for Render to show **Verified**. Render then issues an HTTPS certificate automatically.

You don't need any code changes, because the frontend uses relative `/api` URLs.

---

## 15. Troubleshooting

### Build fails: `vite: not found` or `'vite' is not recognized`

Dev dependencies weren't installed. Make sure the build command is `npm run build`, which uses the root script with `--include=dev`. Don't use `npm install && npm run build` inside `frontend/`.

### Build fails: `Vite requires Node.js version 20.19+ or 22.12+`

Check that `NODE_VERSION` is set to `22` under **Environment**, then redeploy with **Clear build cache & deploy**.

### Build fails: `npm error Missing script: "build"`

**Root Directory** is set to a subfolder. Clear it under **Settings → Build & Deploy → Root Directory**, so it uses the repo root.

### Deploy fails: `Port scan timeout reached, no open ports detected`

The server isn't listening on Render's `PORT`. Check that `backend/server.js` contains `const PORT = process.env.PORT || 3000;`, and that `render.yaml` doesn't hardcode a different `PORT`.

### Deploy fails: health check timed out

- Open **Logs** and look for a crash such as `Error: Cannot find module ...`.
- Check that the health check path is exactly `/api/health`.

### Logs show `MongoDB connection error`

| Message contains | Fix |
| --- | --- |
| `Could not connect to any servers` / `IP that isn't whitelisted` | Do step 3.6 (allow `0.0.0.0/0`). |
| `bad auth : authentication failed` | The username or password in `MONGODB_URI` is wrong, or special characters aren't URL-encoded. |
| `querySrv ENOTFOUND` | The cluster hostname is mistyped. Copy the connection string from Atlas again. |
| `The "uri" parameter ... must be a string, got "undefined"` | `MONGODB_URI` isn't set in Render's **Environment** tab. |

### Site loads, but login or signup does nothing and returns errors

- Open the browser's DevTools (`F12`), go to the **Network** tab, and click the failed request to see the response.
- A **500** usually means a database problem (see above) or a missing `JWT_SECRET`.
- Check the Render **Logs** at the moment you click the button.

### Login works but the next page says unauthorized

Make sure you're using the `onrender.com` URL (or your custom domain) for both the site and the API. Don't point the frontend at a different backend URL. The cookie only works on the same domain.

### Video upload fails

- Check that all three `IMAGEKIT_*` variables are set and have no extra spaces.
- `IMAGEKIT_URL_ENDPOINT` must be the full URL, for example `https://ik.imagekit.io/foodview`.
- Only MP4, WebM, and MOV files up to **50 MB** are accepted. Bigger files get `413 Video is too large`, and other types get a `400`.
- Each IP can upload 20 videos per hour. After that, uploads return `429` until the hour is up.
- Large videos can take a long time to upload on the free plan, so try a small `.mp4` (under 10 MB) first.

### Login or signup says "Too many login attempts"

Each IP gets 20 login and signup attempts per 15 minutes, shared across both account types. Wait for the time in the message, or redeploy or restart the service, which resets the counters.

### Signup says the password is too weak

Passwords need at least 8 characters, including a letter and a number.

### Refreshing a page like `/saved` shows "Not Found"

Make sure you're on the latest commit. `backend/src/app.js` has to include the catch-all route that returns `index.html` for non-`/api` paths.

### The first request is very slow (30–60 seconds)

This is normal on the free plan. The service sleeps after about 15 minutes with no traffic and wakes up on the next request. Upgrade to a paid instance if you need it always on.

### Deploy succeeds, but the site shows `Cannot GET /`

The frontend build is missing. Check that the build logs include `vite build` and `✓ built in ...`, then redeploy with **Clear build cache & deploy**.

---

## 16. Local development after these changes

Run the backend and frontend in two separate terminals.

**Terminal 1, backend** (uses `backend/.env`):

```powershell
cd "C:\Users\sneogi011\Food app\Project-food-view"
npm install --prefix backend
npm run dev:backend
# Server is running on port 3000
# MongoDB connected
```

**Terminal 2, frontend:**

```powershell
cd "C:\Users\sneogi011\Food app\Project-food-view"
npm install --prefix frontend
npm run dev:frontend
# VITE v7.x.x  ready in 300 ms
# ➜  Local:   http://localhost:5173/
```

Open <http://localhost:5173>. Vite forwards every `/api/...` request to `http://localhost:3000`, so the frontend code works the same locally and on Render.

---

## 17. Final checklist

- [ ] Atlas cluster created in Singapore (ap-southeast-1)
- [ ] Atlas database user created and password saved
- [ ] `MONGODB_URI` includes the real password and the database name (`/foodview`)
- [ ] Atlas Network Access includes `0.0.0.0/0` and shows **Active**
- [ ] ImageKit public key, private key, and URL endpoint copied
- [ ] `backend/.env` is **not** committed (`git status` doesn't list it)
- [ ] Latest code pushed to `main` on GitHub
- [ ] Render Blueprint (or Web Service) created from `Project-food-view`
- [ ] All environment variables filled in on Render
- [ ] Build logs show `vite build` succeeded
- [ ] Service status is **Live**
- [ ] `/api/health` returns `{"status":"ok"}`
- [ ] User signup and login work
- [ ] Food partner signup works and video upload reaches ImageKit
- [ ] Refreshing a page like `/saved` still works
