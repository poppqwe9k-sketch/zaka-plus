import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { auth } from '../firebase.js';
import { parseDriveFilesOverview, parseGmailOverview } from '../shared/liveConnectors.js';

export const WORKSPACE_SCOPES = Object.freeze([
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/drive.readonly'
]);

const workspaceProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  workspaceProvider.addScope(scope);
}
workspaceProvider.setCustomParameters({ prompt: 'consent select_account' });

// Store Google Workspace access token strictly in JS memory (never localStorage/sessionStorage).
let cachedAccessToken = null;
let isWorkspaceSigningIn = false;

export function getWorkspaceAccessToken() {
  return cachedAccessToken;
}

export function clearWorkspaceAccessToken() {
  cachedAccessToken = null;
}

export function initWorkspaceAuth(onAuthSuccess, onAuthFailure) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
      return;
    }
    if (!user && !isWorkspaceSigningIn) {
      cachedAccessToken = null;
      onAuthFailure?.();
    } else if (!cachedAccessToken && !isWorkspaceSigningIn) {
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleWorkspace() {
  isWorkspaceSigningIn = true;
  try {
    const result = await signInWithPopup(auth, workspaceProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('لم يتم إرجاع تصريح الوصول لخدمات Gmail و Google Drive.');
    }
    cachedAccessToken = credential.accessToken;
    return {
      user: result.user,
      accessToken: cachedAccessToken
    };
  } finally {
    isWorkspaceSigningIn = false;
  }
}

export async function fetchWorkspaceOverview(accessToken = cachedAccessToken, fetchImpl = fetch) {
  const token = typeof accessToken === 'string' ? accessToken.trim() : '';
  if (!token) {
    throw new Error('يرجى تسجيل الدخول بحساب Google أولاً لقراءة Gmail و Drive.');
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json'
  };

  const [profileRes, messagesRes, driveRes] = await Promise.all([
    fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers }),
    fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=3', { headers }),
    fetchImpl('https://www.googleapis.com/drive/v3/files?pageSize=5&fields=files(id,name,mimeType)', { headers })
  ]);

  if (profileRes.status === 401 || messagesRes.status === 401 || driveRes.status === 401) {
    cachedAccessToken = null;
    throw new Error('انتهت صلاحية جلسة Google Workspace. يرجى إعادة الربط بحساب Google.');
  }

  const profileData = profileRes.ok ? await profileRes.json().catch(() => null) : null;
  const messagesData = messagesRes.ok ? await messagesRes.json().catch(() => null) : null;
  const driveData = driveRes.ok ? await driveRes.json().catch(() => null) : null;

  return {
    gmail: parseGmailOverview(profileData, messagesData),
    drive: parseDriveFilesOverview(driveData),
    gmailGranted: profileRes.ok,
    driveGranted: driveRes.ok
  };
}
