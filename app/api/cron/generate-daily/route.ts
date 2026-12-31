import { NextResponse } from 'next/server';
import OpenAI from 'openai';
import { Redis } from '@upstash/redis';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const redis = Redis.fromEnv();

function getTargetDate(generateForTomorrow: boolean) {
  const d = new Date();
  if (generateForTomorrow) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().split('T')[0];
}

const QUESTION_SPECS = [
  { id: 1, level: 'GCSE Grade 7–8', domain: 'Charles Dickens’ A Christmas Carol — key characters (Scrooge, Cratchit, Fred, Marley, Ghosts) or core themes (greed, redemption, poverty, social responsibility)' },
  { id: 2, level: 'GCSE Grade 8', domain: 'William Shakespeare’s Romeo and Juliet — key characters (Romeo, Juliet, Tybalt, Capulet, Friar Laurence) or core themes (fate, patriarchal authority, conflict, love)' },
  { id: 3, level: 'GCSE Grade 8–9', domain: 'Willy Russell’s Blood Brothers — key characters (Mrs Johnstone, Mrs Lyons, Mickey, Edward, Narrator) or core themes (social class, superstition, nature vs nurture, Thatcher-era inequality)' },
  { id: 4, level: 'GCSE Grade 8–9 (Lang Paper 1 Style)', domain: 'An unseen 20th- or 21st-century literary fiction scene depicting tension, isolation, power dynamics, or human vulnerability' },
  { id: 5, level: 'GCSE Grade 9 (Lang Paper 2 Style)', domain: 'An unseen 19th-century non-fiction article, letter, or speech arguing a strong social, moral, or scientific viewpoint' },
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

    // Generate all 7 questions in parallel (350 ranked answers per question = 2,450 total)
        const questions = await Promise.all(
      QUESTION_SPECS.map(async (spec) => {
        // Call 1: Generate Prompt + Mythic (100) & Epic (80)
                // Call 1: Generate Prompt + Mythic (100) & Epic (80)
        const coreRes = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          max_tokens: 4000,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are an Oxbridge English literature and rhetoric examiner. Every answer you generate MUST be an objective, analytical 2–4 word nominalization (an abstract noun phrase naming an ideological, moral, or psychological mechanism). NEVER generate poetic clichés ("Candle of Hope", "Silent Night"), character names ("Tiny Tim"), or mini-sentences ("Chains rattle").',
            },
            {
              role: 'user',
              content: `Create Question #${spec.id} (Difficulty: ${spec.level}, Domain: ${spec.domain}) for ${targetDate}.
NEVER reveal the abstract theme inside "prompt".
Return strictly JSON:
{
  "id": ${spec.id},
  "category": "short label",
  "prompt": "1-2 sentence concrete scene, fact, or persuasive viewpoint",
  "topAnswer": "The single sharpest 2-4 word analytical Mythic nominalization (e.g. 'Capitalist damnation' or 'Posthumous moral reckoning')",
  "keywords": [{ "word": "exact word from topAnswer", "definition": "Crisp 1-sentence academic definition" }],
  "answers": [
    { "phrase": "2-4 word analytical phrase", "tier": "mythic", "points": 100 }
  ]
}
Populate "answers" with 35 distinct "mythic" (points: 100, including topAnswer) and 40 distinct "epic" (points: 80) razor-sharp academic nominalizations. Ban all Hallmark clichés, character names, and verbs. Do not copy the examples - they only exemplify the format.`,
            },
          ],
        });

        const core = JSON.parse(coreRes.choices[0].message.content!);

        // Calls 2 & 3 in parallel: Generate Rare (55) + Uncommon (30) & Common (15)
        const [rareRes, baseRes] = await Promise.all([
          openai.chat.completions.create({
            model: 'gpt-4o-mini',
            max_tokens: 4000,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'user',
                content: `Prompt: "${core.prompt}" (Top analytical concept: "${core.topAnswer}").
Generate 70 distinct, objective 2–4 word "rare" (points: 55) thematic nominalizations a Grade 8–9 student would write in an essay (e.g. "moral accountability", "spiritual enslavement", "consequences of avarice"). No poetic clichés, character names, or full sentences. Do not copy the examples - they only exemplify the format.
Return strictly JSON: { "answers": [{ "phrase": "2-4 word phrase", "tier": "rare", "points": 55 }] }`,
              },
            ],
          }),
          openai.chat.completions.create({
            model: 'gpt-4o-mini',
            max_tokens: 4000,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'user',
                content: `Prompt: "${core.prompt}" (Top analytical concept: "${core.topAnswer}").
Generate 40 "uncommon" (tier: "uncommon", points: 30 — clear thematic phrases like "greed's punishment", "forced self-reflection") and 40 "common" (tier: "common", points: 15 — simple everyday summaries like "greedy lifestyle", "ghost warning") 2–3 word phrases. No character names or full sentences. Do not copy the examples - they only exemplify the format.
Return strictly JSON: { "answers": [{ "phrase": "2-3 word phrase", "tier": "uncommon" | "common", "points": 30 | 15 }] }`,
              },
            ],
          }),
        ]);
        const rareAnswers = JSON.parse(rareRes.choices[0].message.content!).answers || [];
        const baseAnswers = JSON.parse(baseRes.choices[0].message.content!).answers || [];

        const seen = new Set<string>();
        const merged = [...(core.answers || []), ...rareAnswers, ...baseAnswers].filter((a: any) => {
          const key = (a.phrase || '').trim().toLowerCase();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        return { ...core, answers: merged };
      })
    );



    questions.sort((a, b) => a.id - b.id);

    // Embed each question's 350 answers at 512 dimensions & store in separate Redis keys (stays <1MB per key!)
    let totalAnswers = 0;
    for (const q of questions) {
      const texts = q.answers.map((a: any) => a.phrase.toLowerCase());
      totalAnswers += texts.length;

      const embRes = await openai.embeddings.create({
        model: 'text-embedding-3-small',
        dimensions: 512,
        input: texts,
      });

      q.answers.forEach((a: any, idx: number) => {
        a.embedding = embRes.data[idx].embedding;
      });

      // Store per-question with 14-day auto-expiry so Upstash stays clean
      await redis.set(`daily:${targetDate}:q${q.id}`, q, { ex: 1209600 });
    }

    // Store lightweight metadata (no embeddings) for fast /api/daily loads
    const meta = {
      date: targetDate,
      gradeScale: [
        { min: 650, max: 700, level: 'First-Class Honours', summary: 'Near-flawless authorial synthesis and surgical nominalization across every text.' },
        { min: 595, max: 649, level: 'A-Level Grade A* / Upper Second (2:1)', summary: 'Commanding conceptual precision with consistent Epic and Mythic hits.' },
        { min: 540, max: 594, level: 'GCSE Grade 9 / A-Level Grade A', summary: 'Top-band conceptualized thinking well beyond surface plot or feature-spotting.' },
        { min: 450, max: 539, level: 'GCSE Grade 7–8', summary: 'Strong thematic awareness; sharpen your precision to turn Rare hits into Mythics.' },
        { min: 320, max: 449, level: 'Developing Analyst', summary: 'Solid comprehension, though relying too often on broad descriptive labels.' },
        { min: 0, max: 319, level: 'Novice', summary: 'Focus on distilling concrete actions into abstract nouns rather than retelling.' },
      ],
      questions: questions.map((q: any) => ({
        id: q.id,
        category: q.category,
        prompt: q.prompt,
      })),
    };

    await redis.set(`daily:${targetDate}:meta`, meta, { ex: 1209600 });
    return NextResponse.json({ success: true, date: targetDate, questionCount: questions.length, totalAnswers });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Unknown server error' }, { status: 500 });
  }
}
