# Remedial Zone — 1:1 Flutter-to-React Native (Expo) Port Plan (`PORT_PLAN.md`)

> **Mode:** Planning Phase (no code written; `d:/Private/RemedialZone` untouched and strictly read-only).
> **Reference Inputs:**
> - Source Flutter codebase: `d:/Private/RemedialZone`
> - Discovery report: `UNDERSTANDING.md`
> - Target directory: `d:/Private/RemedialZone_RN` (new git repository)

---

## 1. Scope & Ground Rules

* **1:1 Behavioral Port:** Preserve every screen, UI flow, copy string (including English/Afaan Oromoo/Amharic text, bank details, Telegram handles, referral channels), timer (`10 s` session monitor, `15 s` notification check), REST endpoint, query payload, Firestore collection/field name, and data shape.
* **Legacy Defects Preserved (Logged in `PORT_NOTES.md`, NOT Fixed):**
  * Open `firestore.rules` and unauthenticated REST calls (`AdminService`, `ChallengeService`, `UserSecurityService`, `UserSessionMonitorService`).
  * Client-side challenge scoring with `correctOptionIndex` sent to client.
  * `ChallengeDetailPage` reading `CurrentUser` (email) instead of `CurrentUserUid` (`challenge_detail_page.dart:58`).
  * `SignUpPage` validating Full Name without persisting it (`sign_up_page.dart:429`).
  * `HomePage` bottom tab highlight remaining on pushed tab index after `pop` (`home_page.dart:135-154`).
  * `GeographyChapter2.html` remaining a 213-byte C# stub (`assets/raw/GeographyChapter2.html`).
  * `CoursesPage` pointing both Natural and Social Math to `Maths.pdf` (`courses_page.dart:55,97`).
  * `QuizPage` rendering empty view on asset load error (`quiz_page.dart:42-61`).
  * `SplashPage` skipping `validateDeviceAsync` and ignoring `403` as `networkError`.
* **Out of Scope:** GitHub JSON/Release dynamic content system, SQLite metadata DB, new Exam/FAQ tabs, Cloud Functions, `firestore.rules` changes, asset optimization (`assets/raw/` and root images copied verbatim with `TODO(phase-2)`).
* **Only Allowed Deviations:**
  1. **Remembered Password:** Stored in `expo-secure-store` instead of plaintext AsyncStorage.
  2. **Device ID Migration:** New UUID generated on RN side; returning-user handling per your confirmed choice of **(A)** (`migratedToV2` one-time rebind with timestamp) vs. **(B)** (manual admin reset)—both documented in `PORT_NOTES.md` with abuse analysis.

---

## 2. Library Choices & Justifications

| Need | Choice | Justification (Size, Parity, Offline, Expo Dev Build) |
| --- | --- | --- |
| **Framework & Runtime** | **Expo SDK (latest stable, SDK 58 / RN 0.88)** + **TypeScript (`strict: true`)** + **Hermes** | Required by spec; Hermes gives smaller JS bytecode and fast cold start on Android. |
| **Navigation** | **`expo-router`** | Required by spec; supports URL/query params (`/login?email=...`, `/chapter?file=...&title=...`, `/challenges/[id]`), auth/admin redirects, horizontal slide transitions, and Android hardware back handling. |
| **HTTP / Firebase REST** | **Built-in `fetch`** | Zero extra bundle weight; exact 1:1 parity with Flutter `http` calls to Identity Toolkit & Firestore REST APIs. |
| **Key-Value Storage** | **`@react-native-async-storage/async-storage`** + **`expo-secure-store`** | `AsyncStorage` mirrors `SharedPreferences` keys; `expo-secure-store` encrypts `RememberPassword` via Android KeyStore. |
| **Private File Storage & Downloads** | **`expo-file-system`** | Stores downloaded course PDFs in private app document storage (`${documentDirectory}courses/`), supports `.part` temp files, progress callbacks, cancellation (`DownloadResumable`), and deletion. |
| **HTML Viewer (Notes & Quizzes)** | **`react-native-webview`** + Android native asset copy plugin (`file:///android_asset/raw/...`) | Required by spec; loading bundled HTMLs via `file:///android_asset/raw/<file>` avoids passing 10 MB HTML strings (`MathematicsChapter4.html`, `PhysicsChapter13.html`) over the JS-to-native bridge and avoids duplicating assets in Metro. |
| **Native PDF Viewer** | **`react-native-pdf`** + **`react-native-blob-util`** + **`@config-plugins/react-native-pdf`** + **`@config-plugins/react-native-blob-util`** | Renders Android PDFs natively offline from `file://` URIs (via PdfiumAndroid); supports pinch + programmatic zoom (`scale`, `minScale: 1.0`, `maxScale: 3.0`), continuous vertical scroll, `onLoadComplete` (page count), `onPageChanged` (current page), and `onError`. Size cost: ~5–8 MB native `.so` per ABI, minimized via ABI splits (`arm64-v8a`, `armeabi-v7a`) and R8. *(Alternative `expo-pdf` does not exist as an official core viewer; WebView cannot reliably render offline local PDFs on Android without PDF.js bloat.)* |
| **Animations** | **Built-in RN `Animated` API (`useNativeDriver: true`)** | Reproduces `BouncingWidget` (0.97 scale, 100ms), `ShimmerBox`/`ShimmerListCard` pulse, and `StaggeredListItem` (375ms slide+fade) with **0 KB** of extra native `.so` weight (avoiding `react-native-reanimated` native bloat). |
| **Fonts & Icons** | **`expo-font`** + **`@expo-google-fonts/plus-jakarta-sans`** + **`@expo/vector-icons`** (`MaterialIcons`) | Exact match for `GoogleFonts.plusJakartaSans` and Flutter `Icons.*` (`rounded`/`outlined`). |
| **Connectivity, Clipboard, Sharing, Image Picker, Links, UUID** | **`@react-native-community/netinfo`**, **`expo-clipboard`**, **`expo-sharing`**, **`expo-image-picker`**, **`expo-linking`**, **`uuid` / `expo-crypto`** | Direct 1:1 replacements for `connectivity_plus`, `Clipboard`, `share_plus`, `image_picker`, `url_launcher`, and `uuid`. |
| **Build & Size Optimization** | **`expo-build-properties`** + Android Gradle `splits.abi` (`arm64-v8a`, `armeabi-v7a`), `enableProguardInReleaseBuilds` (R8), `enableShrinkResourcesInReleaseBuilds`, no `x86`/`x86_64` | Produces both split release APKs and release AAB with release keystore signing. |
| **Linting, Formatting & Testing** | **`eslint`**, **`prettier`**, **`typescript`**, **`jest`**, **`@testing-library/react-native`** | Enforces `strict` TS, clean lint/format, service request/response parity unit tests, and the end-to-end UI smoke test. |

---

## 3. Flutter-to-React-Native File Mapping

### A. App Entry, Config, Theme & Routing
| Legacy Flutter File | Target RN (Expo) File | Notes |
| --- | --- | --- |
| `lib/main.dart` | `app/_layout.tsx` | `ThemeProvider`, session monitor hook, `onRevokeAccess` dialog + router reset to `/login`, font loading, `Stack` transitions. |
| `lib/config/firebase_config.dart` | `src/config/firebaseConfig.ts` | Reads `EXPO_PUBLIC_FIREBASE_API_KEY` & `EXPO_PUBLIC_FIREBASE_PROJECT_ID` from `.env` (`.env.example` committed, `.env` gitignored). |
| `lib/providers/theme_provider.dart` | `src/providers/ThemeProvider.tsx` | `system` / `light` / `dark` persisted in `AsyncStorage` (`app_theme_mode`). |
| `lib/theme/app_theme.dart` | `src/theme/appTheme.ts` | Exact `AppColors`, `AppRadius`, `AppSpacing`, light/dark palettes, gradients, `PlusJakartaSans` typography styles. |
| `lib/routing/app_router.dart` | `app/*.tsx` + `src/routing/routeGuard.ts` | Exact routes (`/splash`, `/login`, `/signup`, `/payment-verification`, `/home`, `/courses`, `/notes`, `/vip`, `/chapter`, `/quiz`, `/pdf-viewer`, `/admin-login`, `/admin-dashboard`, `/challenges`, `/challenge-detail`, `/challenges/[id]`) + identical redirect logic. |

### B. Models & Services
| Legacy Flutter File | Target RN (Expo) File | Notes |
| --- | --- | --- |
| `lib/models/user_model.dart` | `src/models/userModel.ts` | `fromFirestore` / `toFirestoreFields` REST field mapping (+ `migratedToV2` / timestamp if Option A confirmed). |
| `lib/models/challenge_model.dart` | `src/models/challengeModel.ts` | `ChallengeQuestion`, `ChallengeModel` (including title keyword stream inference), `ChallengeSubmissionModel`. |
| `lib/services/firebase_auth_service.dart` | `src/services/firebaseAuthService.ts` | `registerAsync`, `loginAsync` over `identitytoolkit.googleapis.com/v1/accounts:`. |
| `lib/services/firestore_service.dart` | `src/services/firestoreService.ts` | `createUserDocumentAsync`, `getUserDocumentWithDetailsAsync`, `getUserDocumentAsync`, `checkUserAccountStatusAsync`. |
| `lib/services/admin_service.dart` | `src/services/adminService.ts` | All 10 user query/approve/reject/bulk/update/delete methods + `BulkActionResult`. |
| `lib/services/challenge_service.dart` | `src/services/challengeService.ts` | All 11 challenge, submission, and notification REST methods. |
| `lib/services/device_service.dart` | `src/services/deviceService.ts` | UUID v4 persisted in `AsyncStorage` (`device_unique_id`). |
| `lib/services/user_security_service.dart` | `src/services/userSecurityService.ts` | `checkApprovalAsync`, `validateDeviceAsync`, `registerDeviceAsync` (+ Option A/B handling). |
| `lib/services/login_guard.dart` | `src/services/loginGuard.ts` | `validateUserAccess`. |
| `lib/services/user_session_state.dart` | `src/services/userSessionState.ts` | Exact AsyncStorage keys + **`RememberPassword` in `expo-secure-store`**. |
| `lib/services/user_session_monitor_service.dart` | `src/services/userSessionMonitorService.ts` | 10s interval poll + `AppState` active recheck + revocation callback. |
| `lib/services/course_pdf_service.dart` | `src/services/coursePdfService.ts` | Private `${documentDirectory}courses/`, `.part` download, cancel token, `HEAD` metadata check, formatted size, delete. |
| `lib/services/payment_telegram_helper.dart` | `src/services/paymentTelegramHelper.ts` | Message formatting, clipboard, Telegram URL launch, image share sheet. |
| `lib/services/payment_verification_queue.dart` | `src/services/paymentVerificationQueue.ts` | `AsyncStorage` queue (`payment_verify_pending_json`), NetInfo check, flush & screenshot delete. |
| *(Dead code excluded)* | *(Documented in `PORT_NOTES.md` only)* | `pdf_launcher_service.dart`, `pdf_launcher_io.dart`, `pdf_launcher_web.dart`, `pdf_launcher_stub.dart`, `open_file`. |

### C. Views & Components
| Legacy Flutter File | Target RN (Expo) File | Notes |
| --- | --- | --- |
| `lib/views/splash_page.dart` | `app/splash.tsx` | Animated logo/fade/scale, 1800ms delay, `checkUserAccountStatusAsync`, revocation alert, stream sync, redirect. |
| `lib/views/sign_up_page.dart` | `app/signup.tsx` | Form validation, Natural/Social cards with `natural.png`/`social.jpg`, invitation channel modal, header tap -> `/admin-login`. |
| `lib/views/login_page.dart` | `app/login.tsx` | Remember Me (SecureStore password), payment info card (250 ETB, Telebirr/CBE/Awash copy chips, EN/OM/AM cards), admin quick-login, support chips. |
| `lib/views/payment_verification_page.dart` | `app/payment-verification.tsx` | Recipient toggle (`@codecraftethiopia`, `@remedialzonesupport`), txn ID, gallery picker -> private `payment_cache`, offline queue, Telegram submit. |
| `lib/views/home_page.dart` | `app/home.tsx` | Header gradient, unread notifications badge (15s poll + link parsing), drawer (Help, Telegram, About, Admin, Logout), stream banner, 5 nav cards, bottom nav. |
| `lib/views/courses_page.dart` | `app/courses.tsx` | 8 hardcoded courses filtered by stream, search, cache/update status, progress modal with cancel, options bottom sheet. |
| `lib/views/pdf_viewer_page.dart` + `pdf_view_mobile.dart` | `app/pdf-viewer.tsx` + `src/components/PdfViewer.tsx` | Page indicator (`Page X of Y`), zoom in/out (`1.0`–`3.0`), retry on error, offline `file://` loading. |
| `lib/views/notes_page.dart` | `app/notes.tsx` | Stream-filtered expandable subject cards + chapter rows -> `/chapter`. |
| `lib/views/chapter_page.dart` + `html_content_view_mobile.dart` | `app/chapter.tsx` + `src/components/HtmlContentView.tsx` | `MidExam`/`FinalExam` fallback, styled HTML error page, `WebView` with JS enabled. |
| `lib/views/vip_page.dart` | `app/vip.tsx` | Stream-filtered expandable VIP subject cards with `PRO` badges -> `/quiz`. |
| `lib/views/quiz_page.dart` | `app/quiz.tsx` | Loads `{Prefix}QuizChapter{N}.html` into `HtmlContentView`, matching `QuizPage` error dialog. |
| `lib/views/challenge_page.dart` | `app/challenges.tsx` | Connectivity check, active challenges fetch, stream filter chips, pull-to-refresh. |
| `lib/views/challenge_detail_page.dart` | `app/challenge-detail.tsx` + `app/challenges/[id].tsx` | Single-attempt check, MCQ form, confirm dialog, client-side scoring, result card. |
| `lib/views/admin_login_page.dart` | `app/admin-login.tsx` | Role == `admin` & `isApproved` check, saves `AdminUserId` + session. |
| `lib/views/admin_dashboard_page.dart` | `app/admin-dashboard.tsx` + `src/components/admin/*` | Metrics, Agent Inviters modal, search/status filters, select-all/bulk approve/reject/delete bar, user edit/delete, push notification dialog, challenges CRUD + bulk paste + submissions leaderboard. |
| `lib/widgets/motion/*` | `src/components/motion/*` | `BouncingWidget.tsx`, `ShimmerLoading.tsx`, `StaggeredListItem.tsx`. |
| *(Web/stub platform files)* | *(Documented in `PORT_NOTES.md` only)* | `html_content_view_stub.dart`, `html_content_view_web.dart`, `pdf_view_stub.dart`, `pdf_view_web.dart`. |

---

## 4. Phased Build Plan

Each phase ends with: `tsc --noEmit` (`strict`), `eslint`, `prettier --check`, Jest unit/smoke tests, a short walkthrough, and a small conventional commit. **Hard stops after Phase 2 and Phase 5.**

1. **Phase 1 — Project Setup, Theme & Routing:**
   * Initialize `d:/Private/RemedialZone_RN` (git repo, Expo latest stable SDK, TS `strict`, ESLint, Prettier, `.env` + `.env.example`, Jest + RNTL).
   * Copy `assets/raw/` and `assets/{app_icon.png,natural.png,social.jpg}` verbatim with `TODO(phase-2)` note; add Android config plugin to expose `assets/raw/` in `android_asset/raw/` and configure app icon/splash (`com.companyname.remedial_zone`).
   * Port `AppTheme`, `ThemeProvider`, motion primitives, and `app/` Expo Router skeleton with guard logic and Android back handling.
2. **Phase 2 — Auth, Session Monitor & Device Lock** *(STOP AFTER THIS PHASE)*:
   * Port `UserModel`, `FirebaseConfig`, `FirebaseAuthService`, `FirestoreService`, `DeviceService`, `UserSecurityService`, `LoginGuard`, `UserSessionState` (`expo-secure-store` for `RememberPassword`), `UserSessionMonitorService` (10s poll).
   * Port `Splash`, `SignUp`, and `Login` screens + Jest tests asserting exact REST payloads/responses for every auth/security/session service.
3. **Phase 3 — Home, Courses & Native PDF Viewer:**
   * Port `HomePage` (drawer, notifications 15s poll + URL link detection, theme toggle, stream banner, nav cards, bottom nav), `CoursePdfService`, `CoursesPage` (download dialog, cancel, `HEAD` update check, delete), and `PdfViewerPage` (`react-native-pdf`).
   * Add Jest tests for `CoursePdfService` and notification parsing.
4. **Phase 4 — Notes, VIP Quizzes & HTML Viewer:**
   * Port `HtmlContentView` (`react-native-webview`), `NotesPage`, `ChapterPage`, `VipPage`, and `QuizPage`.
   * Verify offline HTML/JS/CSS rendering (including `GeographyChapter2.html` stub parity and `MidExam`/`FinalExam` fallback).
5. **Phase 5 — Challenges & Payment Verification** *(STOP AFTER THIS PHASE)*:
   * Port `ChallengeModel`, `ChallengeService`, `ChallengePage`, `ChallengeDetailPage` (`/challenge-detail` and `/challenges/:id`), `PaymentTelegramHelper`, `PaymentVerificationQueue`, and `PaymentVerificationPage`.
   * Add Jest parity tests for `ChallengeService` and `PaymentVerificationQueue`.
6. **Phase 6 — Admin Login & Admin Dashboard:**
   * Port `AdminService`, `AdminLoginPage`, and `AdminDashboardPage` (user list, filters, Agent Inviters, bulk actions, Edit/Delete, notifications broadcast, challenge CRUD + bulk paste + submissions leaderboard) + Jest tests for `AdminService`.
7. **Phase 7 — Polish, Smoke Test, Size Optimization & Release Build:**
   * Implement full smoke test (sign up -> log in -> open note -> download course PDF -> open PDF).
   * Audit touch targets (>= 48dp) and Android hardware back navigation across all screens/modals.
   * Configure Android R8 minification, resource shrinking, `arm64-v8a` + `armeabi-v7a` ABI splits (no `x86`/`x86_64`), keystore release signing, build split APKs + universal APK + AAB, verify `PORT_NOTES.md`, `SIZE_REPORT.md`, `README.md`, and complete parity checklist with evidence.

---

## 5. Parity Checklist Template (Completed with Evidence in Phase 7)

- [ ] **P01** Splash animation, 1800ms delay, Firestore approval/deletion check, stream sync, route decision (`splash.tsx`)
- [ ] **P02** SignUp validation, Natural/Social cards, invitation picker, Auth+Firestore creation, login redirect (`signup.tsx`)
- [ ] **P03** Login validation, Remember Me (`expo-secure-store`), approval + device lock check, payment card (250 ETB, 3 bank copy tiles, 3 languages), support links (`login.tsx`)
- [ ] **P04** 10s `UserSessionMonitorService` polling + app resume recheck + forced logout dialog (`userSessionMonitorService.ts`)
- [ ] **P05** Device lock UUID persistence + `migratedToV2` decision (`deviceService.ts`, `userSecurityService.ts`)
- [ ] **P06** Home header, 15s notifications poll + clickable URLs, drawer, stream banner, nav cards, bottom nav (`home.tsx`)
- [ ] **P07** Courses search, stream filter, private download with progress/cancel, `HEAD` update check, delete (`courses.tsx`, `coursePdfService.ts`)
- [ ] **P08** Built-in offline PDF viewer with page indicator, zoom `1.0`–`3.0`, error retry (`pdf-viewer.tsx`)
- [ ] **P09** Notes stream-filtered expandable subjects & offline WebView HTML chapters (`notes.tsx`, `chapter.tsx`)
- [ ] **P10** VIP stream-filtered expandable quiz subjects (`PRO` badges) & offline WebView HTML quizzes (`vip.tsx`, `quiz.tsx`)
- [ ] **P11** Challenges offline guard, stream filter chips, single-attempt check, submission, score card (`challenges.tsx`, `challenge-detail.tsx`)
- [ ] **P12** Payment verification recipient picker, screenshot cache, offline queue, Telegram deep link + share sheet (`payment-verification.tsx`)
- [ ] **P13** Admin login (`role === 'admin'` & `isApproved`) and full Admin Dashboard (metrics, agents, bulk actions, notifications, challenges CRUD/bulk-paste/leaderboard) (`admin-login.tsx`, `admin-dashboard.tsx`)
- [ ] **P14** Light/Dark/System theme persistence + `BouncingWidget`, `ShimmerBox`/`ShimmerListCard`, `StaggeredListItem` animations
- [ ] **P15** Release APK/AAB size optimization (Hermes, R8, resource shrinking, no `x86`, per-ABI APKs + AAB) & `SIZE_REPORT.md`

---

## 6. Open Questions Before Starting Phase 1

1. **Device ID Migration Choice (Required Placeholder in Prompt):**
   * Confirm **(A)** — on first login in the new app, if `deviceId` differs and `migratedToV2` is false/absent, accept the new `deviceId` once, set `migratedToV2: true` with a timestamp (`migratedToV2At`), then enforce normally — vs. **(B)** — no automatic rebind; admins reset `deviceId` manually. *(Note: earlier you selected A; please confirm A vs B here so Phase 2 implements the exact rule.)*

2. **Node.js & JDK Environment on This Machine:**
   * Verified on this host: `node`, `npm`, and `npx` are **not installed / not on `PATH`**, and `java.exe` was only found inside `C:\Program Files\Apache NetBeans\jdk\bin\java.exe` (not on `PATH` / `JAVA_HOME`). `ANDROID_HOME` (`C:\Users\No Hhhhhh\AppData\Local\Android\Sdk`) with `build-tools 36.0.0` and `android-34`/`36` is present.
   * **Question:** Will you install **Node.js LTS** (e.g., v20/v22) and confirm `JAVA_HOME` for local Android builds (`npx expo run:android` / Gradle), or should builds run via EAS / after you install Node?

3. **Release Signing Keystore:**
   * `d:/Private/RemedialZone/android/key.properties` does not exist (legacy Flutter release APK fell back to debug signing).
   * **Question:** Do you have an existing Android release `.keystore`/`.jks` you want to reuse (required if replacing an existing signed install/Play Store app), or should we generate a fresh upload/release keystore locally outside git (with `.env`/`.properties` gitignored)?

4. **Android Package ID (`applicationId`):**
   * Legacy `android/app/build.gradle.kts` uses `com.companyname.remedial_zone`.
   * **Question:** Should the new Expo app keep `com.companyname.remedial_zone` (to upgrade in place), or use a new package ID (so old and new APKs can be installed side by side during testing)?

5. **Confirm `react-native-pdf` & Android-Only Scope:**
   * Confirm **`react-native-pdf`** (+ `react-native-blob-util` config plugins, Expo Dev Build) is approved for the native PDF viewer, and confirm that Flutter Web-specific shims (`html_content_view_web.dart`, `pdf_view_web.dart`) are skipped in this Android-first port and documented in `PORT_NOTES.md`.
