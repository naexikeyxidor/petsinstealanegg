const USERNAME_PATTERN = /^[A-Za-z0-9_]{1,20}$/;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestPost(context) {
  let body = null;
  try {
    body = await context.request.json();
  } catch {
    body = null;
  }

  const rawUsername = typeof body?.username === 'string' ? body.username : '';
  const cleaned = rawUsername.trim().replace(/^@+/, '');

  if (!USERNAME_PATTERN.test(cleaned)) {
    return jsonResponse(
      { error: 'INVALID_USERNAME', message: 'Please enter a correct username' },
      400
    );
  }

  try {
    const lookupRes = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ usernames: [cleaned], excludeBannedUsers: true }),
    });

    if (lookupRes.status === 429) {
      return jsonResponse(
        { error: 'RATE_LIMITED', message: 'Roblox lookup rate limit reached. Please try again in a moment.' },
        429
      );
    }

    if (!lookupRes.ok) {
      return jsonResponse(
        { error: 'UPSTREAM_ERROR', message: 'Unable to reach Roblox user lookup service.' },
        502
      );
    }

    const lookupData = await lookupRes.json();
    const matched = lookupData?.data?.[0];
    const userId = matched?.id;

    if (typeof userId !== 'number' || !Number.isInteger(userId) || userId <= 0) {
      return jsonResponse(
        { error: 'USER_NOT_FOUND', message: 'Please enter a correct username' },
        404
      );
    }

    const [profileRes, thumbRes] = await Promise.all([
      fetch(`https://users.roblox.com/v1/users/${userId}`, {
        headers: { Accept: 'application/json' },
      }),
      fetch(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`,
        { headers: { Accept: 'application/json' } }
      ),
    ]);

    if (profileRes.status === 429 || thumbRes.status === 429) {
      return jsonResponse(
        { error: 'RATE_LIMITED', message: 'Roblox API rate limit reached. Please wait a moment and try again.' },
        429
      );
    }

    if (!profileRes.ok) {
      return jsonResponse(
        { error: 'PROFILE_ERROR', message: 'Could not retrieve public profile details.' },
        502
      );
    }

    const profileData = await profileRes.json();
    const thumbData = thumbRes.ok ? await thumbRes.json() : null;
    const rawImageUrl = thumbData?.data?.[0]?.imageUrl;
    const safeAvatarUrl =
      typeof rawImageUrl === 'string' && rawImageUrl.startsWith('https://') ? rawImageUrl : null;

    return jsonResponse({
      id: profileData.id ?? userId,
      name: profileData.name ?? matched?.name ?? cleaned,
      displayName: profileData.displayName ?? matched?.displayName ?? cleaned,
      hasVerifiedBadge: Boolean(profileData.hasVerifiedBadge ?? matched?.hasVerifiedBadge),
      isBanned: Boolean(profileData.isBanned),
      avatarUrl: safeAvatarUrl,
    });
  } catch {
    return jsonResponse(
      { error: 'NETWORK_ERROR', message: 'Failed to contact Roblox services. Please try again.' },
      502
    );
  }
}
