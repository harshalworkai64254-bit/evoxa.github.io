import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { Redis } from '@upstash/redis';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const redis = Redis.fromEnv();

function cosineSim(a: number[], b: number[]) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function POST(req: Request) {
  const { date, questionId, guess } = await req.json();
  if (!guess || !guess.trim()) {
    return NextResponse.json({ error: 'Empty guess' }, { status: 400 });
  }

  const dailyData: any = await redis.get(`daily:${date}`);
  if (!dailyData) {
    return NextResponse.json({ error: 'Puzzle not found' }, { status: 404 });
  }

  const question = dailyData.questions.find((q: any) => q.id === questionId);
  const cleanGuess = guess.trim();

  const exact = question.answers.find((a: any) => a.phrase.toLowerCase() === cleanGuess.toLowerCase());
  if (exact) {
    return NextResponse.json({
      tier: exact.tier,
      points: exact.points,
      matchedPhrase: exact.phrase,
      topAnswer: question.topAnswer,
      keywords: question.keywords,
    });
  }

  const userEmbRes = await openai.embeddings.create({
    model: 'text-embedding-3-small',
    input: cleanGuess.toLowerCase(),
  });
  const userVec = userEmbRes.data[0].embedding;

  let bestMatch: any = null;
  let highestSim = -1;

  for (const ans of question.answers) {
    const sim = cosineSim(userVec, ans.embedding);
    if (sim > highestSim) {
      highestSim = sim;
      bestMatch = ans;
    }
  }

  if (highestSim >= 0.80 && bestMatch) {
    return NextResponse.json({
      tier: bestMatch.tier,
      points: bestMatch.points,
      matchedPhrase: bestMatch.phrase,
      topAnswer: question.topAnswer,
      keywords: question.keywords,
    });
  }

  const judge = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'user',
        content: `Evaluate a player's nominalization for a precision word game.
Prompt: "${question.prompt}"
Top Mythic Reference: "${question.topAnswer}"
Player Guess: "${cleanGuess}"

Reward conceptual precision, authorial insight, and compression (2-5 words). Penalize vague summaries or bloated nonsense.
Return strictly JSON: {"tier": "common"|"uncommon"|"rare"|"epic"|"mythic", "points": 15|30|55|80|100}`,
      },
    ],
  });

  const verdict = JSON.parse(judge.choices[0].message.content!);
  return NextResponse.json({
    tier: verdict.tier,
    points: verdict.points,
    matchedPhrase: cleanGuess,
    topAnswer: question.topAnswer,
    keywords: question.keywords,
  });
}
