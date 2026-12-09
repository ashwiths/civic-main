# CivicTN — Smart Infrastructure & Civic Monitoring Platform

AI-powered anonymous civic issue reporting, district news aggregation, interactive GIS mapping, real-time citizen chat rooms, and mobilized strike petitions for Tamil Nadu's 38 districts.

- **Live Frontend:** https://civic-main-qqza.vercel.app
- **Live Backend API:** https://civic-main-three.vercel.app

---

## Project Structure

```text
civic-main/
├── frontend/                  # React + Vite + Tailwind + Clerk web app (also rendered inside mobile WebView)
├── backend/                   # Node.js + Express 5 + MongoDB + Socket.io + Gemini AI API
├── mobile-expo/               # Expo (React Native) Android/iOS wrapper + WebView GPS & OAuth bridge
├── src-tauri/                 # Optional Tauri v2 desktop/mobile wrapper configuration
├── .github/workflows/
│   └── build-apk.yml          # GitHub Actions CI workflow to build release Android APK
├── package.json               # Root workspace scripts
└── vercel.json                # Root Vercel Services deployment configuration
```

---

## Prerequisites

- **Node.js** `>= 20` (v22 used in CI) & **npm**
- **MongoDB Atlas** (or local MongoDB) connection string
- **Clerk** account (`pk_test_...` / `pk_live_...` & `sk_test_...` / `sk_live_...`)
- **Google Gemini API key**
- **Cloudinary** account (for issue photo/media uploads)
- **Expo Go** app installed on Android/iOS (for QR testing)

> **Windows PowerShell note:** If PowerShell blocks `npm` or `npx` (`Execution_Policies` error on `npm.ps1` / `npx.ps1`), use **`npm.cmd`** and **`npx.cmd`** instead of `npm` and `npx`.

---

## 1. Environment Variables

### Backend (`backend/.env`)

Create `backend/.env` with your credentials:

```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/civic?retryWrites=true&w=majority
NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org

CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_publishable_key
CLERK_SECRET_KEY=sk_test_your_clerk_secret_key

GEMINI_API_KEY=your_gemini_api_key

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

ANON_HMAC_SECRET=your_random_hmac_secret_string
```

### Frontend (`frontend/.env`)

Create `frontend/.env`:

```env
VITE_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_publishable_key

# Local development endpoints
VITE_API_URL_DEV=http://localhost:5000/api
VITE_SOCKET_URL_DEV=http://localhost:5000

# Production endpoints
VITE_API_URL_PROD=https://civic-main-three.vercel.app/api
VITE_SOCKET_URL_PROD=https://civic-main-three.vercel.app
```

---

## 2. How to Run the Web App Locally

### Install Dependencies

From the repository root:

```powershell
npm.cmd run install:all
```

*(Or install manually inside `backend/` and `frontend/` via `npm.cmd install`.)*

### Start Backend & Frontend

Open **two terminals**:

**Terminal 1 — Backend API (`http://localhost:5000`):**
```powershell
cd backend
npm.cmd run dev
```

**Terminal 2 — Frontend Vite App (`http://localhost:5173`):**
```powershell
cd frontend
npm.cmd run dev
```

Open `http://localhost:5173` in your browser.

---

## 3. How to Run in Expo Go (Mobile Testing via QR Scanner)

The `mobile-expo` app wraps the CivicTN web app cleanly with:
- Safe-area handling & Android hardware back-button navigation
- Native GPS bridge (`expo-location`) overriding WebView geolocation
- Google OAuth handoff (`expo-web-browser` + Chrome Custom Tabs + single-use Clerk sign-in ticket) to bypass Google's WebView sign-in block

### Step 1: Install Expo Dependencies (first time only)

```powershell
cd mobile-expo
npm.cmd install
```

### Step 2: Start Expo Metro Bundler & Scan QR Code

Make sure your phone and laptop are on the **same Wi-Fi network**, then run:

```powershell
cd mobile-expo
npx.cmd expo start -c
```

Scan the QR code in the terminal using the **Expo Go** app on Android (or the Camera app on iOS).

- If LAN connection is blocked by Wi-Fi isolation, run with tunnel mode:
  ```powershell
  npx.cmd expo start -c --tunnel
  ```
- By default, native mobile connects to `https://civic-main-qqza.vercel.app`. To point Expo Go to your local Vite server (`http://<YOUR_PC_LAN_IP>:5173`) instead:
  ```powershell
  $env:EXPO_PUBLIC_WEB_URL="http://192.168.1.10:5173"
  npx.cmd expo start -c
  ```

### Mobile Phone Frame Preview in Laptop Browser

To test responsive mobile layouts (`360px`, `390px`, `412px`) inside your laptop browser pointing at local Vite (`http://localhost:5173`):

```powershell
cd mobile-expo
npx.cmd expo start --web
```

---

## 4. How to Build the Installable Android APK

### Option A — GitHub Actions (Recommended)

This repository includes [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml), which builds a release APK without needing Android Studio locally.

1. Push any changes inside `mobile-expo/**` to the `main` branch (or open the **Actions** tab on GitHub → **Build Android APK** → **Run workflow**).
2. Once the workflow finishes (~7–8 minutes), download the **`CivicTN-Android-APK`** artifact from the workflow summary (`mobile-expo/android/app/build/outputs/apk/release/app-release.apk`).

### Option B — Expo EAS Cloud Build

Configured in [`mobile-expo/eas.json`](mobile-expo/eas.json) (`preview` profile outputs `.apk`):

```powershell
cd mobile-expo
npx.cmd eas login
npx.cmd eas build -p android --profile preview
```

---

## 5. How to Deploy to Vercel

CivicTN runs as two coordinated Vercel deployments off the same repository (`main` branch):

### A. Deploy the Backend (`backend/` → e.g. `https://civic-main-three.vercel.app`)

1. In the Vercel Dashboard, click **Add New → Project** and import this repository.
2. Set **Root Directory** to `backend`.
3. Vercel automatically uses [`backend/vercel.json`](backend/vercel.json) routing all requests to `api/index.js` (`server.js` exports `app` and skips `app.listen()` when `VERCEL === '1'`).
4. Add all variables from [`backend/.env`](#backend-backendenv) in **Project Settings → Environment Variables** (`MONGODB_URI`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `GEMINI_API_KEY`, `CLOUDINARY_*`, `ANON_HMAC_SECRET`, `NOMINATIM_BASE_URL`, `FRONTEND_URL`).
5. Click **Deploy** and verify `https://<your-backend>.vercel.app/health` returns `{ "status": "ok" }`.

### B. Deploy the Frontend (`frontend/` → e.g. `https://civic-main-qqza.vercel.app`)

1. In the Vercel Dashboard, import the same repository as a second project with **Root Directory** set to `.` (repository root).
2. Root [`vercel.json`](vercel.json) builds the `frontend` Vite service cleanly.
3. Add these variables in **Project Settings → Environment Variables**:
   - `VITE_CLERK_PUBLISHABLE_KEY` = your Clerk publishable key (`pk_test_...` / `pk_live_...`)
   - `VITE_API_URL_PROD` = `https://<your-backend>.vercel.app/api`
   - `VITE_SOCKET_URL_PROD` = `https://<your-backend>.vercel.app`
4. Click **Deploy**.
5. *(Note: The frontend uses `HashRouter` (`/#/...`) so every client-side route, deep link, and Clerk callback works cleanly under Vercel `services` mode without 404 errors.)*

### C. Link Mobile Wrapper to Your Deployed URL

Update `PROD_WEB_URL` in [`mobile-expo/App.js`](mobile-expo/App.js) (or set `EXPO_PUBLIC_WEB_URL`) to your deployed frontend Vercel URL, then push to `main` to trigger automatic Vercel deployments and an updated GitHub Actions APK.
