import type { RequestHandler } from './$types';
import { backendFetch } from '$lib/server/api';
import { error } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ cookies }) => {
  const token = cookies.get('session_token');
  if (!token) {
    throw error(401, 'Unauthorized');
  }

  const response = await backendFetch('/reports/export/pdf', 'GET', undefined, token);

  if (response.error || response.status !== 200) {
    throw error(response.status || 500, response.error || 'Failed to download report');
  }

  return new Response(response.data, {
    headers: {
      'Content-Type': response.contentType || 'application/pdf',
      'Content-Disposition': 'attachment; filename=campcare_maintenance_report.pdf',
    },
  });
};
