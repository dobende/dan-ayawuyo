import { redirect } from '@sveltejs/kit';
import { backendFetch } from '$lib/server/api';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
  const token = cookies.get('session_token');

  if (token) {
    await backendFetch('/auth/logout', 'POST', undefined, token);
    cookies.delete('session_token', { path: '/' });
  }

  throw redirect(303, '/login');
};
