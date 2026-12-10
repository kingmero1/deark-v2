import type { CapacitorConfig } from "@capacitor/cli";

/**
 * DEARK AI for Android and iOS. The app is a native shell that loads app.deark.ai, so every web release
 * reaches phones at once; the shell adds the native parts (downloads and sharing, splash, status bar,
 * offline screen, push notifications, links that open in the app).
 *
 * Set DEARK_APP_URL to point a build at another address (e.g. a staging server).
 */
const url = process.env.DEARK_APP_URL || "https://app.deark.ai";

const config: CapacitorConfig = {
  appId: "ai.deark.app",
  appName: "DEARK AI",
  webDir: "www",
  server: {
    url,
    cleartext: false,
    // Pages the app may open inside itself; anything else opens in the browser.
    allowNavigation: ["app.deark.ai", "deark.ai", "*.supabase.co", "checkout.paystack.com", "paystack.com", "*.paystack.com"],
    errorPath: "offline.html",
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#011D4D",
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#011D4D",
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 1200, launchAutoHide: true, backgroundColor: "#011D4D", showSpinner: false },
    StatusBar: { style: "DARK", backgroundColor: "#011D4D", overlaysWebView: false },
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
  },
};

export default config;
