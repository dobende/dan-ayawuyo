import { env } from '$env/dynamic/private';

// Dynamic (not static) so this reads process.env at runtime — required for
// containerized deploys (Railway, Docker) where the value is only known
// when the container starts, not when the image is built.
const backendUrl = env.BACKEND_API_INTERNAL_URL || 'http://localhost:3000';

export interface BackendFetchResult {
  status: number;
  data?: any;
  error?: string;
  contentType?: string;
}

export async function backendFetch(
  route: string,
  method = 'GET',
  body?: any,
  sessionToken?: string,
  extraHeaders?: Record<string, string>,
): Promise<BackendFetchResult> {
  const url = `${backendUrl}${route.startsWith('/') ? route : '/' + route}`;
  const headers: Record<string, string> = {
    ...extraHeaders,
  };

  if (sessionToken) {
    headers['Authorization'] = `Bearer ${sessionToken}`;
  }

  let requestBody: any = undefined;

  if (body) {
    if (body instanceof FormData) {
      // For file upload, let fetch set the boundary and content-type automatically
      requestBody = body;
    } else {
      headers['Content-Type'] = 'application/json';
      requestBody = JSON.stringify(body);
    }
  }

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: requestBody,
    });

    if (res.status === 401) {
      return { status: 401, error: 'Unauthorized' };
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { status: res.status, error: errBody.message || 'API request failed' };
    }

    // Check if response is stream or file download
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/pdf') || contentType.includes('text/csv')) {
      const arrayBuffer = await res.arrayBuffer();
      return { status: 200, data: Buffer.from(arrayBuffer), contentType };
    }

    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } catch (err: any) {
    console.error(`Fetch error targeting NestJS backend:`, err);
    return { status: 500, error: 'Cannot connect to backend service' };
  }
}
