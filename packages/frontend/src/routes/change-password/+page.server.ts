import { fail, redirect } from '@sveltejs/kit';
import { backendFetch } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
  const { user } = await parent();
  if (!user) {
    throw redirect(303, '/login');
  }
  return { forced: user.mustChangePassword === true };
};

export const actions: Actions = {
  default: async ({ request, cookies }) => {
    const token = cookies.get('session_token')!;
    const formData = await request.formData();

    const currentPassword = formData.get('currentPassword') as string;
    const newPassword = formData.get('newPassword') as string;
    const confirmPassword = formData.get('confirmPassword') as string;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return fail(400, { error: 'All fields are required' });
    }

    if (newPassword !== confirmPassword) {
      return fail(400, { error: 'New password and confirmation do not match' });
    }

    if (newPassword.length < 6) {
      return fail(400, { error: 'New password must be at least 6 characters' });
    }

    if (newPassword === currentPassword) {
      return fail(400, { error: 'New password must be different from your current password' });
    }

    const response = await backendFetch('/auth/change-password', 'POST', { currentPassword, newPassword }, token);

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    throw redirect(303, '/dashboard');
  },
};
