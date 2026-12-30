import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';

const redis = Redis.fromEnv();

export async function GET(req: Request) {
  const url = new URL(req.url);
  const date = url.searchParams.get('date');

  if (!date) {
    return NextResponse.json({ error: 'Missing date' }, { status: 400 });
  }

  const boards: Record<number, Record<string, string[]>> = {};

  await Promise.all(
    [1, 2, 3, 4, 5, 6, 7].map(async (id) => {
      const q: any = await redis.get(`daily:${date}:q${id}`);
      if (!q) return;

      const grouped: Record<string, string[]> = {
        mythic: [],
        epic: [],
        rare: [],
        uncommon: [],
        common: [],
      };

      for (const ans of q.answers || []) {
        if (grouped[ans.tier] && !grouped[ans.tier].includes(ans.phrase)) {
          grouped[ans.tier].push(ans.phrase);
        }
      }

      boards[id] = grouped;
    })
  );

  return NextResponse.json({ boards });
}
