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
  default: async ({ request }) => {
    const formData = await request.formData();
    const email = formData.get('email') as string;
    const name = formData.get('name') as string;
    const password = formData.get('password') as string;

    if (!email || !name || !password) {
      return fail(400, { error: 'All fields are required' });
    }

    // Self-registration always creates a Student/Staff account. Elevated
    // roles (Maintenance Officer, Administrator) are granted by an existing
    // administrator via the user management panel.
    const response = await backendFetch('/auth/register', 'POST', {
      email,
      name,
      passwordHash: password, // The backend hashes it
    });

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    throw redirect(303, '/login?registered=true');
  },
};
