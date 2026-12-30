import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { Redis } from '@upstash/redis';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const redis = Redis.fromEnv();

function getTargetDate(generateForTomorrow: boolean) {
  const d = new Date();
  if (generateForTomorrow) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().split('T')[0];
}

const QUESTION_SPECS = [
  { id: 1, level: 'Accessible GCSE Warm-up', domain: '19th-Century Literature (e.g. Dickens, Stevenson, or Brontë)' },
  { id: 2, level: 'GCSE Grade 7', domain: 'Modern British Drama or Social Class (e.g. Willy Russell, J.B. Priestley)' },
  { id: 3, level: 'GCSE Grade 8', domain: 'Shakespearean Tragedy & Power (e.g. Macbeth, Romeo & Juliet)' },
  { id: 4, level: 'GCSE Grade 9', domain: 'Unseen 19th-Century Non-Fiction Opinion or Rhetoric' },
  { id: 5, level: 'A-Level', domain: '20th-Century Political Economy (e.g. Thatcherism, Post-War Consensus, Neoliberalism)' },
  { id: 6, level: 'A-Level A*', domain: 'Modern Ethics, Media & Technology Critique' },
  { id: 7, level: 'University First-Class Boss', domain: 'Political Philosophy, Sociology, or Intellectual History' },
];

export async function GET(req: Request) {
  try {
    const auth = req.headers.get('Authorization');
    const url = new URL(req.url);
    const querySecret = url.searchParams.get('secret');

    if (auth !== `Bearer ${process.env.CRON_SECRET}` && querySecret !== process.env.CRON_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const isManualToday = url.searchParams.get('today') === 'true';
    const targetDate = getTargetDate(!isManualToday);

    // Generate all 7 questions IN PARALLEL (~3-4 seconds total!)
    const questions = await Promise.all(
      QUESTION_SPECS.map(async (spec) => {
        const res = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'You are an expert academic linguist designing a Krillion-style precision nominalization game.',
            },
            {
              role: 'user',
              content: `Create Question #${spec.id} (Difficulty: ${spec.level}, Domain: ${spec.domain}) for date ${targetDate}.
Return strictly valid JSON:
{
  "id": ${spec.id},
  "category": "short label e.g. Literature · Dickens",
  "prompt": "1-2 sentence concrete plot point, historical event, or persuasive argument",
  "topAnswer": "The single sharpest 2-4 word Mythic nominalized phrase",
  "keywords": [
    { "word": "exact analytical word from topAnswer", "definition": "Crisp 1-sentence definition in context" }
  ],
  "answers": [
    { "phrase": "2-4 word phrase", "tier": "common", "points": 15 }
  ]
}
Include 55 distinct 2-4 word nominalizations in "answers": 13 "common" (15), 13 "uncommon" (30), 12 "rare" (55), 10 "epic" (80), 7 "mythic" (100, including topAnswer).`,
            },
          ],
        });
        return JSON.parse(res.choices[0].message.content!);
      })
    );

    questions.sort((a, b) => a.id - b.id);

    // Embed all ~385 answers in one fast batch call (~0.5 seconds)
    const allTexts: string[] = [];
    for (const q of questions) {
      for (const a of q.answers) {
        allTexts.push(a.phrase);
      }
    }

    const embRes = await openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: allTexts,
    });

    let cursor = 0;
    for (const q of questions) {
      for (const a of q.answers) {
        a.embedding = embRes.data[cursor++].embedding;
      }
    }

    const dailyData = {
      date: targetDate,
      gradeScale: [
        { min: 620, max: 700, level: 'First-Class Honours / Oxbridge Fellow', summary: 'Masterful conceptual compression and razor-sharp academic precision.' },
        { min: 520, max: 619, level: 'A-Level Grade A* / Upper Second (2:1)', summary: 'Commanding analytical vocabulary with consistent abstract synthesis.' },
        { min: 420, max: 519, level: 'GCSE Grade 9 / A-Level Grade A', summary: 'Conceptualized, high-level framing well beyond surface plot summary.' },
        { min: 320, max: 419, level: 'GCSE Grade 7–8', summary: 'Strong thematic awareness with growing nominalization fluency.' },
        { min: 210, max: 319, level: 'GCSE Grade 5–6', summary: 'Solid comprehension, though often relying on descriptive phrasing.' },
        { min: 0, max: 209, level: 'GCSE Foundation / Novice', summary: 'Focus on distilling concrete facts into abstract nouns rather than retelling.' },
      ],
      questions,
    };

    await redis.set(`daily:${targetDate}`, dailyData);
    return NextResponse.json({ success: true, date: targetDate, questionCount: questions.length, totalAnswers: allTexts.length });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Unknown server error' }, { status: 500 });
  }
}
