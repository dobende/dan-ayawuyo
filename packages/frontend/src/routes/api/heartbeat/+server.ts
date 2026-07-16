import { json } from '@sveltejs/kit';
import { backendFetch } from '$lib/server/api';
import type { RequestHandler } from './$types';

// Called by the idle-timeout prompt's "Stay Signed In" action. Hitting
// /auth/validate exercises AuthGuard, which slides the Redis session TTL
// forward — this is the only way to refresh a session that isn't otherwise
// making authenticated requests (e.g. the user is just reading the page).
export const GET: RequestHandler = async ({ cookies }) => {
  const token = cookies.get('session_token');

  if (!token) {
    return json({ authenticated: false }, { status: 401 });
  }

  const response = await backendFetch('/auth/validate', 'GET', undefined, token);

  if (response.status === 401 || response.error) {
    cookies.delete('session_token', { path: '/' });
    return json({ authenticated: false }, { status: 401 });
  }

  return json({ authenticated: true });
};
