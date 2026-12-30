import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';

const redis = Redis.fromEnv();

export async function GET() {
  const today = new Date().toISOString().split('T')[0];
  const meta: any = await redis.get(`daily:${today}:meta`);

  if (!meta) {
    return NextResponse.json({ error: 'Today’s dive has not been generated yet.' }, { status: 404 });
  }

  return NextResponse.json(meta);
}
