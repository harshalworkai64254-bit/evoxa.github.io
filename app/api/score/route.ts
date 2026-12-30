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

    // Reject empty, punctuation-only, or gibberish inputs immediately (0 pts)
    if (!/[a-zA-Z]{2,}/.test(cleanGuess)) {
      const dailyData: any = await redis.get(`daily:${date}`);
      const question = dailyData?.questions?.find((q: any) => q.id === questionId);
      return NextResponse.json({
        tier: 'common',
        points: 0,
        matchedPhrase: cleanGuess,
        topAnswer: question?.topAnswer || '',
        keywords: question?.keywords || [],
      });
    }

    const dailyData: any = await redis.get(`daily:${date}`);
    if (!dailyData) {
      return NextResponse.json({ error: 'Puzzle not found' }, { status: 404 });
    }

    const question = dailyData.questions.find((q: any) => q.id === questionId);

    // Exact match check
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

    // Strict cosine similarity match (>= 0.86)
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

    if (highestSim >= 0.75 && bestMatch) {
      return NextResponse.json({
        tier: bestMatch.tier,
        points: bestMatch.points,
        matchedPhrase: bestMatch.phrase,
        topAnswer: question.topAnswer,
        keywords: question.keywords,
      });
    }

    // Ruthless Fallback Examiner Judge (allows 0 pts for nonsense/off-topic guesses)
    const judge = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: `You are a strict AQA/university examiner scoring a precision nominalization game.
Prompt: "${question.prompt}"
Top Mythic Answer: "${question.topAnswer}"
Player Guess: "${cleanGuess}"

Scoring rules:
- If the guess is nonsense, unrelated, a question mark, or "idk", return {"tier": "common", "points": 0}.
- If it is a vague 1-2 word summary or full sentence retelling the plot, cap at "common" (15) or "uncommon" (30).
- Reserve "epic" (80) and "mythic" (100) ONLY for razor-sharp 2-5 word nominalizations that capture the exact literary, historical, or ideological mechanism.

Return strictly JSON: {"tier": "common"|"uncommon"|"rare"|"epic"|"mythic", "points": 0|15|30|55|80|100}`,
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
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Scoring error' }, { status: 500 });
  }
}
