import { auth } from '../firebase';

/**
 * Enhanced fetch wrapper that attaches Firebase ID token Authorization header
 * when a user is signed in. Compatible with standard fetch signature.
 */
export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});

  // If Authorization header is not already explicitly set, try attaching Firebase ID token
  if (!headers.has('Authorization')) {
    try {
      const currentUser = auth.currentUser;
      if (currentUser) {
        const idToken = await currentUser.getIdToken();
        if (idToken) {
          headers.set('Authorization', `Bearer ${idToken}`);
        }
      }
    } catch (tokenErr) {
      console.warn('apiFetch: could not retrieve Firebase ID token:', tokenErr);
    }
  }

  return fetch(input, {
    ...init,
    headers,
  });
}
