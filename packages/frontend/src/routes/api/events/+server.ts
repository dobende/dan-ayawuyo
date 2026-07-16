import type { RequestHandler } from './$types';
import Redis from 'ioredis';
import { env } from '$env/dynamic/private';

export const GET: RequestHandler = ({ request }) => {
  const redisUrl = env.REDIS_URL || 'redis://localhost:6380';
  const redis = new Redis(redisUrl);
  const channel = env.REDIS_CHANNEL || 'campcare-updates';

  const stream = new ReadableStream({
    async start(controller) {
      // Subscribe to Redis Pub/Sub
      await redis.subscribe(channel);

      redis.on('message', (chan, message) => {
        try {
          // Push event message down to browser client
          controller.enqueue(`data: ${message}\n\n`);
        } catch (err) {
          console.error('Error enqueuing SSE stream data:', err);
        }
      });

      // Cleanup when connection closes
      request.signal.addEventListener('abort', () => {
        redis.unsubscribe(channel).catch(() => {});
        redis.disconnect();
      });
    },
    cancel() {
      redis.unsubscribe(channel).catch(() => {});
      redis.disconnect();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
};
