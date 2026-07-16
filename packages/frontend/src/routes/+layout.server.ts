import { redirect } from '@sveltejs/kit';
import { backendFetch } from '$lib/server/api';
import type { LayoutServerLoad } from './$types';

// Routes an account with an unchanged admin-issued default password may
// still reach without being bounced to the forced change-password screen.
const MUST_CHANGE_PASSWORD_ALLOWLIST = ['/change-password', '/logout'];

export const load: LayoutServerLoad = async ({ cookies, url }) => {
  const token = cookies.get('session_token');

  if (!token) {
    return { user: null };
  }

  const response = await backendFetch('/auth/validate', 'GET', undefined, token);

  if (response.status === 401 || response.error) {
    // Session token expired or invalidated by new login session (Single Session enforcement)
    cookies.delete('session_token', { path: '/' });
    return { user: null };
  }

  const user = response.data;

  if (user?.mustChangePassword && !MUST_CHANGE_PASSWORD_ALLOWLIST.includes(url.pathname)) {
    throw redirect(303, '/change-password');
  }

  return {
    user,
    sessionToken: token,
  };
};
