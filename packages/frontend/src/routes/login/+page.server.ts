import { fail, redirect } from '@sveltejs/kit';
import { backendFetch } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent();
  if (user) {
    throw redirect(303, '/dashboard');
  }
};

export const actions: Actions = {
  default: async ({ request, cookies }) => {
    const formData = await request.formData();
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    if (!email || !password) {
      return fail(400, { error: 'Email and password are required' });
    }

    const response = await backendFetch('/auth/login', 'POST', {
      email,
      passwordHash: password,
    });

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    const { sessionToken } = response.data;

    cookies.set('session_token', sessionToken, {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7200, // 2 hours
    });

    throw redirect(303, '/dashboard');
  },
};
