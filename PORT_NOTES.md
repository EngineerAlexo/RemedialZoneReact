# Port Notes (`PORT_NOTES.md`)

This document tracks legacy Flutter defects preserved 1:1, excluded dead code, allowed deviations, web-platform limitations (CORS, non-private storage, `localStorage`), device-rebind security risks, and release/signing caveats for the port from `D:/Private/RemedialZone` (read-only Flutter app) to `d:/PrivateFiles/RemedialZoneReact` (Expo SDK 58 / React Native + Web).

---

## 1. Allowed Deviations (Only Two + Platform Web Shims)

1. **Remembered Password Storage (`expo-secure-store` on Android, `localStorage` on Web):**
   - **Legacy (`lib/services/user_session_state.dart`, `lib/views/login_page.dart`, `lib/views/sign_up_page.dart`):** Stores `RememberPassword` in plaintext inside `SharedPreferences`.
   - **Android RN Port (`src/services/secureStorage.native.ts`):** Preserves the identical "Remember Me" UX and auto-fill behavior, storing `RememberPassword` in `expo-secure-store` (Android KeyStore-backed encrypted storage).
   - **Web Adapter (`src/services/secureStorage.web.ts`):** Because `expo-secure-store` is unavailable on web, `localStorage` stores `RememberPassword` in the browser. Any script or user with access to the browser profile/DevTools can inspect `localStorage`; users on shared browsers should leave "Remember Me" unchecked.

2. **Device ID & `migratedToV2` Migration (`Option A`):**
   - **Legacy (`lib/services/device_service.dart`, `lib/services/user_security_service.dart`):** Generates a random UUID v4 once and stores it in Flutter `SharedPreferences` (`device_unique_id`). Because the React Native / Web app cannot read Flutter's `SharedPreferences`, returning approved users generate a new UUID.
   - **Device ID generation on insecure HTTP LAN (`src/services/deviceService.ts`):** On Android Chrome/Safari via `http://<LAN-IP>:8081`, `window.crypto.randomUUID` is unavailable because the origin is not a secure context (`https://` or `localhost`). `createDeviceUuid()` uses `ExpoCrypto.randomUUID()` when available and falls back to `crypto.getRandomValues()` or RFC 4122 v4 hex generation via `Math.random()`.
   - **Option A One-Time Rebind (`src/services/userSecurityService.ts`):** On first login in the new app, if `users/{uid}.migratedToV2` is `false` or absent and the stored `deviceId` differs from the new device ID, the app accepts the new `deviceId` once, sets `migratedToV2: true` with `migratedToV2At` (UTC ISO timestamp) and `previousDeviceId`, and enforces single-device locking on subsequent logins.
   - **Abuse Risk Documented:**
     - *Account sharing before `migratedToV2` is set:* An approved user still logged into the legacy Flutter app (where `migratedToV2` is unset) could share credentials with a second device running the new app to trigger the one-time rebind and run concurrently until the legacy client re-validates or logs out.
     - *Client-side trust without Firestore rule enforcement:* New RN signups also stamp `migratedToV2: true` and `migratedToV2At` on first device registration, but `firestore.rules` still allows client writes to `users/{uid}`. Lock `firestore.rules` so clients cannot reset `migratedToV2` back to `false` or overwrite `deviceId` once `migratedToV2 == true`.

3. **Cross-Platform Web Adapters (`*.web.ts(x)` / `*.native.ts(x)`):**
   - **HTML notes & quizzes (`src/components/HtmlContentView.web.tsx`):** Uses `<iframe src="/raw/..." />` (same-origin static assets synced from `assets/raw/` -> `public/raw/` via `scripts/sync-web-raw.js` and `dist/raw/` on export, avoiding passing 140 files / 73.31 MB through JS memory) vs `react-native-webview` on Android (`src/components/HtmlContentView.native.tsx`).
   - **PDF viewer (`src/components/PdfViewer.web.tsx` vs `PdfViewer.native.tsx`):** On web, renders PDFs from IndexedDB blob URLs inside a browser `<iframe src={blobUrl} />` (plus "Open in New Tab" fallback) instead of native `react-native-pdf`. Native Android retains `Page X of Y`, pinch/button zoom (`1.0x–3.0x`), and page counter controls.
   - **Course PDF offline storage (`src/services/coursePdfStorage.web.ts` vs `coursePdfStorage.native.ts`):** On Android, downloads PDFs privately into app document storage (`expo-file-system` / `react-native-blob-util` compatible directory). On web, stores blobs in IndexedDB (`remedial_zone_courses` object store). **Security warning:** IndexedDB on web is **NOT private storage** — anyone using DevTools or the same browser profile can read/export cached blobs.
   - **GitHub Releases CORS blocker on Web (`coursePdfStorage.web.ts`, `app/courses.tsx`):** Verified live from Node with `Origin: http://localhost:8081`: `https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/Maths.pdf` returns `302` (`Access-Control-Allow-Origin: null`) redirecting to `https://release-assets.githubusercontent.com/...` which returns `200` (`Access-Control-Allow-Origin: null`). Browsers block client `fetch()` reads from GitHub Releases due to missing CORS headers. The endpoint URL is preserved verbatim per Golden Rule; on web, `courses.tsx` surfaces a clear in-app error (`Browser CORS policy blocked GitHub Releases PDF download on web. Use the Android build for direct downloads.`), while Android downloads work natively.
   - **Firestore REST CORS on Web:** Verified live from `Origin: http://localhost:8081`: `https://firestore.googleapis.com/v1/projects/remedialcontrol/databases/(default)/documents/notifications` returns `200` with `Access-Control-Allow-Origin: http://localhost:8081`.
   - **External Telegram links & Alerts (`externalLinks.web.ts`, `appAlert.web.ts`, `paymentShare.web.ts`):** Opens `https://t.me/...` in a new browser tab, uses browser `window.alert`/`window.confirm` and inline feedback, and falls back to clipboard/Telegram launch on web where native receipt file sharing does not apply.

---

## 2. Signing, Keystore & In-Place Upgrade Caveats

- **Legacy signing history (`D:/Private/RemedialZone/android/app/build.gradle.kts` & `RemedialzoneV2.apk`):**
  - Legacy Flutter release builds had no `key.properties` and fell back to `debug.keystore` with certificate SHA-256:
    `AC:82:55:53:E6:4B:C4:AC:3D:13:80:08:23:0B:D5:DC:4E:75:F0:3D:5A:7F:5D:63:3D:01:B4:92:C8:39:19:81` (created Nov 25, 2026).
- **Strict release signing in React Native (`plugins/withRemedialZoneAndroid.js`):**
  - Release Gradle tasks (`assembleRelease`, `bundleRelease`) **fail immediately** if `android/key.properties` or the referenced `.jks` keystore is missing (debug signing fallback is disabled for release builds).
  - **Current machine state:** `D:\Private\keys\` exists but contains no `.jks` file, and neither `key.properties` nor `android/key.properties` exists on disk. Therefore only the **debug APK** (`applicationId: com.companyname.remedial_zone.dev`, app name `Remedial Zone Dev`) was built in this run.
  - **Before publishing a release APK/AAB:** Place the release keystore matching SHA-256 `AC:82:55:53:E6:4B:C4:AC:3D:13:80:08:23:0B:D5:DC:4E:75:F0:3D:5A:7F:5D:63:3D:01:B4:92:C8:39:19:81` at `D:\Private\keys\remedialzone-release.jks`, copy `key.properties.example` to `android/key.properties` (never committed), verify `keytool -list -v` SHA-256 matches, then run Gradle `assembleRelease` and `bundleRelease`.
  - **In-place upgrade impact:** Phones with a legacy APK signed by an older certificate cannot upgrade in-place over `com.companyname.remedial_zone` (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`); they must uninstall first (wiping local preferences/cached PDFs while keeping Firestore account data intact).

---

## 3. Excluded Dead Code (Not Ported)

- `lib/services/pdf_launcher_service.dart`, `pdf_launcher_io.dart`, `pdf_launcher_web.dart`, `pdf_launcher_stub.dart`, and the unused `open_file` launcher flow — never called in Flutter views (`CoursesPage` always navigates to `PdfViewerPage`).
- Legacy Flutter `.dart` web/stub shims (`html_content_view_stub.dart`, `pdf_view_stub.dart`, etc.) — replaced by Expo React Native `*.native.tsx` / `*.web.tsx` platform adapters.
- `assets/raw/AboutAssets.txt` — leftover .NET MAUI readme (657 bytes); retained inside `assets/raw/` only because raw assets are copied verbatim (`TODO(phase-2)`).

---

## 4. Legacy Bugs, Security Issues & Oddities Preserved 1:1 (Log Only — Do Not Alter Until Post-Port)

1. **Open `firestore.rules` & unauthenticated client REST calls (`firestore.rules:7-24`, `admin_service.dart`, `challenge_service.dart`, `user_security_service.dart`):**
   - `users`, `notifications`, `challenges`, and `challenge_submissions` allow public read/write without `Authorization: Bearer <idToken>`.
   - *Suggested fix:* Send Firebase Auth `idToken` on all REST requests, retire unauthenticated clients, and restrict `firestore.rules`.
2. **Bundled unoptimized assets (`assets/raw/` = 73.31 MB across 140 files; `assets/` images = 5.50 MB):**
   - Includes `GeographyChapter2.html` (213-byte placeholder stub) and 8 unlinked exam HTML files.
   - *Suggested fix:* Host HTML/exams remotely (GitHub Releases / Firebase Storage) and compress/WebP-convert images.
3. **SignUp Full Name field validated but never saved (`lib/views/sign_up_page.dart:429-443`, `lib/services/firestore_service.dart:36-78`):**
   - Requires non-empty Full Name on sign up, then clears it without writing it to `users/{uid}` in Firestore.
   - *Suggested fix:* Persist `fullName` in `UserModel` and `createUserDocumentAsync`.
4. **`SplashPage` skips `deviceId` check & maps HTTP `403`/non-404 to `networkError` (`lib/views/splash_page.dart:54-98`, `lib/services/firestore_service.dart:152`):**
   - Auto-login allows cached `IsLoggedIn` sessions into `/home` if account status check fails offline or returns 403, without rechecking `deviceId`.
   - *Suggested fix:* Validate `deviceId` during startup when online and handle HTTP `401`/`403` explicitly.
5. **Bottom nav active tab highlight stays sticky on Home (`lib/views/home_page.dart`):**
   - Pressing Courses/Notes/VIP in the bottom navigation updates the active index before pushing the route and never resets it back to `0` when popping back to Home.
   - *Suggested fix:* Highlight based on active focus/route rather than pre-push state (`activeBottomIndex = 0` on Home focus).
6. **Natural & Social Math both map to `Maths.pdf` (`lib/views/courses_page.dart`):**
   - Both `Remedial Mathematics (Natural)` and `Remedial Mathematics (Social)` point to `v1.0/Maths.pdf` (`fileName: 'Maths.pdf'`), so downloading one shows both as cached.
   - *Suggested fix:* Split into distinct filenames (`Natural_Maths.pdf` / `Social_Maths.pdf`) if separate textbooks are uploaded.
7. **`QuizPage` shows an empty view on asset failure (`lib/views/quiz_page.dart`):**
   - When an HTML quiz asset is missing or fails to load, the body renders blank with only an error dialog rather than a fallback HTML error page (unlike `ChapterPage`, which renders a styled HTML error card).
   - *Suggested fix:* Mirror `ChapterPage`'s fallback error view inside `QuizPage`.
8. **Client-side challenge scoring & email-keyed submissions (`lib/services/challenge_service.dart`, `lib/views/challenge_detail_page.dart`):**
   - Quiz answers are downloaded to the client, scored client-side, and submitted directly under an email-sanitized document ID (`submitChallengeResponse`) without server-side grading or duplicate/tamper prevention.
   - *Suggested fix:* Grade submissions via Cloud Functions / server endpoint and key submissions by Firebase Auth `uid`.
9. **`AdminLoginPage` hard-coded credentials & unauthenticated admin queries (`lib/views/admin_login_page.dart`, `lib/services/admin_service.dart`):**
   - Admin login checks local/static credential logic and issues direct Firestore REST mutations without Firebase Custom Claims / admin auth tokens.
   - *Suggested fix:* Replace static admin credentials with Firebase Auth custom claims (`admin: true`) enforced in `firestore.rules`.
10. **`AdminDashboard` search/filter + delete edge cases (`lib/views/admin_dashboard_page.dart`, `lib/services/admin_service.dart`):**
    - Account deletion removes Firestore `users/{uid}` without deleting the corresponding Firebase Authentication user (no Admin SDK on client), so the deleted user can still trigger Firebase Auth password reset/errors.
    - *Suggested fix:* Trigger a Cloud Function to delete the Firebase Auth account alongside the Firestore document.
