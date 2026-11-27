const USERNAME_PATTERN = /^[A-Za-z0-9_]{1,20}$/;
const ROBLOX_TIMEOUT_MS = 8000;

async function fetchJson(url, init) {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(ROBLOX_TIMEOUT_MS),
    headers: {
      Accept: 'application/json',
      ...(init && init.headers ? init.headers : {}),
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  return {
    status: response.status,
    ok: response.ok,
    data,
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }

  const rawUsername = body && typeof body.username === 'string' ? body.username : '';
  const cleaned = rawUsername.trim().replace(/^@+/, '');

  if (!USERNAME_PATTERN.test(cleaned)) {
    return res.status(400).json({
      error: 'INVALID_USERNAME',
      message: 'Please enter a correct username',
    });
  }

  try {
    const lookupRes = await fetchJson('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usernames: [cleaned], excludeBannedUsers: true }),
    });

    if (lookupRes.status === 429) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Roblox lookup rate limit reached. Please try again in a moment.',
      });
    }

    if (!lookupRes.ok) {
      return res.status(502).json({
        error: 'UPSTREAM_ERROR',
        message: 'Unable to reach Roblox user lookup service.',
      });
    }

    const matched = lookupRes.data && lookupRes.data.data && lookupRes.data.data[0];
    const userId = matched && matched.id;

    if (typeof userId !== 'number' || !Number.isInteger(userId) || userId <= 0) {
      return res.status(404).json({
        error: 'USER_NOT_FOUND',
        message: 'Please enter a correct username',
      });
    }

    const [profileRes, thumbRes] = await Promise.all([
      fetchJson(`https://users.roblox.com/v1/users/${userId}`),
      fetchJson(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`
      ),
    ]);

    if (profileRes.status === 429 || thumbRes.status === 429) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Roblox API rate limit reached. Please wait a moment and try again.',
      });
    }

    if (!profileRes.ok || !profileRes.data) {
      return res.status(502).json({
        error: 'PROFILE_ERROR',
        message: 'Could not retrieve public profile details.',
      });
    }

    const rawImageUrl =
      thumbRes.ok && thumbRes.data && thumbRes.data.data && thumbRes.data.data[0]
        ? thumbRes.data.data[0].imageUrl
        : undefined;
    const safeAvatarUrl =
      typeof rawImageUrl === 'string' && rawImageUrl.startsWith('https://') ? rawImageUrl : null;

    return res.status(200).json({
      id: profileRes.data.id ?? userId,
      name: profileRes.data.name ?? (matched && matched.name) ?? cleaned,
      displayName: profileRes.data.displayName ?? (matched && matched.displayName) ?? cleaned,
      hasVerifiedBadge: Boolean(
        profileRes.data.hasVerifiedBadge ?? (matched && matched.hasVerifiedBadge)
      ),
      isBanned: Boolean(profileRes.data.isBanned),
      avatarUrl: safeAvatarUrl,
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return res.status(isTimeout ? 504 : 502).json({
      error: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      message: isTimeout
        ? 'Roblox lookup timed out. Please try again.'
        : 'Failed to contact Roblox services. Please try again.',
    });
  }
};
