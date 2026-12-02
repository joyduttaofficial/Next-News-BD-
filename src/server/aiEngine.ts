import { GoogleGenAI, Type } from '@google/genai';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface GroundedSourceChunk {
  title: string;
  url: string;
}

export interface LiveNewsBriefingResult {
  query: string;
  briefingBn: string;
  keyDevelopments: string[];
  sources: GroundedSourceChunk[];
  generatedAt: string;
}

/**
 * Uses gemini-4-hydrogen with Google Search grounding to retrieve up-to-date
 * Bangladesh & international news context with real grounded source URLs.
 */
export async function fetchLiveGoogleSearchNews(query: string): Promise<LiveNewsBriefingResult> {
  const ai = getGeminiClient();
  const safeQuery = query.trim().slice(0, 240);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `আপনি NEXT NEWS BD-এর একজন দায়িত্বশীল ও নিরপেক্ষ মিডিয়া ইন্টেলিজেন্স সম্পাদক। নিচের বিষয়টি সম্পর্কে সর্বশেষ যাচাইকৃত ও বাস্তব তথ্য Google Search থেকে সংগ্রহ করে সংক্ষিপ্ত বাংলা ব্রিফিং তৈরি করুন। কখনো কোনো তথ্য, তারিখ, উদ্ধৃতি বা উৎস বানিয়ে বলবেন না। যদি তথ্য নিশ্চিত না হয়, তা স্পষ্টভাবে উল্লেখ করুন।

অনুসন্ধানের বিষয়: ${safeQuery}

ফরম্যাট:
১) প্রথম প্যারাগ্রাফে ২-৩ বাক্যে মূল ঘটনা ও প্রেক্ষাপট।
২) এরপর বুলেট পয়েন্টে ৩-৫টি নিশ্চিত তথ্য (তারিখ/স্থান/সূত্রসহ যদি জানা থাকে)।`,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const rawText = (response.text || '').trim();
  const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const sources: GroundedSourceChunk[] = [];
  const seenUrls = new Set<string>();

  for (const chunk of groundingChunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (uri && !seenUrls.has(uri)) {
      seenUrls.add(uri);
      sources.push({
        title: title || uri,
        url: uri,
      });
    }
  }

  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const keyDevelopments = lines
    .filter((l) => /^[-*•০-৯0-9]/.test(l))
    .map((l) => l.replace(/^[-*•০-৯0-9.)]+\s*/, '').trim())
    .slice(0, 6);

  return {
    query: safeQuery,
    briefingBn: rawText,
    keyDevelopments,
    sources,
    generatedAt: new Date().toISOString(),
  };
}

export interface EditorialAiAnalysis {
  summaryBn: string;
  keyFacts: string[];
  entities: string[];
  suggestedCategoryId: string;
  neutralHeadlineBn: string;
  missingInformation: string[];
  requiresHumanVerification: boolean;
  misleadingRiskFlags: string[];
}

/**
 * Runs structured AI editorial intelligence on an article using gemini-4-hydrogen.
 */
export async function analyzeArticleWithAi(input: {
  title: string;
  contentSnippet: string;
  publisherName: string;
  language?: string;
}): Promise<EditorialAiAnalysis> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze the following news item from publisher "${input.publisherName}".
Never invent facts, dates, statistics, quotations, or sources. Keep the Bengali summary strictly faithful to the provided text and label uncertainties clearly.

Headline: ${input.title}
Snippet/Metadata: ${input.contentSnippet || 'Only headline available.'}

Return structured JSON matching the schema. Category IDs allowed: bangladesh, politics, economy, international, sports, entertainment, technology, education, health, crime, opinion.`,
    config: {
      systemInstruction:
        'You are a senior Bangladeshi editorial intelligence analyst. Write neutral, factual Bengali summaries without sensationalism or fabrication.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryBn: {
            type: Type.STRING,
            description: 'Concise neutral 2-3 sentence Bengali summary strictly grounded in input.',
          },
          keyFacts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Up to 4 factual bullet points in Bengali.',
          },
          entities: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Named entities (people, institutions, locations) mentioned in input.',
          },
          suggestedCategoryId: {
            type: Type.STRING,
            description: 'One of: bangladesh, politics, economy, international, sports, entertainment, technology, education, health, crime, opinion.',
          },
          neutralHeadlineBn: {
            type: Type.STRING,
            description: 'Neutral non-clickbait Bengali headline.',
          },
          missingInformation: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Important missing context or unanswered factual questions.',
          },
          requiresHumanVerification: {
            type: Type.BOOLEAN,
            description: 'True if sensitive (election, crime, fatality, health emergency, unverified claim).',
          },
          misleadingRiskFlags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Any unverified or sensational claims needing human fact-checking.',
          },
        },
        required: [
          'summaryBn',
          'keyFacts',
          'entities',
          'suggestedCategoryId',
          'neutralHeadlineBn',
          'missingInformation',
          'requiresHumanVerification',
          'misleadingRiskFlags',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim()) as EditorialAiAnalysis;
  return parsed;
}

export async function comparePublisherReportsWithAi(
  articles: Array<{ publisherName: string; title: string; summary: string; publishedAt: string }>
): Promise<{ comparisonBn: string; conflictingPoints: string[]; consensusPoints: string[] }> {
  const ai = getGeminiClient();

  const formatted = articles
    .map(
      (a, idx) =>
        `[${idx + 1}] Publisher: ${a.publisherName} | Time: ${a.publishedAt}\nHeadline: ${a.title}\nSummary: ${a.summary}`
    )
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Compare these reports from independent publishers covering the same event. Highlight consensus points and explicitly list any conflicting claims with clear publisher attribution. Never merge contradictory claims into one confirmed fact.

${formatted}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          comparisonBn: {
            type: Type.STRING,
            description: 'Neutral Bengali comparison paragraph noting publisher attributions.',
          },
          consensusPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Facts agreed upon across sources in Bengali.',
          },
          conflictingPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Differences or conflicting figures across named publishers in Bengali.',
          },
        },
        required: ['comparisonBn', 'consensusPoints', 'conflictingPoints'],
      },
    },
  });

  return JSON.parse((response.text || '{}').trim());
}
