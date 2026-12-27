import type { Question, QuestionOption, QuestionType } from '../types';

function isExplicitBooleanToken(raw: string): boolean {
  const cleaned = raw.trim().toUpperCase();
  return /^(对|正确|√|T|TRUE|YES|错|错误|×|F|FALSE|NO)$/.test(cleaned);
}

function normalizeAnswerTokens(raw: string): string[] {
  const cleaned = raw.trim().toUpperCase();
  if (/^(对|正确|√|T|TRUE|YES)$/.test(cleaned)) return ['A'];
  if (/^(错|错误|×|F|FALSE|NO)$/.test(cleaned)) return ['B'];

  const letters = cleaned.match(/[A-F]/g);
  if (!letters) return [];
  return Array.from(new Set(letters)).sort();
}

/**
 * Parse an end-of-document answer key section like:
 * "1.A 2.B 3.AC" or "1-5 ABCDA" or "1、A\n解析：..."
 */
function parseAnswerKeySection(
  answerSection: string
): Map<number, { answers: string[]; isBoolean: boolean; explanation?: string }> {
  const map = new Map<number, { answers: string[]; isBoolean: boolean; explanation?: string }>();
  if (!answerSection.trim()) return map;

  // Format 1: ranges like "1-5: ABCDA" or "1~5 ABCDA"
  const rangeRegex = /(\d{1,4})\s*[-~—]\s*(\d{1,4})\s*[:：\.、\s]\s*([A-Fa-f]{2,})/g;
  let match: RegExpExecArray | null;
  while ((match = rangeRegex.exec(answerSection)) !== null) {
    const start = parseInt(match[1], 10);
    const end = parseInt(match[2], 10);
    const chars = match[3].toUpperCase().split('');
    if (end - start + 1 === chars.length) {
      for (let i = 0; i < chars.length; i++) {
        map.set(start + i, { answers: [chars[i]], isBoolean: false });
      }
    }
  }

  // Format 2: individual entries like "1. A" "2、BC" "3）对" "(4) D"
  const itemRegex =
    /(?:^|[\s,，;；])(?:[\(（]?(\d{1,4})[\)）\.、．:：\s]+)\s*([A-Fa-f]{1,6}|对|错|正确|错误|√|×|T|F)(?=$|[\s,，;；\n【解析])/gi;
  while ((match = itemRegex.exec(answerSection)) !== null) {
    const num = parseInt(match[1], 10);
    const token = match[2];
    const ans = normalizeAnswerTokens(token);
    if (!Number.isNaN(num) && ans.length > 0 && !map.has(num)) {
      map.set(num, { answers: ans, isBoolean: isExplicitBooleanToken(token) });
    }
  }

  return map;
}

interface OptionTokenMatch {
  label: string;
  start: number;
  contentStart: number;
}

/**
 * Given all candidate option token matches of a consistent style,
 * find the best monotonic chain starting at 'A' (A -> B -> C -> D ...).
 * Prefers the longest chain; breaks ties by choosing the latest chain (options come after stem).
 */
function pickBestOptionChain(candidates: OptionTokenMatch[]): OptionTokenMatch[] {
  let best: OptionTokenMatch[] = [];

  for (let i = 0; i < candidates.length; i++) {
    if (candidates[i].label !== 'A') continue;

    const chain: OptionTokenMatch[] = [candidates[i]];
    let expectedCode = 'B'.charCodeAt(0);

    for (let j = i + 1; j < candidates.length; j++) {
      const code = candidates[j].label.charCodeAt(0);
      if (code === expectedCode) {
        chain.push(candidates[j]);
        expectedCode++;
      }
    }

    if (chain.length >= 2) {
      if (
        chain.length > best.length ||
        (chain.length === best.length && chain[0].start > (best[0]?.start ?? -1))
      ) {
        best = chain;
      }
    }
  }

  return best;
}

function collectMatches(text: string, regex: RegExp): OptionTokenMatch[] {
  const results: OptionTokenMatch[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const label = m[1].toUpperCase();
    results.push({
      label,
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }
  return results;
}

/**
 * Split inline or multiline options from a block of text.
 * Uses consistent-style chain detection so inline stem answers like "(A)" or "（AB）"
 * never get confused with Option A.
 */
function extractOptions(text: string): { stem: string; options: QuestionOption[] } {
  // Style 1: Standard punctuated options: A. / A、 / A． / A) / A） / A: / A：
  // Use lookbehind so boundary chars (like \n) are never consumed, and [ \t]* so trailing \n is preserved.
  const punctuatedCandidates = collectMatches(
    text,
    /(?<=^|[\n\s\u4e00-\u9fff。，；？！\)）\]】])([A-F])[\.、．\)）:：][ \t]*/g
  );
  let bestChain = pickBestOptionChain(punctuatedCandidates);

  // Style 2: Parenthesized options: (A) / （A） — only valid if (B) / （B） also exists
  if (bestChain.length < 2) {
    const parenCandidates = collectMatches(
      text,
      /(?<=^|[\n\s\u4e00-\u9fff。，；？！])[\(（]([A-F])[\)）][ \t]*/g
    );
    bestChain = pickBestOptionChain(parenCandidates);
  }

  // Style 3: Line-start space-separated options without punctuation: "A 选项一\nB 选项二"
  if (bestChain.length < 2) {
    const lineSpaceCandidates = collectMatches(
      text,
      /(?<=^|\n)[ \t]*([A-F])[ \t]+(?=\S)/g
    );
    bestChain = pickBestOptionChain(lineSpaceCandidates);
  }

  if (bestChain.length < 2) {
    return { stem: text.trim(), options: [] };
  }

  const stem = text.slice(0, bestChain[0].start).trim();
  const options: QuestionOption[] = bestChain.map((cur, idx) => {
    const nextStart = idx + 1 < bestChain.length ? bestChain[idx + 1].start : text.length;
    const optText = text
      .slice(cur.contentStart, nextStart)
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    return {
      id: cur.label,
      text: optText,
    };
  });

  return { stem, options };
}

/**
 * Extract inline answer inside parentheses like:
 * （A）, ( B ), （ABC）, （A、B、C）, (A, B, D), （A B C）, （对）, （√）
 * Picks the last matching parentheses in the stem to avoid false matches earlier in the sentence.
 */
function extractInlineParenthesesAnswer(stem: string): {
  cleanedStem: string;
  answers: string[];
  isBoolean: boolean;
} {
  const inlineAnsRegex =
    /[\(（]\s*([A-Fa-f](?:\s*[,，、;；\s]*[A-Fa-f])*|对|错|正确|错误|√|×)\s*[\)）]/g;

  const matches: Array<{ full: string; token: string; index: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = inlineAnsRegex.exec(stem)) !== null) {
    matches.push({ full: m[0], token: m[1], index: m.index });
  }

  if (matches.length === 0) {
    return { cleanedStem: stem, answers: [], isBoolean: false };
  }

  const chosen = matches[matches.length - 1];
  const answers = normalizeAnswerTokens(chosen.token);
  const isBoolean = isExplicitBooleanToken(chosen.token);

  const cleanedStem =
    stem.slice(0, chosen.index) +
    '（  ）' +
    stem.slice(chosen.index + chosen.full.length);

  return { cleanedStem, answers, isBoolean };
}

function detectSectionHeader(line: string): QuestionType | 'other' | null {
  const trimmed = line.trim();
  const isSectionLine =
    /^(?:[一二三四五六七八九十]+[、\.．\s]+|第[一二三四五六七八九十\d]+[部节章篇][\s:：]*|【)/.test(
      trimmed
    ) ||
    /^(?:单项选择|单选|多项选择|多选|不定项选择|不定项|判断|是非)题?[\s（(【:：]/.test(trimmed);

  if (!isSectionLine || trimmed.length > 45) return null;

  if (/多选|多项选择|不定项/.test(trimmed)) return 'multiple';
  if (/单选|单项选择/.test(trimmed)) return 'single';
  if (/判断|是非/.test(trimmed)) return 'boolean';
  if (/选择/.test(trimmed)) return 'single';
  return 'other';
}

/**
 * Parse raw text (from PDF or pasted by user) into structured Question objects.
 */
export function parseQuestionsFromText(rawText: string): Question[] {
  const normalizedText = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00A0/g, ' ');

  // Detect optional end-of-document answer key section
  let bodyText = normalizedText;
  let answerKeyMap = new Map<
    number,
    { answers: string[]; isBoolean: boolean; explanation?: string }
  >();

  const answerSectionHeader = normalizedText.match(
    /\n\s*(?:参考答案与解析|参考答案及解析|参考答案|标准答案|答案汇总|答案与解析)\s*\n/
  );
  if (answerSectionHeader && answerSectionHeader.index !== undefined) {
    if (answerSectionHeader.index > normalizedText.length * 0.35) {
      bodyText = normalizedText.slice(0, answerSectionHeader.index);
      const answerSection = normalizedText.slice(
        answerSectionHeader.index + answerSectionHeader[0].length
      );
      answerKeyMap = parseAnswerKeySection(answerSection);
    }
  }

  // Identify question starts line-by-line while tracking section headers
  const lines = bodyText.split('\n');
  const questionStartPattern =
    /^\s*(?:第\s*(\d{1,4})\s*题[\.、．:：\s]*|[\(（](\d{1,4})[\)）]\s*|(\d{1,4})\s*[\.、．\)）]\s*)/;

  const blocks: Array<{
    num: number;
    content: string;
    sectionType: QuestionType | null;
  }> = [];
  let currentBlock: {
    num: number;
    lines: string[];
    sectionType: QuestionType | null;
  } | null = null;
  let currentSectionType: QuestionType | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Skip standalone page numbers like "- 1 -" or "第 1 页" or "1 / 10"
    if (
      /^[-—\s]*\d{1,4}[-—\s]*$/.test(trimmed) ||
      /^第\s*\d+\s*页/.test(trimmed) ||
      /^\d{1,3}\s*\/\s*\d{1,3}$/.test(trimmed)
    ) {
      continue;
    }

    const sectionHeader = detectSectionHeader(trimmed);
    if (sectionHeader) {
      if (currentBlock) {
        blocks.push({
          num: currentBlock.num,
          content: currentBlock.lines.join('\n'),
          sectionType: currentBlock.sectionType,
        });
        currentBlock = null;
      }
      currentSectionType = sectionHeader === 'other' ? null : sectionHeader;
      continue;
    }

    const match = line.match(questionStartPattern);
    if (match) {
      const numStr = match[1] || match[2] || match[3] || match[4];
      const num = parseInt(numStr, 10);
      const rest = line.slice(match[0].length).trim();

      const isPlausibleNext =
        !currentBlock ||
        num === 1 ||
        (num > currentBlock.num && num <= currentBlock.num + 20);

      if (isPlausibleNext) {
        if (currentBlock) {
          blocks.push({
            num: currentBlock.num,
            content: currentBlock.lines.join('\n'),
            sectionType: currentBlock.sectionType,
          });
        }
        currentBlock = {
          num,
          lines: rest ? [rest] : [],
          sectionType: currentSectionType,
        };
        continue;
      }
    }

    if (currentBlock) {
      currentBlock.lines.push(trimmed);
    }
  }

  if (currentBlock) {
    blocks.push({
      num: currentBlock.num,
      content: currentBlock.lines.join('\n'),
      sectionType: currentBlock.sectionType,
    });
  }

  const questions: Question[] = [];
  const baseTimestamp = Date.now();

  blocks.forEach((block, idx) => {
    let working = block.content;
    let explanation: string | undefined;
    let answers: string[] = [];
    let isExplicitBoolean = false;

    // 1. Extract explanation
    const expMatch = working.match(
      /(?:^|\n)\s*(?:【?答案解析】?|【?试题解析】?|【?解析】?)\s*[:：]?\s*([\s\S]*)$/
    );
    if (expMatch && expMatch.index !== undefined) {
      explanation = expMatch[1].trim();
      working = working.slice(0, expMatch.index).trim();
    }

    // 2. Extract explicit answer line
    const ansLineMatch = working.match(
      /(?:^|\n)\s*(?:【?参考答案】?|【?正确答案】?|【?标准答案】?|【?答案】?|Answer)\s*[:：]?\s*([A-Fa-f对错正确√×TFtf\s,，、;；]+)(?:\n|$)/i
    );
    if (ansLineMatch && ansLineMatch.index !== undefined) {
      isExplicitBoolean = isExplicitBooleanToken(ansLineMatch[1]);
      answers = normalizeAnswerTokens(ansLineMatch[1]);
      working = (
        working.slice(0, ansLineMatch.index) +
        working.slice(ansLineMatch.index + ansLineMatch[0].length)
      ).trim();
    }

    // 3. Extract options and stem (style-consistent chain avoids stealing "(A)" from stem)
    let { stem, options } = extractOptions(working);

    // 4. If answer still empty, check inline parentheses in stem like "(A)", "（ABC）", "（A、B、C）"
    if (answers.length === 0) {
      const inlineRes = extractInlineParenthesesAnswer(stem);
      if (inlineRes.answers.length > 0) {
        stem = inlineRes.cleanedStem;
        answers = inlineRes.answers;
        isExplicitBoolean = inlineRes.isBoolean;
      }
    }

    // 5. Fallback to end-of-document answer key
    if (answers.length === 0 && answerKeyMap.has(block.num)) {
      const keyEntry = answerKeyMap.get(block.num)!;
      answers = keyEntry.answers;
      isExplicitBoolean = keyEntry.isBoolean;
      if (!explanation && keyEntry.explanation) {
        explanation = keyEntry.explanation;
      }
    }

    // 6. Determine question type accurately (never misclassify choice questions as boolean)
    let type: QuestionType = 'single';
    if (options.length === 0) {
      if (isExplicitBoolean || block.sectionType === 'boolean') {
        type = 'boolean';
        options = [
          { id: 'A', text: '正确' },
          { id: 'B', text: '错误' },
        ];
      } else {
        return;
      }
    } else {
      if (
        options.length === 2 &&
        /^(正确|对|True)$/i.test(options[0].text.trim()) &&
        /^(错误|错|False)$/i.test(options[1].text.trim())
      ) {
        type = 'boolean';
      } else if (
        answers.length > 1 ||
        block.sectionType === 'multiple' ||
        /多选|多项选择|不定项/.test(stem)
      ) {
        type = 'multiple';
      } else {
        type = 'single';
      }
    }

    // Filter answers to valid option IDs
    const validIds = new Set(options.map((o) => o.id));
    answers = answers.filter((a) => validIds.has(a));

    if (!stem.trim()) return;

    questions.push({
      id: `q-${baseTimestamp}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      index: questions.length + 1,
      type,
      stem: stem.replace(/\n+/g, ' ').trim(),
      options,
      answers,
      explanation: explanation || undefined,
    });
  });

  return questions;
}
