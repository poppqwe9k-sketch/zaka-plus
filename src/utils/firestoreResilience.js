export function isFirestoreOfflineError(error) {
  const code = typeof error?.code === 'string' ? error.code.toLowerCase() : '';
  if (code === 'unavailable' || code === 'failed-precondition') {
    return true;
  }
  const message = error instanceof Error
    ? error.message
    : (typeof error === 'string' ? error : String(error || ''));
  return /client is offline|could not reach cloud firestore|backend didn't respond|network error|failed to fetch|unavailable/i.test(message);
}

export function isFirestorePermissionError(error) {
  const code = typeof error?.code === 'string' ? error.code.toLowerCase() : '';
  if (code === 'permission-denied') {
    return true;
  }
  const message = error instanceof Error
    ? error.message
    : (typeof error === 'string' ? error : String(error || ''));
  return /permission[-_ ]denied|missing or insufficient permissions/i.test(message);
}

export function decodeFirestoreRestValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) {
    const parsed = Number(val.integerValue);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if ('doubleValue' in val) {
    const parsed = Number(val.doubleValue);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const values = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return values.map(decodeFirestoreRestValue);
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  }
  return null;
}

export function decodeFirestoreRestDocument(docJson) {
  if (!docJson || typeof docJson !== 'object' || !docJson.fields || typeof docJson.fields !== 'object') {
    return null;
  }
  const out = {};
  for (const [key, value] of Object.entries(docJson.fields)) {
    out[key] = decodeFirestoreRestValue(value);
  }
  return out;
}

export function encodeFirestoreRestValue(value) {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }
  if (typeof value === 'number') {
    if (Number.isInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: Number.isFinite(value) ? value : 0 };
  }
  if (typeof value === 'string') {
    return { stringValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(encodeFirestoreRestValue) } };
  }
  if (typeof value === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreRestValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

export function buildFirestoreDocumentUrl(projectId, databaseId, docPath) {
  const safeProject = encodeURIComponent(String(projectId || '').trim());
  const safeDb = encodeURIComponent(String(databaseId || '(default)').trim() || '(default)');
  const cleanPath = String(docPath || '').replace(/^\/+/, '');
  return `https://firestore.googleapis.com/v1/projects/${safeProject}/databases/${safeDb}/documents/${cleanPath}`;
}

export async function fetchUserProfileViaRest({
  projectId,
  databaseId = '(default)',
  uid,
  idToken,
  fetchFn = fetch
}) {
  if (!projectId || !uid || !idToken) {
    throw new Error('Missing Firestore REST credentials.');
  }
  const url = buildFirestoreDocumentUrl(projectId, databaseId, `users/${encodeURIComponent(uid)}`);
  const response = await fetchFn(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json'
    }
  });
  if (response.status === 404) {
    return { exists: false, data: null };
  }
  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    const err = new Error(errBody?.error?.message || `Firestore REST GET failed (${response.status})`);
    err.status = response.status;
    if (response.status === 403) err.code = 'permission-denied';
    throw err;
  }
  const docJson = await response.json();
  return {
    exists: true,
    data: decodeFirestoreRestDocument(docJson)
  };
}

export async function createUserProfileViaRest({
  projectId,
  databaseId = '(default)',
  uid,
  idToken,
  profileFields,
  fetchFn = fetch
}) {
  if (!projectId || !uid || !idToken || !profileFields) {
    throw new Error('Missing Firestore REST create parameters.');
  }
  const safeDb = encodeURIComponent(String(databaseId || '(default)').trim() || '(default)');
  const safeProject = encodeURIComponent(String(projectId || '').trim());
  const documentName = `projects/${projectId}/databases/${databaseId || '(default)'}/documents/users/${uid}`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${safeProject}/databases/${safeDb}/documents:commit`;

  const fields = {};
  for (const [k, v] of Object.entries(profileFields)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreRestValue(v);
    }
  }

  const response = await fetchFn(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({
      writes: [
        {
          currentDocument: { exists: false },
          update: {
            name: documentName,
            fields
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'lastActiveAt', setToServerValue: 'REQUEST_TIME' }
          ]
        }
      ]
    })
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    const err = new Error(errBody?.error?.message || `Firestore REST commit failed (${response.status})`);
    err.status = response.status;
    if (response.status === 403) err.code = 'permission-denied';
    throw err;
  }
  return profileFields;
}
