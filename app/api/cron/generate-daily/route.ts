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
  { id: 1, level: 'GCSE Grade 7–8', domain: 'Charles Dickens’ A Christmas Carol — key characters (Scrooge, Cratchit, Fred, Marley, the Ghosts) or GCSE core themes (greed, redemption, poverty, social responsibility)' },
  { id: 2, level: 'GCSE Grade 8', domain: 'William Shakespeare’s Romeo and Juliet — key characters (Romeo, Juliet, Tybalt, Capulet, Friar Laurence) or GCSE core themes (fate, patriarchal authority, conflict, love)' },
  { id: 3, level: 'GCSE Grade 8–9', domain: 'Willy Russell’s Blood Brothers — key characters (Mrs Johnstone, Mrs Lyons, Mickey, Edward, Narrator) or GCSE core themes (social class, superstition, nature vs nurture, Thatcher-era inequality)' },
  { id: 4, level: 'GCSE Grade 8–9 (Lang Paper 1 Style)', domain: 'An unseen 20th- or 21st-century literary fiction excerpt depicting tension, isolation, power dynamics, or human vulnerability' },
  { id: 5, level: 'GCSE Grade 9 (Lang Paper 2 Style)', domain: 'An unseen 19th-century non-fiction newspaper article, letter, or speech arguing a strong social, moral, or scientific viewpoint' },
  { id: 6, level: 'A-Level Crossover (Lang Paper 2 Style)', domain: 'An unseen 21st-century opinion column or essay critiquing modern society, technology, education, or human behavior' },
  { id: 7, level: 'Grade 9+ / A* Boss', domain: 'An unseen philosophical or political essay extract contrasting individual freedom, collective duty, or institutional power' },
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
