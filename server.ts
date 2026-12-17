import express from 'express';
import type { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import {
  formatGeminiError,
  getAiClient,
  getAudioAiClient,
  parseSafeJson,
  withRetry,
} from './server/gemini.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '15mb' }));

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

function sanitizeStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function normalizeMime(mime: unknown): string {
  if (typeof mime !== 'string') return '';
  return mime.split(';')[0].trim().toLowerCase();
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  });
});

// 1. Native German TTS via Gemini 3.8 Flash Lite TTS
app.post('/api/tts', async (req: Request, res: Response) => {
  try {
    const text = sanitizeStr(req.body?.text, 800);
    const slow = Boolean(req.body?.slow);
    const voice = sanitizeStr(req.body?.voice, 24) || 'Kore';

    if (!text) {
      res.status(400).json({ error: 'Text is required for speech generation.' });
      return;
    }

    const audioAi = getAudioAiClient();
    const style = slow
      ? 'Speak standard Hochdeutsch slowly and clearly for a German language learner, articulating every syllable and umlaut distinctly.'
      : 'Speak natural, clear standard Hochdeutsch German with warm, articulate pronunciation.';

    const interaction = await withRetry(() =>
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [{ type: 'speech_metadata', style }],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'de-DE',
              voice: ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'].includes(voice) ? voice : 'Kore',
            },
          ],
        },
        store: false,
      })
    );

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'No audio data returned by TTS model.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Audio Transcription (used in Conversation Arena voice input & Pronunciation Lab)
app.post('/api/transcribe', async (req: Request, res: Response) => {
  try {
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
    const mimeType = normalizeMime(req.body?.mimeType);

    if (!audioBase64 || audioBase64.length > 10_000_000) {
      res.status(400).json({ error: 'Valid audio recording (under 7.5MB) is required.' });
      return;
    }
    if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
      res.status(400).json({ error: `Unsupported audio format: ${mimeType || 'unknown'}` });
      return;
    }

    const audioAi = getAudioAiClient();
    const interaction = await withRetry(() =>
      audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: 'Transcribe the spoken German verbatim. Preserve any hesitation or mispronounced word faithfully without silently correcting grammar. If no speech is audible, return "[inaudible]".',
          },
        ],
        store: false,
      })
    );

    res.json({
      transcript: (interaction.output_text || '').trim(),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Pronunciation Lab: Multimodal Transcription + Honest Linguistic Coaching
app.post('/api/pronunciation/analyze', async (req: Request, res: Response) => {
  try {
    const targetText = sanitizeStr(req.body?.targetText, 600);
    const difficulty = sanitizeStr(req.body?.difficulty, 32) || 'sentences';
    const level = sanitizeStr(req.body?.level, 16) || 'A1';
    const explanationLanguage = sanitizeStr(req.body?.explanationLanguage, 40) || 'English';
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
    const mimeType = normalizeMime(req.body?.mimeType);
    const manualTranscript = sanitizeStr(req.body?.manualTranscript, 600);

    if (!targetText) {
      res.status(400).json({ error: 'Target German text is required.' });
      return;
    }

    let recognizedText = manualTranscript;
    let transcriptionNote = '';

    if (audioBase64) {
      if (audioBase64.length > 10_000_000 || !ALLOWED_AUDIO_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Invalid audio payload or unsupported audio MIME type.' });
        return;
      }

      const audioAi = getAudioAiClient();
      const transcribeResult = await withRetry(() =>
        audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            { type: 'audio', data: audioBase64, mime_type: mimeType },
            {
              type: 'text',
              text: `Transcribe the learner's spoken German verbatim as heard. Do NOT auto-correct mistakes or replace mispronounced words with the target "${targetText}". If silent or unclear, output "[unclear]".`,
            },
          ],
          store: false,
        })
      );
      recognizedText = (transcribeResult.output_text || '').trim();
      if (!recognizedText || recognizedText === '[unclear]' || recognizedText === '[inaudible]') {
        transcriptionNote = 'The recording was quiet or unclear, so speech recognition had low certainty.';
      }
    }

    if (!recognizedText) {
      recognizedText = '[unclear]';
    }

    const ai = getAiClient();
    const promptInput: Array<
      | { type: 'audio'; data: string; mime_type: string }
      | { type: 'text'; text: string }
    > = [];

    if (audioBase64) {
      promptInput.push({ type: 'audio', data: audioBase64, mime_type: mimeType });
    }

    promptInput.push({
      type: 'text',
      text: `You are Herr Otto, an expert German pronunciation coach (Hochdeutsch).
Analyze the student's speaking attempt honestly.

Target German (${difficulty} mode, CEFR ${level}): "${targetText}"
Speech-to-text recognized transcription: "${recognizedText}"
${transcriptionNote ? `Note: ${transcriptionNote}` : ''}

CRITICAL HONESTY RULES:
1. Do NOT fabricate acoustic phoneme measurements (no Hz, formants, or millisecond scores).
2. Compare the recognized transcription and the audio carefully with the target text.
3. Pay special attention to German difficulties when relevant to the target: Ich-Laut ([ç]) vs Ach-Laut ([x]), German R, Umlauts (ä, ö, ü), W vs V, CH combinations, long vs short vowels, final consonant devoicing (Auslautverhärtung), and German word/sentence stress.
4. If the audio or transcription matches the target closely and you cannot confidently detect a specific phonetic error, explicitly say so and set confidence accordingly! Never invent phantom errors.
5. Explanations must be in clear, friendly ${explanationLanguage} while keeping German linguistic terms (e.g. Ich-Laut, Umlaut, Auslautverhärtung).
6. For each dimension in "dimensions", provide a concise qualitative rating ("Strong", "Developing", "Needs focus", or "Uncertain from audio") rather than fake acoustic numbers.`,
    });

    const analysis = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptInput,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              intelligibilityScore: { type: 'integer' },
              confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
              uncertaintyNote: { type: 'string' },
              understoodCorrectly: { type: 'string' },
              likelyIssues: { type: 'array', items: { type: 'string' } },
              explanation: { type: 'string' },
              articulationTip: { type: 'string' },
              suggestedExercise: { type: 'string' },
              herrOttoEncouragement: { type: 'string' },
              dimensions: {
                type: 'object',
                properties: {
                  consonantArticulation: { type: 'string' },
                  vowelArticulation: { type: 'string' },
                  syllableClarity: { type: 'string' },
                  wordStress: { type: 'string' },
                  sentenceRhythm: { type: 'string' },
                  intonation: { type: 'string' },
                  speakingPace: { type: 'string' },
                  overallIntelligibility: { type: 'string' },
                },
                required: [
                  'consonantArticulation',
                  'vowelArticulation',
                  'syllableClarity',
                  'wordStress',
                  'sentenceRhythm',
                  'intonation',
                  'speakingPace',
                  'overallIntelligibility',
                ],
              },
              mistakeToLog: {
                type: 'object',
                properties: {
                  shouldLog: { type: 'boolean' },
                  topic: { type: 'string' },
                  expectedAnswer: { type: 'string' },
                  explanation: { type: 'string' },
                },
                required: ['shouldLog', 'topic', 'expectedAnswer', 'explanation'],
              },
            },
            required: [
              'intelligibilityScore',
              'confidence',
              'uncertaintyNote',
              'understoodCorrectly',
              'likelyIssues',
              'explanation',
              'articulationTip',
              'suggestedExercise',
              'herrOttoEncouragement',
              'dimensions',
              'mistakeToLog',
            ],
          },
        },
        store: false,
      })
    );

    const parsed = parseSafeJson<Record<string, unknown>>(analysis.output_text);
    res.json({
      targetText,
      recognizedText,
      difficulty,
      ...parsed,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Grammar Detective: Discovery-based Lesson & Adaptive Exercise Generator
app.post('/api/grammar/generate', async (req: Request, res: Response) => {
  try {
    const topicTitle = sanitizeStr(req.body?.topicTitle, 120);
    const level = sanitizeStr(req.body?.level, 16) || 'A1';
    const explanationLanguage = sanitizeStr(req.body?.explanationLanguage, 40) || 'English';
    const difficultyTier = Number(req.body?.difficultyTier) || 1;
    const recentMistakes = Array.isArray(req.body?.recentMistakes)
      ? req.body.recentMistakes.slice(0, 5).map((m: unknown) => sanitizeStr(m, 200))
      : [];
    const courseContext = sanitizeStr(req.body?.courseContext, 1200);

    if (!topicTitle) {
      res.status(400).json({ error: 'Grammar topic title is required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `You are Herr Otto, a German linguistics coach using discovery-based learning.
Topic: "${topicTitle}"
Student CEFR Level: ${level}
Challenge Tier: ${difficultyTier} (1 = foundational, 2 = intermediate application, 3 = subtle mastery)
Explanation Language: ${explanationLanguage}
${recentMistakes.length ? `Recurring student mistakes to address: ${recentMistakes.join(' | ')}` : ''}
${courseContext ? `Relevant student course notes (use as primary examples where applicable): ${courseContext}` : ''}

Build a complete Grammar Detective module:
1. "discoveryExamples": 3–4 clear German sentences with English glosses and highlighted grammatical parts so the student can spot the pattern FIRST before seeing the rule.
2. "discoveryQuestion": A thought-provoking question asking the student why the forms change or how the pattern works.
3. "ruleExplanation": Clear explanation of the rule in simple ${explanationLanguage} keeping authentic German grammar terms (e.g., Kasus, Akkusativ, Verbklammer, Genus).
4. "visualBreakdown": 3 short rows showing [germanToken, grammaticalRole, note] for visual inspection.
5. "moreExamples": 2–3 additional reinforcing German sentences with translations.
6. "exercises": 5 varied interactive exercises covering types: "multiple-choice", "fill-blank", "reorder", "error-correction", and "translation" or "construction".
   - For "reorder", put shuffled words in "scrambledTokens" and the exact target sentence in "expectedAnswer".
   - For "multiple-choice", provide 4 "options".
   - Every exercise must have a concise "hint" and "ruleReference".`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              discoveryExamples: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    german: { type: 'string' },
                    english: { type: 'string' },
                    highlight: { type: 'string' },
                  },
                  required: ['german', 'english', 'highlight'],
                },
              },
              discoveryQuestion: { type: 'string' },
              discoveryExpectedInsight: { type: 'string' },
              ruleExplanation: { type: 'string' },
              visualBreakdown: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    token: { type: 'string' },
                    role: { type: 'string' },
                    note: { type: 'string' },
                  },
                  required: ['token', 'role', 'note'],
                },
              },
              moreExamples: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    german: { type: 'string' },
                    english: { type: 'string' },
                  },
                  required: ['german', 'english'],
                },
              },
              exercises: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: {
                      type: 'string',
                      enum: [
                        'multiple-choice',
                        'fill-blank',
                        'reorder',
                        'error-correction',
                        'translation',
                        'construction',
                      ],
                    },
                    prompt: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    scrambledTokens: { type: 'array', items: { type: 'string' } },
                    expectedAnswer: { type: 'string' },
                    hint: { type: 'string' },
                    ruleReference: { type: 'string' },
                  },
                  required: ['id', 'type', 'prompt', 'expectedAnswer', 'hint', 'ruleReference'],
                },
              },
            },
            required: [
              'discoveryExamples',
              'discoveryQuestion',
              'discoveryExpectedInsight',
              'ruleExplanation',
              'visualBreakdown',
              'moreExamples',
              'exercises',
            ],
          },
        },
        store: false,
      })
    );

    const parsed = parseSafeJson<Record<string, unknown>>(interaction.output_text);
    res.json(parsed);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Grammar Detective: Evaluate Answer with Explanatory Coaching
app.post('/api/grammar/evaluate', async (req: Request, res: Response) => {
  try {
    const mode = sanitizeStr(req.body?.mode, 32) || 'exercise';
    const topicTitle = sanitizeStr(req.body?.topicTitle, 120);
    const prompt = sanitizeStr(req.body?.prompt, 500);
    const userAnswer = sanitizeStr(req.body?.userAnswer, 500);
    const expectedAnswer = sanitizeStr(req.body?.expectedAnswer, 500);
    const level = sanitizeStr(req.body?.level, 16) || 'A1';
    const explanationLanguage = sanitizeStr(req.body?.explanationLanguage, 40) || 'English';

    if (!prompt || !userAnswer) {
      res.status(400).json({ error: 'Prompt and student answer are required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `You are Herr Otto evaluating a German learner's response (Level ${level}, explanation in ${explanationLanguage}).
Evaluation mode: ${mode} ("discovery" means checking if they spotted the grammar pattern; "exercise" means grading their German answer).
Topic: ${topicTitle}
Prompt/Question: ${prompt}
Reference Answer/Insight: ${expectedAnswer}
Student Response: "${userAnswer}"

Rules:
- For "exercise": accept minor punctuation/capitalization tolerance unless the grammar depends on noun capitalization or case ending; accept valid German synonyms if grammatically sound!
- NEVER just say "Incorrect, the answer is X." Always explain the grammatical WHY using simple ${explanationLanguage} + accurate German terms.
- Determine the mistake category if incorrect: "Grammar", "Word order", "Spelling", or "Vocabulary".`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              isCorrect: { type: 'boolean' },
              explanation: { type: 'string' },
              correctedGerman: { type: 'string' },
              herrOttoNote: { type: 'string' },
              mistakeCategory: {
                type: 'string',
                enum: ['Grammar', 'Word order', 'Spelling', 'Vocabulary'],
              },
            },
            required: ['isCorrect', 'explanation', 'correctedGerman', 'herrOttoNote', 'mistakeCategory'],
          },
        },
        store: false,
      })
    );

    res.json(parseSafeJson(interaction.output_text));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Conversation Arena: Adaptive Turn
app.post('/api/conversation/turn', async (req: Request, res: Response) => {
  try {
    const scenario = sanitizeStr(req.body?.scenario, 120);
    const mode = sanitizeStr(req.body?.mode, 24) === 'immersion' ? 'immersion' : 'practice';
    const level = sanitizeStr(req.body?.level, 16) || 'A1';
    const userMessage = sanitizeStr(req.body?.userMessage, 600);
    const history: Array<{ role: string; text: string }> = Array.isArray(req.body?.history)
      ? req.body.history.slice(-12).map((h: { role?: unknown; text?: unknown }) => ({
          role: h?.role === 'ai' ? 'Partner' : 'Student',
          text: sanitizeStr(h?.text, 400),
        }))
      : [];
    const recentMistakes = Array.isArray(req.body?.recentMistakes)
      ? req.body.recentMistakes.slice(0, 4).map((m: unknown) => sanitizeStr(m, 160))
      : [];

    if (!scenario) {
      res.status(400).json({ error: 'Conversation scenario is required.' });
      return;
    }

    const ai = getAiClient();
    const transcriptStr = history.map((h) => `${h.role}: ${h.text}`).join('\n');

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Scenario: "${scenario}"
Student CEFR Level: ${level}
Mode: ${mode}
${recentMistakes.length ? `Student's recurring weak spots to watch gently: ${recentMistakes.join('; ')}` : ''}

Conversation so far:
${transcriptStr || '(Opening turn — greet the student in character in German and ask an inviting level-appropriate question!)'}
${userMessage ? `Student's latest message: "${userMessage}"` : ''}

Instructions:
1. Stay in character as a natural German speaker for "${scenario}". Speak primarily in German tailored to CEFR ${level} (clear, concise, encouraging complete sentences). Ask a natural follow-up question to keep the dialogue moving.
2. Provide a short English hint/gloss ("englishHint") only as an optional toggleable support.
3. Introduce 1–2 useful scenario vocabulary words naturally when helpful ("newWords").
4. In "practice" mode: analyze the student's latest message (if present) and populate "turnFeedback" with gentle grammar/vocabulary corrections, a corrected German version, and a short explanation.
5. In "immersion" mode: leave "turnFeedback.hasCorrection" as false so the conversation stays unbroken (you can still record internal notes in "silentNote" for the end-of-session review).`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              germanReply: { type: 'string' },
              englishHint: { type: 'string' },
              newWords: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    german: { type: 'string' },
                    english: { type: 'string' },
                  },
                  required: ['german', 'english'],
                },
              },
              turnFeedback: {
                type: 'object',
                properties: {
                  hasCorrection: { type: 'boolean' },
                  correctedSentence: { type: 'string' },
                  explanation: { type: 'string' },
                  mistakeTopic: { type: 'string' },
                },
                required: ['hasCorrection', 'correctedSentence', 'explanation', 'mistakeTopic'],
              },
            },
            required: ['germanReply', 'englishHint', 'newWords', 'turnFeedback'],
          },
        },
        store: false,
      })
    );

    res.json(parseSafeJson(interaction.output_text));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 7. Conversation Arena: End-of-Conversation Comprehensive Review
app.post('/api/conversation/review', async (req: Request, res: Response) => {
  try {
    const scenario = sanitizeStr(req.body?.scenario, 120);
    const level = sanitizeStr(req.body?.level, 16) || 'A1';
    const history: Array<{ role: string; text: string }> = Array.isArray(req.body?.history)
      ? req.body.history.slice(-30).map((h: { role?: unknown; text?: unknown }) => ({
          role: h?.role === 'ai' ? 'Partner' : 'Student',
          text: sanitizeStr(h?.text, 500),
        }))
      : [];

    if (!scenario || history.length === 0) {
      res.status(400).json({ error: 'Conversation history is required for review.' });
      return;
    }

    const ai = getAiClient();
    const transcript = history.map((h) => `${h.role}: ${h.text}`).join('\n');

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `You are Herr Otto reviewing a completed German conversation in the scenario "${scenario}" at level ${level}.
Transcript:
${transcript}

Analyze ONLY what the student actually wrote/said. Do not invent mistakes they did not make.
Generate:
1. "vocabularyLearned": useful German words/phrases used or introduced in this dialogue.
2. "grammarMistakes": specific grammar errors made by the student with explanation.
3. "incorrectConstructions": awkward or ungrammatical student sentences paired with natural corrections.
4. "alternativeExpressions": more natural or polite German phrasings for what the student wanted to say.
5. "threeRecommendations": exactly 3 concrete next practice steps.
6. "mistakesToLog": structured errors to save into Mistake Hunter.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summaryNote: { type: 'string' },
              vocabularyLearned: { type: 'array', items: { type: 'string' } },
              grammarMistakes: { type: 'array', items: { type: 'string' } },
              incorrectConstructions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    original: { type: 'string' },
                    improved: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['original', 'improved', 'reason'],
                },
              },
              alternativeExpressions: { type: 'array', items: { type: 'string' } },
              threeRecommendations: { type: 'array', items: { type: 'string' } },
              mistakesToLog: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    category: { type: 'string', enum: ['Grammar', 'Vocabulary', 'Word order'] },
                    topic: { type: 'string' },
                    prompt: { type: 'string' },
                    userAnswer: { type: 'string' },
                    expectedAnswer: { type: 'string' },
                    explanation: { type: 'string' },
                  },
                  required: ['category', 'topic', 'prompt', 'userAnswer', 'expectedAnswer', 'explanation'],
                },
              },
            },
            required: [
              'summaryNote',
              'vocabularyLearned',
              'grammarMistakes',
              'incorrectConstructions',
              'alternativeExpressions',
              'threeRecommendations',
              'mistakesToLog',
            ],
          },
        },
        store: false,
      })
    );

    res.json(parseSafeJson(interaction.output_text));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 8. My Course: Extract & Structure Uploaded Course Material (PDF, Image, Text)
app.post('/api/course/extract', async (req: Request, res: Response) => {
  try {
    const titleHint = sanitizeStr(req.body?.title, 140);
    const level = sanitizeStr(req.body?.level, 16) || 'A1';
    const textContent = sanitizeStr(req.body?.textContent, 16000);
    const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64 : '';
    const mimeType = normalizeMime(req.body?.mimeType);
    const sourceLabel = sanitizeStr(req.body?.sourceLabel, 140) || 'Course Notes';

    if (!textContent && !fileBase64) {
      res.status(400).json({ error: 'Please provide text notes or upload a PDF/image file.' });
      return;
    }

    const inputBlocks: Array<
      | { type: 'image'; data: string; mime_type: string }
      | { type: 'document'; data: string; mime_type: string }
      | { type: 'text'; text: string }
    > = [];

    let sourceType: 'pdf' | 'image' | 'text' | 'notes' = 'notes';

    if (fileBase64) {
      if (fileBase64.length > 12_000_000 || !ALLOWED_DOC_MIMES.has(mimeType)) {
        res.status(400).json({ error: `Unsupported file type (${mimeType}) or file exceeds 9MB limit.` });
        return;
      }
      if (mimeType === 'application/pdf') {
        sourceType = 'pdf';
        inputBlocks.push({ type: 'document', data: fileBase64, mime_type: 'application/pdf' });
      } else if (mimeType.startsWith('image/')) {
        sourceType = 'image';
        inputBlocks.push({ type: 'image', data: fileBase64, mime_type: mimeType });
      } else {
        sourceType = 'text';
        const decoded = Buffer.from(fileBase64, 'base64').toString('utf8').slice(0, 16000);
        inputBlocks.push({ type: 'text', text: `Uploaded text document:\n${decoded}` });
      }
    }

    if (textContent) {
      inputBlocks.push({ type: 'text', text: `Student notes:\n${textContent}` });
    }

    inputBlocks.push({
      type: 'text',
      text: `You are Herr Otto organizing a student's German course material (Student level: ${level}, Source: ${sourceLabel}${titleHint ? `, Hint: ${titleHint}` : ''}).

GROUNDING MANDATE:
- Extract information ONLY from the uploaded material into the extracted fields ("rawExcerpt", "vocabulary", "grammarRules", "exampleSentences", "verbConjugations", "importantExpressions").
- Do NOT invent facts and claim they came from the student's uploaded material. If a category (like verb conjugations) is not present in the source, return an empty array for it!
- Put ALL additional tutor explanations, common pitfalls, and pronunciation coaching supplied by you (Herr Otto) separately into "aiNotes", "commonMistakes", and "pronunciationChallenges".`,
    });

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: inputBlocks,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              rawExcerpt: { type: 'string' },
              explanation: { type: 'string' },
              aiNotes: { type: 'string' },
              vocabulary: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    german: { type: 'string' },
                    english: { type: 'string' },
                    article: { type: 'string' },
                    plural: { type: 'string' },
                    partOfSpeech: { type: 'string' },
                    example: { type: 'string' },
                  },
                  required: ['german', 'english', 'article', 'plural', 'partOfSpeech', 'example'],
                },
              },
              grammarRules: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    fromCourse: { type: 'string' },
                    herrOttoExplanation: { type: 'string' },
                  },
                  required: ['title', 'fromCourse', 'herrOttoExplanation'],
                },
              },
              exampleSentences: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    german: { type: 'string' },
                    english: { type: 'string' },
                  },
                  required: ['german', 'english'],
                },
              },
              verbConjugations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    infinitive: { type: 'string' },
                    meaning: { type: 'string' },
                    forms: { type: 'string' },
                  },
                  required: ['infinitive', 'meaning', 'forms'],
                },
              },
              importantExpressions: { type: 'array', items: { type: 'string' } },
              commonMistakes: { type: 'array', items: { type: 'string' } },
              pronunciationChallenges: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    phrase: { type: 'string' },
                    focusSound: { type: 'string' },
                    tip: { type: 'string' },
                  },
                  required: ['phrase', 'focusSound', 'tip'],
                },
              },
            },
            required: [
              'title',
              'rawExcerpt',
              'explanation',
              'aiNotes',
              'vocabulary',
              'grammarRules',
              'exampleSentences',
              'verbConjugations',
              'importantExpressions',
              'commonMistakes',
              'pronunciationChallenges',
            ],
          },
        },
        store: false,
      })
    );

    const parsed = parseSafeJson<Record<string, unknown>>(interaction.output_text);
    res.json({
      sourceType,
      sourceLabel,
      ...parsed,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 9. My Course: Grounded Exercises & Mini-Assessment Generator
app.post('/api/course/practice', async (req: Request, res: Response) => {
  try {
    const lesson = req.body?.lesson;
    const mode = sanitizeStr(req.body?.mode, 32) === 'assessment' ? 'assessment' : 'exercises';
    const level = sanitizeStr(req.body?.level, 16) || 'A1';

    if (!lesson || typeof lesson !== 'object') {
      res.status(400).json({ error: 'Lesson data is required.' });
      return;
    }

    const groundedSummary = JSON.stringify({
      title: sanitizeStr(lesson.title, 160),
      vocabulary: Array.isArray(lesson.vocabulary) ? lesson.vocabulary.slice(0, 20) : [],
      grammarRules: Array.isArray(lesson.grammarRules) ? lesson.grammarRules.slice(0, 10) : [],
      exampleSentences: Array.isArray(lesson.exampleSentences) ? lesson.exampleSentences.slice(0, 12) : [],
      importantExpressions: Array.isArray(lesson.importantExpressions) ? lesson.importantExpressions.slice(0, 12) : [],
    });

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Create ${mode === 'assessment' ? 'a 5-question mini-assessment' : '4 interactive practice exercises'} STRICTLY grounded in this uploaded student lesson (Level ${level}).
Do not introduce unrelated advanced vocabulary outside this lesson's scope.

Lesson source:
${groundedSummary}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: { type: 'string', enum: ['multiple-choice', 'fill-blank', 'translation'] },
                    prompt: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    expectedAnswer: { type: 'string' },
                    explanation: { type: 'string' },
                    sourceTag: { type: 'string' },
                  },
                  required: ['id', 'type', 'prompt', 'expectedAnswer', 'explanation', 'sourceTag'],
                },
              },
            },
            required: ['questions'],
          },
        },
        store: false,
      })
    );

    res.json(parseSafeJson(interaction.output_text));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 10. Personalized Daily Mission + Herr Otto Contextual Coach
app.post('/api/tutor/mission', async (req: Request, res: Response) => {
  try {
    const level = sanitizeStr(req.body?.level, 16) || 'A1';
    const goal = sanitizeStr(req.body?.primaryGoal, 200);
    const recentLessonTitle = sanitizeStr(req.body?.recentLessonTitle, 140);
    const weakTopics = Array.isArray(req.body?.weakTopics)
      ? req.body.weakTopics.slice(0, 5).map((t: unknown) => sanitizeStr(t, 120))
      : [];
    const dueVocabCount = Number(req.body?.dueVocabCount) || 0;

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `You are Herr Otto, a warm, witty, encouraging German tutor.
Generate today's personalized 3-step Daily Mission for a ${level} learner.
Primary Goal: ${goal || 'Build speaking and grammar confidence'}
Most recent uploaded course lesson: ${recentLessonTitle || 'None uploaded yet'}
Recurring mistakes / weak areas: ${weakTopics.length ? weakTopics.join(', ') : 'None recorded yet'}
Vocabulary cards due for spaced repetition: ${dueVocabCount}

Each step must map to one real app module: "pronunciation", "grammar", "vocabulary", "conversation", "course", or "mistakes".
Keep Herr Otto's greeting personal, encouraging, and concise (2 sentences).`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              greeting: { type: 'string' },
              missionTitle: { type: 'string' },
              steps: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    module: {
                      type: 'string',
                      enum: ['pronunciation', 'grammar', 'vocabulary', 'conversation', 'course', 'mistakes'],
                    },
                    title: { type: 'string' },
                    reason: { type: 'string' },
                    xpReward: { type: 'integer' },
                  },
                  required: ['id', 'module', 'title', 'reason', 'xpReward'],
                },
              },
            },
            required: ['greeting', 'missionTitle', 'steps'],
          },
        },
        store: false,
      })
    );

    res.json(parseSafeJson(interaction.output_text));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 11. Herr Otto Ask-a-Linguistic-Question (Never generic translation, always structured explanation)
app.post('/api/tutor/ask', async (req: Request, res: Response) => {
  try {
    const question = sanitizeStr(req.body?.question, 500);
    const level = sanitizeStr(req.body?.level, 16) || 'A1';
    const explanationLanguage = sanitizeStr(req.body?.explanationLanguage, 40) || 'English';
    const recurringMistakes = Array.isArray(req.body?.recurringMistakes)
      ? req.body.recurringMistakes.slice(0, 5).map((m: unknown) => sanitizeStr(m, 160))
      : [];

    if (!question) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `You are Herr Otto, the student's personal German tutor.
Level: ${level}. Explanation language: ${explanationLanguage}.
${recurringMistakes.length ? `Student's past recurring mistakes: ${recurringMistakes.join(' | ')}` : ''}

Student asks: "${question}"

Guidelines:
- Never give a bare unexplained translation when explaining grammar or word choice would help.
- Explain clearly in simple ${explanationLanguage} while retaining accurate German linguistic terminology (e.g., Kasus, Akkusativ, Verbklammer, Umlaut).
- Include 2 short German examples and 1 quick active mini-challenge for the student to try right now.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              explanation: { type: 'string' },
              linguisticTerms: { type: 'array', items: { type: 'string' } },
              examples: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    german: { type: 'string' },
                    english: { type: 'string' },
                  },
                  required: ['german', 'english'],
                },
              },
              miniChallenge: {
                type: 'object',
                properties: {
                  prompt: { type: 'string' },
                  expectedAnswer: { type: 'string' },
                  hint: { type: 'string' },
                },
                required: ['prompt', 'expectedAnswer', 'hint'],
              },
            },
            required: ['explanation', 'linguisticTerms', 'examples', 'miniChallenge'],
          },
        },
        store: false,
      })
    );

    res.json(parseSafeJson(interaction.output_text));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 12. Mistake Hunter: Focused Personalized Drill Generator
app.post('/api/mistakes/drill', async (req: Request, res: Response) => {
  try {
    const mistakes = Array.isArray(req.body?.mistakes) ? req.body.mistakes.slice(0, 6) : [];
    const level = sanitizeStr(req.body?.level, 16) || 'A1';

    if (mistakes.length === 0) {
      res.status(400).json({ error: 'At least one tracked mistake is required to generate a focused drill.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `You are Herr Otto creating a targeted Mistake Hunter challenge for a ${level} German student.
Tracked recurring mistakes:
${JSON.stringify(mistakes)}

Generate 1 focused drill question per mistake (max 4 questions) so the student actively repairs those exact patterns without seeing the exact same sentence verbatim.`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              coachNote: { type: 'string' },
              drills: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    mistakeId: { type: 'string' },
                    topic: { type: 'string' },
                    prompt: { type: 'string' },
                    expectedAnswer: { type: 'string' },
                    hint: { type: 'string' },
                  },
                  required: ['mistakeId', 'topic', 'prompt', 'expectedAnswer', 'hint'],
                },
              },
            },
            required: ['coachNote', 'drills'],
          },
        },
        store: false,
      })
    );

    res.json(parseSafeJson(interaction.output_text));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 13. Vocabulary Sentence Check
app.post('/api/vocabulary/check-sentence', async (req: Request, res: Response) => {
  try {
    const word = sanitizeStr(req.body?.word, 120);
    const sentence = sanitizeStr(req.body?.sentence, 400);
    const level = sanitizeStr(req.body?.level, 16) || 'A1';

    if (!word || !sentence) {
      res.status(400).json({ error: 'Word and sentence are required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `You are Herr Otto checking if a ${level} learner correctly used the German word "${word}" in their own sentence: "${sentence}".`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              isCorrect: { type: 'boolean' },
              correctedSentence: { type: 'string' },
              feedback: { type: 'string' },
            },
            required: ['isCorrect', 'correctedSentence', 'feedback'],
          },
        },
        store: false,
      })
    );

    res.json(parseSafeJson(interaction.output_text));
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd =
    process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`DeutschQuest server running on http://0.0.0.0:${port}`);
  });
}

startServer();
