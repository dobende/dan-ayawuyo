import { json } from '@sveltejs/kit';
import { backendFetch } from '$lib/server/api';
import type { RequestHandler } from './$types';

// Uploads the request-evidence photo ahead of ticket creation so a flaky
// Cloudinary upload can be retried on its own — without re-typing the whole
// form — instead of silently disappearing from a ticket that was created anyway.
export const POST: RequestHandler = async ({ request, cookies }) => {
  const token = cookies.get('session_token');

  if (!token) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  const incomingFormData = await request.formData();
  const file = incomingFormData.get('evidence');

  if (!(file instanceof File) || file.size === 0) {
    return json({ error: 'No file provided' }, { status: 400 });
  }

  const payload = new FormData();
  payload.append('evidence', file, file.name);

  const response = await backendFetch('/requests/evidence', 'POST', payload, token);

  if (response.error) {
    return json({ error: response.error }, { status: response.status || 502 });
  }

  return json(response.data);
};
