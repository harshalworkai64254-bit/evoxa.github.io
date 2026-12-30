import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { Redis } from '@upstash/redis';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const redis = Redis.fromEnv();

function getTargetDate(generateForTomorrow: boolean) {
  const d = new Date();
  if (generateForTomorrow) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().split('T')[0];
}

export async function GET(req: Request) {
  const auth = req.headers.get('Authorization');
  const url = new URL(req.url);
  const querySecret = url.searchParams.get('secret');

  if (auth !== `Bearer ${process.env.CRON_SECRET}` && querySecret !== process.env.CRON_SECRET) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  const isManualToday = url.searchParams.get('today') === 'true';
  const targetDate = getTargetDate(!isManualToday);

  const prompt = `Generate a 7-question daily nominalization challenge (escalating from accessible GCSE level to university-level depth, mixing literature, history, politics, ethics, and modern viewpoints).
Return strictly valid JSON matching this schema:
{
  "date": "${targetDate}",
  "gradeScale": [
    { "min": 620, "max": 700, "level": "First-Class Honours / Oxbridge Fellow", "summary": "Masterful conceptual compression and razor-sharp academic precision." },
    { "min": 520, "max": 619, "level": "A-Level Grade A* / Upper Second (2:1)", "summary": "Commanding analytical vocabulary with consistent abstract synthesis." },
    { "min": 420, "max": 519, "level": "GCSE Grade 9 / A-Level Grade A", "summary": "Conceptualized, high-level framing well beyond surface plot summary." },
    { "min": 320, "max": 419, "level": "GCSE Grade 7–8", "summary": "Strong thematic awareness with growing nominalization fluency." },
    { "min": 210, "max": 319, "level": "GCSE Grade 5–6", "summary": "Solid comprehension, though often relying on descriptive phrasing." },
    { "min": 0, "max": 209, "level": "GCSE Foundation / Novice", "summary": "Focus on distilling concrete facts into abstract nouns rather than retelling." }
  ],
  "questions": [
    {
      "id": 1,
      "category": "string (e.g. Literature · Dickens, Political Economy, Modern Rhetoric)",
      "prompt": "1-2 sentence concrete fact, plot moment, or persuasive viewpoint",
      "topAnswer": "The single sharpest 2-4 word Mythic nominalized phrase",
      "keywords": [
        { "word": "exact word from topAnswer", "definition": "Crisp 1-sentence academic definition in context" }
      ],
      "answers": [
        { "phrase": "2-4 word phrase", "tier": "common", "points": 15 }
      ]
    }
  ]
}

CRITICAL RULES:
- Include exactly 7 questions (id 1 to 7) with escalating conceptual difficulty.
- For EACH question, "answers" MUST contain exactly 60 distinct 2-4 word nominalizations:
  * 15 "common" (points: 15) — everyday/surface abstract phrases
  * 15 "uncommon" (points: 30) — solid thematic phrases
  * 12 "rare" (points: 55) — sharp analytical concepts
  * 10 "epic" (points: 80) — nuanced structural/ideological framing
  * 8 "mythic" (points: 100) — including topAnswer and 7 equally brilliant authorial bullseyes
- "keywords" must include every meaningful analytical word from "topAnswer" with clear definitions.`;

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: 'You are an expert academic linguist building a Krillion-style precision nominalization game.' },
      { role: 'user', content: prompt },
    ],
  });

  const dailyData = JSON.parse(completion.choices[0].message.content!);

  for (const q of dailyData.questions) {
    const texts = q.answers.map((a: any) => a.phrase);
    const embRes = await openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: texts,
    });
    q.answers.forEach((a: any, idx: number) => {
      a.embedding = embRes.data[idx].embedding;
    });
  }

  await redis.set(`daily:${targetDate}`, dailyData);
  return NextResponse.json({ success: true, date: targetDate, questionCount: dailyData.questions.length });
}
