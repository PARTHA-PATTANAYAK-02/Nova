import { GoogleGenerativeAI } from "@google/generative-ai";

/**
 * Production-ready AI Caption & Hashtag generator powered exclusively
 * by Google Gemini Multimodal Vision & Language API.
 */

const TONE_GUIDES = {
  trending: "Viral, engaging, high-energy social media tone with natural emojis and an interactive hook.",
  aesthetic: "Dreamy, poetic, calm aesthetic with elegant spacing and subtle, delicate emojis (e.g. 🕊️, ☁️, ✨, 🪔).",
  genz: "Modern Gen-Z internet culture slang (e.g. 'understood the assignment', 'main character', 'ate', 'no cap') with bold emojis.",
  deep: "Philosophical, thoughtful reflection or inspiring quote about life, memories, and moments.",
  minimal: "Ultra-clean, punchy 3-8 words aesthetic one-liner.",
  humor: "Witty, sarcastic, light-hearted, and funny relatable observation.",
};

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.7-flash",
];

export const generateAICaptionWithGemini = async ({
  prompt = "",
  tone = "trending",
  fileBuffer = null,
  mimeType = "image/jpeg",
  filename = "",
}) => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const userTopic = prompt ? prompt.trim() : "";
  const hasImage = Boolean(fileBuffer && mimeType.startsWith("image/"));
  const toneInstruction = TONE_GUIDES[tone] || TONE_GUIDES.trending;

  // Build high-fidelity context instructions tailored to user intent
  let intentInstruction = "";
  if (userTopic && hasImage) {
    intentInstruction = `
- The user has provided an image AND stated their desired topic/thought: "${userTopic}".
- Visually inspect the image to observe the environment, clothing, subjects, or mood.
- Connect the visual details in the image with the user's topic: "${userTopic}".
- The user's intent ("${userTopic}") MUST be the primary focus of the caption.`;
  } else if (userTopic && !hasImage) {
    intentInstruction = `
- The user specified this post topic / thought: "${userTopic}".
- Generate a creative caption and relevant hashtags focused entirely on: "${userTopic}".`;
  } else if (!userTopic && hasImage) {
    intentInstruction = `
- No text was provided by the user. You MUST visually inspect the attached image in detail.
- Identify the subject, setting, mood, colors, activity, and key objects visible in the image.
- Generate a caption and hashtags strictly derived from and describing what is actually visible in this image.`;
  } else {
    intentInstruction = `
- Generate an inspiring, creative social media caption and relevant hashtags matching the requested tone.`;
  }

  const promptText = `
You are Nova AI, an expert creative copywriter for a modern social media app.

Requested Tone:
${toneInstruction}

Context & User Intent:
${intentInstruction}

Instructions:
1. Write 1 engaging, authentic caption with matching emojis.
2. Provide 5 to 8 relevant trending hashtags. If user topic relates to a festival or celebration, include popular festive expressions and tags.
3. Return valid JSON with keys: "caption" (string) and "hashtags" (array of strings).
`.trim();

  let lastError = null;

  for (const modelName of GEMINI_MODELS) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.85,
          topP: 0.95,
          maxOutputTokens: 350,
        },
      });

      const contents = [];

      // Include image data for multimodal vision
      if (hasImage) {
        contents.push({
          inlineData: {
            mimeType,
            data: fileBuffer.toString("base64"),
          },
        });
      }

      contents.push(promptText);

      const result = await model.generateContent(contents);
      const responseText = result.response.text();

      if (!responseText) {
        throw new Error("Empty response from Gemini");
      }

      const parsed = JSON.parse(responseText);
      if (parsed.caption && Array.isArray(parsed.hashtags)) {
        const hashtagsClean = parsed.hashtags.map((t) =>
          t.startsWith("#") ? t : `#${t}`
        );

        return {
          caption: parsed.caption.trim(),
          hashtags: hashtagsClean,
          fullText: `${parsed.caption.trim()}\n\n${hashtagsClean.join(" ")}`,
          provider: "gemini",
          model: modelName,
          tone,
        };
      }
    } catch (err) {
      lastError = err;
      continue;
    }
  }

  throw lastError || new Error("Failed to generate caption using Gemini API.");
};

/**
 * AI Smart Comment Suggestions generator powered by Google Gemini.
 */
const FALLBACK_COMMENT_SETS = [
  [
    { text: "Love this vibe so much! ✨", vibe: "Appreciative", emoji: "✨" },
    { text: "This post definitely understood the assignment 🔥", vibe: "Witty", emoji: "🔥" },
    { text: "Where was this? Looks incredible! 💭", vibe: "Curious", emoji: "💭" },
  ],
  [
    { text: "Such a clean frame, seriously impressive! 🙌", vibe: "Appreciative", emoji: "🙌" },
    { text: "Save some good aesthetics for the rest of us 😄", vibe: "Witty", emoji: "😄" },
    { text: "What's the story behind this shot?", vibe: "Curious", emoji: "👀" },
  ],
  [
    { text: "Made my scroll so much better today 💫", vibe: "Appreciative", emoji: "💫" },
    { text: "Main character energy right here 🎬", vibe: "Witty", emoji: "🎬" },
    { text: "How did you catch the light like that?", vibe: "Curious", emoji: "✨" },
  ],
];

const pickFallbackComments = (excludeComments = []) => {
  const excluded = new Set(
    (excludeComments || []).map((c) => String(c || "").trim().toLowerCase()),
  );
  const candidate = FALLBACK_COMMENT_SETS.find((set) =>
    set.every((item) => !excluded.has(item.text.toLowerCase())),
  );
  return candidate || FALLBACK_COMMENT_SETS[Math.floor(Math.random() * FALLBACK_COMMENT_SETS.length)];
};

const extractJsonObject = (raw = "") => {
  const cleaned = String(raw || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Invalid JSON from Gemini");
  }
};

const cleanSuggestionText = (value = "") =>
  String(value || "")
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

const normalizeComments = (rawComments = [], excludeComments = []) => {
  const excluded = new Set(
    (excludeComments || []).map((c) => cleanSuggestionText(c).toLowerCase()).filter(Boolean),
  );
  const seen = new Set();
  const normalized = [];

  for (const item of Array.isArray(rawComments) ? rawComments : []) {
    const text = cleanSuggestionText(typeof item === "string" ? item : item?.text);
    const key = text.toLowerCase();
    if (!text || text.length < 3 || text.length > 160) continue;
    if (seen.has(key) || excluded.has(key)) continue;
    seen.add(key);
    normalized.push({
      text,
      vibe: String(item?.vibe || "Reply").trim().slice(0, 20) || "Reply",
      emoji: String(item?.emoji || "✨").trim().slice(0, 4) || "✨",
    });
    if (normalized.length === 3) break;
  }

  return normalized;
};

/**
 * Generates 3 natural, contextual social comments based on post content.
 */
export const generateAICommentsWithGemini = async ({
  caption = "",
  authorUsername = "",
  existingComments = [],
  excludeComments = [],
}) => {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey.trim() === "") {
    return {
      comments: pickFallbackComments(excludeComments),
      fallback: true,
    };
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const safeCaption = String(caption || "").trim().slice(0, 500);
  const safeExisting = (Array.isArray(existingComments) ? existingComments : [])
    .slice(0, 4)
    .map((c) => cleanSuggestionText(c).slice(0, 120))
    .filter(Boolean);
  const safeExclude = (Array.isArray(excludeComments) ? excludeComments : [])
    .slice(0, 9)
    .map((c) => cleanSuggestionText(c).slice(0, 120))
    .filter(Boolean);

  const promptText = `
You are Nova AI, helping a user write genuine, natural comments on a social media post.

Post Context:
- Post Author: @${authorUsername || "friend"}
- Post Caption/Topic: "${safeCaption || "A moment shared on Nova"}"
${safeExisting.length > 0 ? `- Recent comments on post: ${safeExisting.map((c) => `"${c}"`).join(", ")}` : ""}
${safeExclude.length > 0 ? `- Do NOT repeat or paraphrase these previous suggestions: ${safeExclude.map((c) => `"${c}"`).join(", ")}` : ""}

Instructions:
1. Generate exactly 3 distinct, natural comment options that sound like a real person on Instagram/Nova (NOT robotic or corporate).
2. The 3 options must have different vibes:
   - Option 1 (Appreciative): Supportive, warm, or hype with fitting emoji.
   - Option 2 (Witty): Fun, playful, clever, or relatable one-liner.
   - Option 3 (Curious): Asks a natural question or notices a specific detail.
3. Keep each comment concise (4 to 14 words). No wrapping quotation marks inside "text".
4. Return STRICT valid JSON only:
{
  "comments": [
    { "text": "...", "vibe": "Appreciative", "emoji": "✨" },
    { "text": "...", "vibe": "Witty", "emoji": "🔥" },
    { "text": "...", "vibe": "Curious", "emoji": "💭" }
  ]
}
`.trim();

  for (const modelName of GEMINI_MODELS) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          temperature: safeExclude.length > 0 ? 1.0 : 0.85,
          topP: 0.95,
          maxOutputTokens: 512,
        },
      });

      const result = await model.generateContent(promptText);
      const responseText = result.response.text();

      if (!responseText) throw new Error("Empty response from Gemini");

      const parsed = extractJsonObject(responseText);
      const cleaned = normalizeComments(parsed?.comments, safeExclude);

      if (cleaned.length > 0) {
        // Top up gently if Gemini returned fewer than 3 unique valid items
        if (cleaned.length < 3) {
          const extras = pickFallbackComments([...safeExclude, ...cleaned.map((c) => c.text)]);
          for (const extra of extras) {
            if (!cleaned.some((c) => c.text.toLowerCase() === extra.text.toLowerCase())) {
              cleaned.push(extra);
            }
            if (cleaned.length === 3) break;
          }
        }
        return {
          comments: cleaned,
          provider: "gemini",
          model: modelName,
          fallback: false,
        };
      }
    } catch {
      continue;
    }
  }

  return {
    comments: pickFallbackComments(safeExclude),
    fallback: true,
  };
};
