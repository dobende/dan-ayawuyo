import { fail, redirect } from '@sveltejs/kit';
import { backendFetch, type BackendFetchResult } from '$lib/server/api';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, parent }) => {
  const { user } = await parent();
  if (!user) {
    throw redirect(303, '/login');
  }

  const token = cookies.get('session_token')!;

  // Scoped Data Fetching
  const requestsPromise = backendFetch('/requests?limit=100', 'GET', undefined, token);
  const categoriesPromise = backendFetch('/requests/categories', 'GET', undefined, token);

  let officersPromise: Promise<BackendFetchResult> = Promise.resolve({ status: 200, data: [] });
  let metricsPromise: Promise<BackendFetchResult> = Promise.resolve({ status: 200, data: null });
  let usersPromise: Promise<BackendFetchResult> = Promise.resolve({ status: 200, data: [] });

  if (user.role === 'ADMIN') {
    officersPromise = backendFetch('/users/officers', 'GET', undefined, token);
    metricsPromise = backendFetch('/reports/metrics', 'GET', undefined, token);
    usersPromise = backendFetch('/users', 'GET', undefined, token);
  }

  const [requestsRes, categoriesRes, officersRes, metricsRes, usersRes] = await Promise.all([
    requestsPromise,
    categoriesPromise,
    officersPromise,
    metricsPromise,
    usersPromise,
  ]);

  if (requestsRes.status === 401) {
    cookies.delete('session_token', { path: '/' });
    throw redirect(303, '/login');
  }

  return {
    requests: requestsRes.data?.items || [],
    categories: categoriesRes.data || [],
    officers: officersRes.data || [],
    metrics: metricsRes.data || null,
    users: usersRes.data || [],
  };
};

export const actions: Actions = {
  createRequest: async ({ request, cookies }) => {
    const token = cookies.get('session_token')!;
    const formData = await request.formData();

    const title = formData.get('title') as string;
    const description = formData.get('description') as string;
    const categoryId = formData.get('categoryId') as string;
    const priority = formData.get('priority') as string;
    // Evidence, if any, was already uploaded to Cloudinary by /api/upload-evidence
    // before this form was submitted — we only carry the resulting reference here.
    const fileUrl = formData.get('fileUrl') as string;
    const cloudinaryPublicId = formData.get('cloudinaryPublicId') as string;
    const fileType = formData.get('fileType') as string;

    if (!title || !description || !categoryId || !priority) {
      return fail(400, { error: 'All request fields are required' });
    }

    const response = await backendFetch(
      '/requests',
      'POST',
      {
        title,
        description,
        categoryId,
        priority,
        ...(fileUrl ? { fileUrl, cloudinaryPublicId, fileType } : {}),
      },
      token,
    );

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    return { success: true };
  },

  assignRequest: async ({ request, cookies }) => {
    const token = cookies.get('session_token')!;
    const formData = await request.formData();
    const requestId = formData.get('requestId') as string;
    const officerId = formData.get('officerId') as string;

    if (!requestId || !officerId) {
      return fail(400, { error: 'Request ID and Officer ID are required' });
    }

    const response = await backendFetch(`/requests/${requestId}/assign`, 'POST', { officerId }, token);

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    return { success: true };
  },

  updateStatus: async ({ request, cookies }) => {
    const token = cookies.get('session_token')!;
    const formData = await request.formData();
    const requestId = formData.get('requestId') as string;
    const status = formData.get('status') as string;
    const comments = formData.get('comments') as string;

    if (!requestId || !status) {
      return fail(400, { error: 'Request ID and Status are required' });
    }

    const response = await backendFetch(`/requests/${requestId}/status`, 'POST', { status, comments }, token);

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    return { success: true };
  },

  updateUserRole: async ({ request, cookies }) => {
    const token = cookies.get('session_token')!;
    const formData = await request.formData();
    const userId = formData.get('userId') as string;
    const role = formData.get('role') as string;

    if (!userId || !role) {
      return fail(400, { error: 'User ID and Role are required' });
    }

    const response = await backendFetch(`/users/${userId}/role`, 'PATCH', { role }, token);

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    return { success: true };
  },

  createUser: async ({ request, cookies }) => {
    const token = cookies.get('session_token')!;
    const formData = await request.formData();
    const email = formData.get('email') as string;
    const name = formData.get('name') as string;
    const role = formData.get('role') as string;

    if (!email || !name || !role) {
      return fail(400, { error: 'Email, name, and role are required' });
    }

    const response = await backendFetch('/users', 'POST', { email, name, role }, token);

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    return {
      success: true,
      message: `Created ${email}. They'll be prompted to set a new password on first login using the site's default password.`,
    };
  },

  deleteUser: async ({ request, cookies }) => {
    const token = cookies.get('session_token')!;
    const formData = await request.formData();
    const userId = formData.get('userId') as string;

    if (!userId) {
      return fail(400, { error: 'User ID is required' });
    }

    const response = await backendFetch(`/users/${userId}`, 'DELETE', undefined, token);

    if (response.error) {
      return fail(response.status, { error: response.error });
    }

    return { success: true };
  },
};
