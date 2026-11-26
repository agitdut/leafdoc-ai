/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AI_MODE?: 'mock' | 'live';
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  /** 'true' = use the App Check Debug Provider on localhost (dev only). */
  readonly VITE_FIREBASE_APPCHECK_DEBUG_TOKEN?: string;
  /** reCAPTCHA Enterprise site key, only needed for a deployed URL. */
  readonly VITE_FIREBASE_RECAPTCHA_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
