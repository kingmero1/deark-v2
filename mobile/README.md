# DEARK AI phone apps (Android and iOS)

The apps are a native shell (Capacitor) around **app.deark.ai**, so every web release reaches phones
straight away, with no store update needed. The shell adds what a website can't do on a phone:

- downloads (PDF, Word, Excel, ZIP) go to the phone's **share sheet**: save to Files, send by WhatsApp or email
- client links are shared through the native share sheet
- **"Your draft is ready"** notifications when a draft or research brief finishes
- links to app.deark.ai (sign-up confirmation, password reset) **open in the app**
- microphone for voice requests to Noah, the Android back button, splash screen, offline screen

App id: `ai.deark.app` · Name: DEARK AI · Colours and icons from the brand mark (`assets/`).

## Building

Builds run on GitHub Actions (`.github/workflows/mobile.yml`): **Actions → Mobile apps → Run workflow**,
or push a tag such as `mobile-v1.0.0`. Without secrets it still builds, but Android comes out
unsigned and iOS is only compile-checked.

Locally (needs Node 24, Android Studio and/or Xcode on a Mac):

```bash
cd mobile && npm ci
npx cap sync
npx cap open android   # or: npx cap open ios
```

Point a build at another server with `DEARK_APP_URL=https://staging.example.com npx cap sync`.

## One-time setup

### Google Play (Android) — $25 once
1. Create a Google Play developer account and an app called **DEARK AI** (package `ai.deark.app`).
2. Make an upload key (keep it safe, never commit it):
   `keytool -genkeypair -v -keystore upload.jks -alias deark -keyalg RSA -keysize 2048 -validity 10000`
3. GitHub → repo **Settings → Secrets and variables → Actions**, add:
   - `ANDROID_KEYSTORE_BASE64`: output of `base64 -w0 upload.jks`
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (deark), `ANDROID_KEY_PASSWORD`
   - optional `PLAY_SERVICE_ACCOUNT_JSON`: a Play Console service account, to upload builds to internal testing automatically
4. After the first upload, copy the **app signing key SHA-256** (Play Console → App integrity) into the Railway variable
   `ANDROID_SHA256_CERT_FINGERPRINTS`, so app.deark.ai links open in the app.

### Apple App Store (iOS) — $99 a year
1. Join the Apple Developer Program and create the app in App Store Connect with bundle id `ai.deark.app`.
2. Turn on **Associated Domains** and **Push Notifications** for the app id.
3. App Store Connect → Users and Access → Integrations → **App Store Connect API**: create a key (App Manager). Add GitHub secrets:
   - `APP_STORE_CONNECT_KEY` (the .p8 contents), `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID`, `APPLE_TEAM_ID`
4. Set the Railway variable `APPLE_TEAM_ID` too, so app.deark.ai links open in the app.

### Notifications
- **Android**: create a Firebase project, add the Android app `ai.deark.app`, download `google-services.json`
  into `mobile/android/app/`, and set the Railway variable `FIREBASE_SERVICE_ACCOUNT` to a service-account JSON
  (Project settings → Service accounts → Generate key).
- **iOS**: Apple Developer → Keys → create an **APNs** key. Set Railway variables `APNS_KEY` (the .p8 contents),
  `APNS_KEY_ID` and `APPLE_TEAM_ID`.

Without these, the apps work normally, just without notifications.

## Store listing checklist
- Privacy policy URL: https://deark.ai/privacy · Support URL: https://deark.ai/support
- Account deletion: users can ask from Support (the stores require a way to delete accounts)
- Reviewer login: a demo account with sample data, filled in under App Review Information / App access
- Screenshots: phone 6.7" (iOS) and phone (Android), taken from the app
- Data safety / privacy labels: email, name, business documents (linked to the user, not used for tracking)
