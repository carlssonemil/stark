const RENEW_BEFORE_EXPIRY_MS = 60_000;

function expiresAt(token: string): number {
  const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(payload)).exp * 1000;
}

export function createTokenCache(fetchToken: () => Promise<string>) {
  let cached: { token: string; renewAt: number } | null = null;
  let pending: Promise<string> | null = null;

  return {
    getToken(): Promise<string> {
      if (cached && Date.now() < cached.renewAt) return Promise.resolve(cached.token);
      if (pending) return pending;

      const request: Promise<string> = fetchToken()
        .then((token) => {
          // Skip saving if clear() ran in the meantime.
          if (pending === request) {
            cached = { token, renewAt: expiresAt(token) - RENEW_BEFORE_EXPIRY_MS };
          }
          return token;
        })
        .finally(() => {
          if (pending === request) pending = null;
        });
      pending = request;
      return request;
    },

    clear() {
      cached = null;
      pending = null;
    },
  };
}
