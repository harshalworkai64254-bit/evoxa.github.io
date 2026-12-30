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
  try {
    const { date, questionId, guess } = await req.json();
    const cleanGuess = (guess || '').trim();

    const question: any = await redis.get(`daily:${date}:q${questionId}`);
    if (!question) {
      return NextResponse.json({ error: 'Question not found' }, { status: 404 });
    }

    if (!/[a-zA-Z]{2,}/.test(cleanGuess)) {
      return NextResponse.json({
        rejected: true,
        tier: 'common',
        points: 0,
        matchedPhrase: cleanGuess,
        topAnswer: question.topAnswer,
        keywords: question.keywords,
      });
    }


    // 1. Instant exact string match (0 API cost)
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

    // 2. Embed player's guess at 512 dimensions & match against all 350 pre-graded answers
    const userEmbRes = await openai.embeddings.create({
      model: 'text-embedding-3-small',
      dimensions: 512,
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

    // Strict threshold (0.78): catches genuine semantic equivalents while rejecting off-target/typo guesses
    if (highestSim >= 0.73 && bestMatch) {
      const wordCount = cleanGuess.split(/\s+/).length;
      const cappedTier = wordCount === 1 && bestMatch.points > 30 ? 'uncommon' : bestMatch.tier;
      const cappedPoints = wordCount === 1 && bestMatch.points > 30 ? 30 : bestMatch.points;

      return NextResponse.json({
        tier: bestMatch.tier,
        points: bestMatch.points,
        matchedPhrase: bestMatch.phrase,
        topAnswer: question.topAnswer,
        keywords: question.keywords,
      });
    }

    // Rejected — no match on the 350-answer board (0 pts, zero LLM judge tokens spent!)
    
    return NextResponse.json({
      rejected: true,
      tier: 'common',
      points: 0,
      matchedPhrase: 'Not on the board',
      topAnswer: question.topAnswer,
      keywords: question.keywords,
    });


  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Scoring error' }, { status: 500 });
  }
}
