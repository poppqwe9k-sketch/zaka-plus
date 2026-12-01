// Rewarded video ads (AdMob) for the Android app. Uses the ad unit already set in capacitor.config.json.
// On the website (not the Android app) rewarded ads are not available.
import { Capacitor } from '@capacitor/core';

export const REWARDED_AD_UNIT_ID = 'ca-app-pub-4013056048918002/6517738972';

let initPromise = null;

export function isRewardedAdAvailable() {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function getAdMob() {
  const mod = await import('@capacitor-community/admob');
  if (!initPromise) {
    initPromise = mod.AdMob.initialize({ initializeForTesting: false }).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return mod.AdMob;
}

/**
 * Shows a rewarded ad. Resolves true only if the user watched it to the end and earned the reward.
 */
export async function showRewardedAd() {
  if (!isRewardedAdAvailable()) {
    const err = new Error('rewarded-ad-unavailable');
    err.code = 'UNAVAILABLE';
    throw err;
  }
  const AdMob = await getAdMob();
  await AdMob.prepareRewardVideoAd({ adId: REWARDED_AD_UNIT_ID });
  const reward = await AdMob.showRewardVideoAd();
  return Boolean(reward && (reward.amount === undefined || Number(reward.amount) > 0));
}
