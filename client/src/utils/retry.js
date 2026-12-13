// A server that is restarting or waking up fails for a few seconds, then works.
const DELAYS_MS = [1000, 2000, 4000, 8000, 15000];

// No answer at all, or a server-side failure. A refusal such as 401 or 403 will not change.
const isTemporary = (error) => !error.response || error.response.status >= 500;

/** Runs `request` again, waiting longer each time, while it fails for a temporary reason. */
export async function withRetry(request, delays = DELAYS_MS) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await request();
    } catch (error) {
      if (!isTemporary(error) || attempt >= delays.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
}
