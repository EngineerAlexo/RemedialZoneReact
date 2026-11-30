# Manual Test Guide (`TEST_GUIDE.md`)

This step-by-step guide covers testing **Remedial Zone** in your Windows desktop browser (Chrome/Edge), on your phone's browser over LAN, and on a physical Android device.

---

## 1. Starting the Web Dev Server & URLs

Run from `d:\PrivateFiles\RemedialZoneReact`:

```powershell
npx expo start --web --host lan
```

*(Or `npm run web`, which runs `node scripts/sync-web-raw.js && expo start --web --host lan` so `public/raw/` has all 140 HTML assets.)*

- **On this PC (Chrome / Edge):** `http://localhost:8081`
- **On your phone's browser (same Wi-Fi/LAN):** `http://10.140.8.66:8081` *(or `http://192.168.137.1:8081` if connected via Windows Mobile Hotspot)*

### Windows Firewall Fix (if the phone cannot load `http://10.140.8.66:8081`)

Run PowerShell **as Administrator** on Windows:

```powershell
New-NetFirewallRule -DisplayName "Expo Metro Dev 8081" -Direction Inbound -Protocol TCP -LocalPort 8081 -Action Allow -Profile Private,Domain
```

*(If your Wi-Fi network profile is set to Public instead of Private, replace `-Profile Private,Domain` with `-Profile Any` temporarily while testing, then remove the rule later with `Remove-NetFirewallRule -DisplayName "Expo Metro Dev 8081"`.)*

---

## 2. Production Web Bundle & Android APK Commands

- **Web static export:** `npx expo export --platform web` (outputs to `dist/`, including `dist/raw/`).
- **Android Debug APK (dev flavor `com.companyname.remedial_zone.dev`, app name `Remedial Zone Dev`):**
  ```powershell
  $env:ANDROID_HOME = "C:\Android\Sdk"
  $env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-17.0.18.8-hotspot"
  Set-Location android
  .\gradlew.bat assembleDebug
  ```
- **Android Release APKs / AAB (strict signing — keystore missing from disk on this PC):**
  1. Ensure your release keystore with SHA-256 `AC:82:55:53:E6:4B:C4:AC:3D:13:80:08:23:0B:D5:DC:4E:75:F0:3D:5A:7F:5D:63:3D:01:B4:92:C8:39:19:81` is saved at `D:\Private\keys\remedialzone-release.jks`.
  2. Copy `key.properties.example` to `android\key.properties` and fill in `storePassword` and `keyPassword`. Never commit `.jks` or `key.properties`.
  3. Verify the certificate fingerprint with `keytool`:
     ```powershell
     keytool -list -v -keystore D:\Private\keys\remedialzone-release.jks -alias androiddebugkey
     ```
  4. Build the universal release APK (covering `armeabi-v7a`, `arm64-v8a`, `x86`, and `x86_64`) and AAB:
     ```powershell
     Set-Location android
     .\gradlew.bat assembleRelease bundleRelease
     ```

---

## 3. Manual Per-Screen Verification Checklist

> Note: Automated Jest checks mocked Firebase/storage (`__tests__`). Live Firebase authentication, device rebind, Telegram external launch, and physical touch/back behavior must be verified manually below.

### Screen 1: Splash (`/splash`)
- **What you should see:** App logo and loading indicator for ~1–2 seconds, then automatic navigation to `/signup` (first launch), `/login` (registered user logged out), or `/home` (logged in & approved).
- **Web vs Android:** Identical startup logic. If your account is not approved on Firestore, Splash clears session or blocks entry.

### Screen 2: Sign Up (`/signup`)
- **What you should see:** Natural/Social Science stream selector, Full Name input, Email input, Password + Confirm Password, and locked **Invited By** field prefilled with `NAAFII`.
- **Actions to test:**
  1. Try submitting empty/mismatched passwords -> inline validation error.
  2. Submit valid email/password -> creates Firebase Auth user + Firestore `users` doc with `deviceId` and `isApproved: false`, shows account-created notice, and opens `/login` with email prefilled.
- **Web vs Android:** On phone LAN (`http://10.140.8.66:8081`, non-HTTPS context), device UUID falls back from `crypto.randomUUID` to `crypto.getRandomValues`/RFC4122 v4 hex without crashing.

### Screen 3: Login (`/login`) & Remember Me
- **What you should see:** Email & Password fields, **Remember Me** checkbox, **Forgot Password?**, **Sign In**, **Create Account**, payment info + bank copy tiles (`Telebirr`, `CBE`, `Awash Bank`), and **Verify Payment / Send Receipt** button.
- **Actions to test:**
  1. Log in as an unapproved user -> blocked with approval-pending message / payment verification route prompt.
  2. Log in with an approved account and **Remember Me** checked, sign out, reload -> email & password auto-fill.
  3. Copy Telebirr/CBE/Awash numbers -> confirmation toast/alert.
- **Web vs Android:** Password is saved in `expo-secure-store` (KeyStore encrypted) on Android, vs `localStorage` on web. Alerts use browser dialogs on web vs native `Alert` on Android.

### Screen 4: Single-Device Lock & Option A Migration
- **What you should see:**
  1. Log in on **Device/Browser 1** (e.g., Windows Chrome) with an approved account whose `migratedToV2` is unset -> succeeds once and stamps `migratedToV2: true` + `migratedToV2At` + new `deviceId`.
  2. Now try logging into the **same account** on **Device/Browser 2** (e.g., phone Chrome or Edge InPrivate) -> blocked with a single-device lock error!
  3. While logged in on Home, wait 15s (or trigger an admin unapprove/revoke in Admin Dashboard) -> session monitor detects revocation and signs out with the account-revoked dialog.
- **Web vs Android:** Different browser profiles have separate `localStorage` device IDs, making Chrome vs Phone browser ideal to test multi-device blocking.

### Screen 5: Home (`/home`), Drawer & Notifications
- **What you should see:** Header (`Remedial Zone` / `Your Learning Hub`), menu button, notification bell (with unread badge if unread notifications exist), Online Challenges button, Dark/Light theme toggle, stream card (`Natural Science Stream` or `Social Science Stream`), 5 feature cards (Courses, Telegram Channel `@remedialszone`, Chapter Notes, VIP Quizzes, Online Challenges), and 4 bottom tabs (`Home`, `Courses`, `Notes`, `VIP`).
- **Actions to test:**
  1. Open Notifications modal -> see notifications with clickable URLs; unread badge clears.
  2. Open Drawer -> test `Help And Support`, `Official Telegram Channel`, `About Us`, `Admin Portal`, and `Logout`.
  3. Toggle Dark/Light mode -> theme switches immediately and persists across reload.
- **Web vs Android:** On Android, hardware Back closes open Drawer/Notifications/Help modals before leaving Home. Both platforms preserve the legacy bottom-tab index quirk (active bottom indicator stays on the last tapped tab upon returning from Courses/Notes/VIP until Home is tapped).

### Screen 6: Courses (`/courses`) & PDF Viewer (`/pdf-viewer`)
- **What you should see:** Stream-filtered course list (Natural shows Maths, Biology, Chemistry, Physics, English; Social shows Maths, Geography, History, English), live search bar (`Search textbooks & modules...`).
- **Actions to test:**
  1. Search `'chem'` -> list filters live.
  2. Tap a course -> attempts download from GitHub Releases `v1.0`.
- **Web vs Android (CRITICAL DIFFERENCE):**
  - **On Web:** GitHub Releases (`github.com` / `release-assets.githubusercontent.com`) does not send `Access-Control-Allow-Origin` headers, so browser downloads fail cleanly with: *"Browser CORS policy blocked GitHub Releases PDF download on web. Use the Android build for direct downloads."* IndexedDB cache/viewer (`<iframe src={blobUrl} />`) still renders if a PDF is already cached in IndexedDB.
  - **On Android:** Downloads stream into private app storage with live progress, support Cancel, check online `HEAD` updates, and open natively inside `react-native-pdf` with `Page X of Y` and `1.0x–3.0x` zoom. (Both Natural & Social Math map to `Maths.pdf` as in legacy.)

### Screen 7: Chapter Notes (`/notes`, `/chapter`)
- **What you should see:** Stream-matched subjects (Natural: Physics, Biology, Chemistry, Maths, English; Social: Maths, Geography, History, English), expanding chapter accordion lists.
- **Actions to test:**
  1. Tap any chapter -> opens `/chapter` rendering the bundled HTML note cleanly.
  2. Note `Geography Chapter 2` renders the legacy 213-byte placeholder (`GeographyChapter2.html`); missing files show the styled HTML error page.
- **Web vs Android:** Uses `<iframe src="/raw/..." />` from `public/raw/` / `dist/raw/` on web vs `react-native-webview` loading `assets/raw/` on Android.

### Screen 8: VIP Quizzes (`/vip`, `/quiz`)
- **What you should see:** Subject list with Mid & Final exam buttons (plus stream-specific unit/topic quizzes).
- **Actions to test:**
  1. Tap an exam -> opens `/quiz` with interactive HTML multiple-choice quiz.
  2. Check that missing HTML quiz paths show an empty body + error alert (preserved 1:1 legacy defect).
- **Web vs Android:** Uses `<iframe src="/raw/..." />` on web vs `react-native-webview` on Android.

### Screen 9: Online Challenges (`/challenges`, `/challenge-detail`)
- **What you should see:** Filter chips (`All`, `Upcoming`, `Live`, `Ended`), challenge cards, stream badges.
- **Actions to test:**
  1. Open an active/live challenge -> answer MCQs, submit, verify client-side score calculation and email-keyed Firestore submission (`challenge_submissions`).
  2. Check leaderboard/rankings view.
- **Web vs Android:** Identical Firestore REST calls (CORS verified working for `firestore.googleapis.com`).

### Screen 10: Payment Verification (`/payment-verification`) & Telegram Links
- **What you should see:** Account status lookup, pending verification queue notice/retry banner, payment method details, copyable bank details, and Telegram deep-link actions (`@haile_yilma` / admin contact & `@remedialszone`).
- **Web vs Android:** Telegram URLs open in a new tab on web (`window.open(..., '_blank', 'noopener,noreferrer')`) vs system intent/Telegram app on Android; receipt share falls back to text/link copy on web.

### Screen 11: Admin Portal (`/admin-login`, `/admin-dashboard`)
- **What you should see:** Admin sign-in screen (`/admin-login`), then dashboard tabs/filters (`All`, `Approved`, `Pending`), search, bulk selection checkboxes, Approve / Reject / Edit / Delete actions, Inviters (`NAAFII`, etc.) modal, and Challenges Manager modal (create/edit challenges, bulk-paste MCQs, inspect submissions).
- **Actions to test:**
  1. Sign in as admin -> user list loads from Firestore `users`.
  2. Filter `Pending`, approve or toggle a test student -> reflects immediately on reload and triggers session approval/revocation for that student.
  3. Sign out from Admin Dashboard -> clears `AdminUserId` and returns to `/admin-login` (protected route `/admin-dashboard` blocks direct URL access).
- **Web vs Android:** Identical Firestore REST calls. Note deleting a user removes the Firestore `users/{uid}` document only (legacy behavior).
