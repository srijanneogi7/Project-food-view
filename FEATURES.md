# Food View — Features

Food View is a short-video app for food. Restaurants and home kitchens post vertical videos of their dishes, and customers swipe through them, like and save the ones they want, comment, and visit the store behind each dish.

This document describes **what the app does**, from the point of view of the people using it. For how it's built, see [`ARCHITECTURE.md`](./ARCHITECTURE.md). For deployment, see [`DEPLOYMENT.md`](./DEPLOYMENT.md).

---

## Contents

1. [Who uses the app](#1-who-uses-the-app)
2. [Visiting without an account](#2-visiting-without-an-account)
3. [Accounts: sign up, log in, log out](#3-accounts-sign-up-log-in-log-out)
4. [The video feed](#4-the-video-feed)
5. [Likes and saves](#5-likes-and-saves)
6. [Comments and store replies](#6-comments-and-store-replies)
7. [Store pages](#7-store-pages)
8. [Tools for food partners](#8-tools-for-food-partners)
9. [Navigation and layout](#9-navigation-and-layout)
10. [Protections and limits](#10-protections-and-limits)
11. [Pages at a glance](#11-pages-at-a-glance)
12. [Who can do what](#12-who-can-do-what)
13. [Not available yet](#13-not-available-yet)

---

## 1. Who uses the app

| Role | Who they are | What they mainly do |
| --- | --- | --- |
| **Visitor** | Anyone who isn't logged in | Sees the welcome screen and creates an account |
| **Customer** | A person looking for food | Watches the feed, likes, saves, comments, visits stores |
| **Food partner** | A restaurant, cloud kitchen, or home cook | Uploads dish videos, manages them, replies to customers |

Customers and food partners are separate kinds of account, each with its own sign-up and login screens.

---

## 2. Visiting without an account

Opening the site while logged out shows a **welcome screen** instead of the feed:

- A headline explaining the app.
- An **"I'm hungry"** card for customers, with **Create account** and **Log in**.
- An **"I run a food business"** card for partners, with **Register as partner** and **Partner login**.

The top bar has **Log in** and **Sign up**, and on phones the bottom bar has **Home · Log in · Sign up**.

Every other page (feed, saved videos, store pages, upload) needs an account. Opening one of them while logged out, or with the wrong kind of account, shows a friendly prompt with buttons to log in, create an account, or go back home, rather than an error.

---

## 3. Accounts: sign up, log in, log out

### Signing up

- **Customers** (`/user/register`) enter their full name, email, and password.
- **Food partners** (`/food-partner/register`) enter the business name, contact person's name, phone number, address, email, and password.
- `/register` lets people choose which kind of account to create.

Rules shown on the form and enforced by the server:

- The email must be a real-looking address, such as `name@example.com`.
- The password must be **at least 8 characters, with a letter and a number**. This hint is shown under the password field, and a weak password is rejected before the form is sent.
- An email can only be registered once per account type.

After signing up, the user is logged in straight away. Customers land on the feed, and partners land on the upload page.

### Logging in

- Customers use `/user/login`, and partners use `/food-partner/login`. Each form links to the other one and to sign-up.
- A wrong email and a wrong password get the same message, "Invalid email or password", so nobody can find out which emails have accounts.
- While a request is in progress, the button shows "Signing in…" and can't be pressed twice.

### Staying logged in and logging out

- A login lasts **7 days** on that browser, and reopening the site keeps you logged in during that time.
- **Log out** is in the top bar. It ends the session and returns you to the welcome screen.
- If a session expires while you're using the app, the next action that needs it sends you back to the welcome screen.

---

## 4. The video feed

The home page (`/`) for logged-in customers and partners is a full-screen, TikTok-style feed.

- **One video per screen.** Swiping or scrolling snaps exactly to the next video.
- **Autoplay.** The video on screen plays automatically, and videos that scroll away pause, so only one plays at a time.
- **Sound.** Videos start muted, because browsers block autoplay with sound. The sound button turns sound on or off for the whole feed.
- **Tap to pause.** Tapping or clicking a video pauses or resumes it.
- **Dish details.** The bottom-left shows the dish name, a short description, and a **Visit store** button.
- **Action buttons** on the right: like, save, and comments (each with its count), plus sound.
- **Newest first.** The newest uploads appear at the top.
- **Endless scrolling.** The feed loads 10 videos at a time and fetches more as you get near the end, so it starts quickly however many videos exist.
- **Empty feed.** If there are no videos yet, the feed says so. A partner also gets an **Upload your first video** button.

Partners see the same feed, but without like and save buttons, because those are for customers.

---

## 5. Likes and saves

Available to **customers**.

- **Like** (♥) shows you enjoyed a dish. Tapping again removes the like.
- **Save** (bookmark) keeps a dish for later. Tapping again removes it.
- **Your state is remembered.** A dish you've liked shows a filled rose-colored heart, and one you've saved shows a filled yellow bookmark, even after reloading or logging in on another device.
- **Counts are accurate.** The numbers come from the server after every tap, and double taps can't count twice.

### Saved page (`/saved`)

- Shows all your saved dishes in the same full-screen video layout, most recently saved first.
- You can like dishes here too.
- Un-saving a dish removes it from the list immediately.
- With nothing saved, the page offers a **Browse videos** button.

---

## 6. Comments and store replies

Tapping the comment button opens the **comments panel**. On phones it slides up from the bottom, and on wider screens it opens as a panel on the right.

### Reading

- Everyone who is logged in can read comments.
- The newest comments are shown first, each with the author's initial, name, and how long ago it was posted (for example "5m ago").
- **Load older comments** at the bottom fetches earlier comments, 20 at a time.

### Writing

- **Customers** can comment on any dish.
- **The store that posted a dish** can reply on it. The box says "Reply as your store…", and store replies are shown with an orange avatar and a **Store** badge.
- Other partners can read but not post. They see "Partners can reply only on their own dishes."
- Comments can be up to 500 characters, and a counter appears near the limit. **Enter** posts, and **Shift+Enter** adds a new line.
- The comment count on the video updates immediately.

### Deleting and moderating

- You can **Delete** your own comments.
- A store can **Remove** any comment on its own dishes, for example spam or abuse.
- No one else can delete a comment.

### Closing

Use the X button, tap the dark background, or press **Escape**.

---

## 7. Store pages

Every partner has a public store page at `/food-partner/:id`, reached with **Visit store** in the feed, or **My store** for the partner's own page.

- **Header:** an initials avatar, business name, address, contact name, and a tap-to-call phone number.
- **Stats:** number of videos, total likes, and total saves across all of the store's dishes.
- **Video grid:** all of the store's dishes, newest first, with name and like count. Videos preview when you hover with a mouse, or when you tap on a phone.
- **Empty store:** "No videos yet", with an upload button when it's your own store.

---

## 8. Tools for food partners

### Uploading a dish (`/create-food`)

1. Drag a video onto the upload area, or tap to pick one.
   - **MP4, WebM, or MOV**, up to **50 MB**.
   - Wrong types or files that are too big are rejected straight away with a clear message, before anything uploads.
2. Preview the video, see the file name and size, and **Change** or **Remove** it.
3. Enter the **dish name** (required, up to 100 characters) and a **description** (optional, up to 1000 characters).
4. Press **Save Food**. The button shows "Uploading…", and when it's done you're taken to your store page. The video also appears at the top of everyone's feed.

### Editing a dish

On your own store page, each video has an **Edit** button. It opens a dialog where you can change the name and description. The video itself can't be replaced.

### Deleting a dish

Each video also has a **Delete** button. After you confirm, the dish disappears from the feed, from everyone's saved lists, and from your store, along with its likes and comments, and the video file is deleted from storage.

### Talking to customers

Reply to comments on your dishes, and remove unwanted ones (see [section 6](#6-comments-and-store-replies)).

---

## 9. Navigation and layout

### Top bar

| Logged out | Customer | Food partner |
| --- | --- | --- |
| Home, For partners, **Log in**, **Sign up** | Home, Saved, "Hi, *first name*", **Log out** | Home, Upload, My store, "Hi, *business name*", **Log out** |

On the feed the top bar floats transparently over the video, and on other pages it's a solid bar.

### Bottom bar (phones)

On phones, a tab bar at the bottom gives one-tap navigation, and the current tab is highlighted:

- Logged out: **Home · Log in · Sign up**
- Customer: **Home · Saved**
- Food partner: **Home · Upload · My store**

### Works on any screen

- **Phones:** full-screen videos, bottom navigation, and comments in a bottom sheet. The layout respects notches and the iPhone home bar.
- **Tablets and desktops** (768 px and wider): the bottom bar is replaced by top-bar links, the feed becomes a centered phone-shaped column, and comments open in a side panel. Store grids grow from 3 to 4 to 5 columns.
- **Dark mode:** regular pages follow the device's dark mode setting. The feed is always dark, because videos look best on black.

### Accessibility

- Buttons have labels for screen readers. Like and save buttons announce whether they're on.
- Dialogs (comments, edit dish) can be closed with **Escape**, and focus moves into them when they open.
- Unknown URLs show a "Page not found" screen with a way back home.

---

## 10. Protections and limits

These keep the app safe and fair. Users only notice them when a limit is hit, and then they get a plain message instead of a broken page.

| What | Limit | What the user sees |
| --- | --- | --- |
| Login and sign-up attempts | 20 per 15 minutes per network | "Too many login attempts. Please wait a few minutes and try again." |
| Video uploads | 20 per hour | "Upload limit reached. Please try again later." |
| Posting comments | 10 per minute | "You're commenting too fast. Please slow down." |
| Likes and saves | 120 per minute | "Too many requests…" |
| Video size and type | 50 MB; MP4, WebM, MOV | "That video is too large. The limit is 50 MB." / "Please choose an MP4, WebM, or MOV video." |
| Comment length | 500 characters | The box stops at 500 and shows a countdown near the end |
| Dish name / description | 100 / 1000 characters | An inline error on the form |

Other protections:

- Passwords are stored as one-way hashes, never as plain text.
- The login cookie can't be read by scripts on the page, and in production it's only sent over HTTPS.
- Every action is checked on the server, so hiding a button is never the only protection. For example, a partner can't edit another store's dish even by calling the API directly.

---

## 11. Pages at a glance

| URL | Page | For |
| --- | --- | --- |
| `/` | Welcome screen, or the video feed when logged in | Everyone |
| `/saved` | Saved videos | Customers |
| `/create-food` | Upload a dish | Food partners |
| `/food-partner/:id` | Store page (with Edit/Delete on your own store) | Any logged-in account |
| `/register` | Choose customer or partner sign-up | Visitors |
| `/user/register`, `/user/login` | Customer sign-up and login | Visitors |
| `/food-partner/register`, `/food-partner/login` | Partner sign-up and login | Visitors |
| Anything else | Page not found | Everyone |

---

## 12. Who can do what

| Action | Visitor | Customer | Food partner |
| --- | :---: | :---: | :---: |
| See the welcome screen | ✅ | — | — |
| Sign up / log in | ✅ | — | — |
| Watch the feed | ❌ | ✅ | ✅ |
| Like and save videos | ❌ | ✅ | ❌ |
| See saved videos | ❌ | ✅ | ❌ |
| Read comments | ❌ | ✅ | ✅ |
| Post comments | ❌ | ✅ any dish | ✅ own dishes only |
| Delete own comments | ❌ | ✅ | ✅ |
| Remove others' comments | ❌ | ❌ | ✅ on own dishes |
| View store pages | ❌ | ✅ | ✅ |
| Upload dish videos | ❌ | ❌ | ✅ |
| Edit / delete dishes | ❌ | ❌ | ✅ own dishes only |

---

## 13. Not available yet

These are features people might expect that the app doesn't have yet. The technical reasons and suggested fixes are in [`ARCHITECTURE.md`, section 26](./ARCHITECTURE.md#26-limitations-what-was-fixed-and-whats-left).

- Search, or filtering by location or cuisine.
- Profile photos for stores (an initials avatar is used).
- Password reset and email verification.
- Replacing a dish's video after upload (only the name and description can be edited).
- Threaded replies (a store reply is a normal comment with a **Store** badge), editing comments, and reporting them.
- Ordering food or contacting a store in the app (stores show a tap-to-call phone number).
- "Log out of all devices".
