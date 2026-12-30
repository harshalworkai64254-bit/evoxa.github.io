import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';

const redis = Redis.fromEnv();

export async function GET() {
  const today = new Date().toISOString().split('T')[0];
  const dailyData: any = await redis.get(`daily:${today}`);

  if (!dailyData) {
    return NextResponse.json({ error: 'Today’s dive has not been generated yet.' }, { status: 404 });
  }

  const sanitizedQuestions = dailyData.questions.map((q: any) => ({
    id: q.id,
    category: q.category,
    prompt: q.prompt,
  }));

  return NextResponse.json({
    date: dailyData.date,
    gradeScale: dailyData.gradeScale,
    questions: sanitizedQuestions,
  });
}
