/**
 * LeafDoc routing — pure function, no Firebase / browser imports.
 * Decides which inference mode a request should use, from the inputs that
 * actually matter: what kind of request it is, the privacy mode, whether we
 * are online, whether Gemini Nano (on-device) is available, and whether
 * Firebase is configured at all.
 *
 * Always returns a plan that works: when neither cloud nor on-device is
 * usable, the plan falls back to rules-only answers (no AI call).
 */

export type PrivacyMode = 'balanced' | 'private' | 'cloud';
export type NanoAvailability = 'available' | 'unavailable' | 'unknown';
export type InferenceMode =
  | 'prefer_on_device'
  | 'only_on_device'
  | 'prefer_in_cloud'
  | 'only_in_cloud';
export type RouteKind = 'chat' | 'diagnosis';

export interface RouteInput {
  kind: RouteKind;
  privacy: PrivacyMode;
  /** navigator.onLine */
  online: boolean;
  nano: NanoAvailability;
  /** true once a Firebase config (VITE_FIREBASE_*) is present */
  firebaseConfigured: boolean;
  /** prompt / context length in characters */
  textLengthChars: number;
}

export interface RoutePlan {
  mode: InferenceMode;
  /** true when no AI inference is possible — answer from local rules only */
  useRulesFallback: boolean;
  /** honest, user-facing reason for the chosen route */
  reason: string;
}

/**
 * Gemini Nano's shared prompt+output window is ~9k tokens, so on-device
 * prompts are kept short. Above this many characters we prefer the cloud
 * even in Balanced mode (the cloud window is ~120k chars).
 */
export const ON_DEVICE_MAX_CHARS = 12000;
/** Hard cap: chunks above this are never sent on-device. */
export const ON_DEVICE_CHUNK_CHARS = 9000;

export function routeRequest(input: RouteInput): RoutePlan {
  const { kind, privacy, online, nano, firebaseConfigured, textLengthChars } = input;

  // --- Diagnosis always needs the cloud ----------------------------------
  // Gemini Nano is text-only; a photo can only be read by a multimodal
  // cloud model. This is a capability split, not a preference.
  if (kind === 'diagnosis') {
    if (!firebaseConfigured) {
      return {
        mode: 'only_in_cloud',
        useRulesFallback: true,
        reason:
          'Photo diagnosis needs the cloud model (Gemini Nano is text-only), but no Firebase config is set — running in mock mode instead.',
      };
    }
    if (!online) {
      return {
        mode: 'only_in_cloud',
        useRulesFallback: true,
        reason:
          'Photo diagnosis needs the cloud model, but you are offline. Your photo is saved — diagnose again once you are back online.',
      };
    }
    if (privacy === 'private') {
      return {
        mode: 'only_in_cloud',
        useRulesFallback: false,
        reason:
          'Private mode: photos can only be diagnosed in the cloud (Nano cannot read images). Your photo leaves the device for this one call.',
      };
    }
    return {
      mode: 'only_in_cloud',
      useRulesFallback: false,
      reason:
        'Photo diagnosis always runs in the cloud — Gemini Nano is text-only and cannot read images.',
    };
  }

  // --- Chat ----------------------------------------------------------------
  // Private mode: on-device only, never the cloud.
  if (privacy === 'private') {
    if (nano === 'available') {
      return {
        mode: 'only_on_device',
        useRulesFallback: false,
        reason: 'Private mode: answered on-device by Gemini Nano. Nothing leaves your device.',
      };
    }
    return {
      mode: 'only_on_device',
      useRulesFallback: true,
      reason:
        'Private mode blocks the cloud, but Gemini Nano is not available on this device — answering from local care rules only.',
    };
  }

  // Cloud-first mode: cloud whenever reachable.
  if (privacy === 'cloud') {
    if (online && firebaseConfigured) {
      return {
        mode: 'prefer_in_cloud',
        useRulesFallback: false,
        reason: 'Cloud-first mode: answered by Gemini Flash in the cloud.',
      };
    }
    if (nano === 'available') {
      return {
        mode: 'only_on_device',
        useRulesFallback: false,
        reason:
          'Cloud-first mode, but the cloud is unreachable right now — answered on-device by Gemini Nano instead.',
      };
    }
    return {
      mode: 'prefer_in_cloud',
      useRulesFallback: true,
      reason:
        'Cloud-first mode, but the cloud is unreachable and Gemini Nano is unavailable — answering from local care rules only.',
    };
  }

  // Balanced mode (default): prefer on-device, fall back to cloud honestly.
  if (!online) {
    if (nano === 'available') {
      return {
        mode: 'only_on_device',
        useRulesFallback: false,
        reason: 'You are offline — answered on-device by Gemini Nano.',
      };
    }
    return {
      mode: 'only_on_device',
      useRulesFallback: true,
      reason:
        'You are offline and Gemini Nano is unavailable — answering from local care rules only.',
    };
  }

  if (nano === 'available') {
    if (textLengthChars > ON_DEVICE_MAX_CHARS) {
      return {
        mode: 'prefer_in_cloud',
        useRulesFallback: false,
        reason:
          'This question carries a long context that exceeds the on-device window — answered by Gemini Flash in the cloud.',
      };
    }
    return {
      mode: 'prefer_on_device',
      useRulesFallback: false,
      reason:
        'Balanced mode: answered on-device by Gemini Nano when possible, cloud as fallback.',
    };
  }

  if (nano === 'unavailable') {
    if (firebaseConfigured) {
      return {
        mode: 'prefer_in_cloud',
        useRulesFallback: false,
        reason:
          'Gemini Nano is not available on this device — answered by Gemini Flash in the cloud.',
      };
    }
    return {
      mode: 'prefer_in_cloud',
      useRulesFallback: true,
      reason:
        'Gemini Nano is unavailable and no Firebase config is set — answering from local care rules only.',
    };
  }

  // nano === 'unknown': availability check timed out / not run yet.
  // Try on-device first; the hybrid call falls back to cloud on its own.
  return {
    mode: 'prefer_on_device',
    useRulesFallback: false,
    reason:
      'Balanced mode: trying on-device first (Nano availability unknown), cloud as fallback.',
  };
}
