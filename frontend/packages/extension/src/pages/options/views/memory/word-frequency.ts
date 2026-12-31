import charsDictionary from "../chars.txt?raw";

export interface MemoryWordFrequency {
  word: string;
  count: number;
}

const HAN_CHAR = /\p{Script=Han}/u;
const HAN_RUN = /^\p{Script=Han}+$/u;
const WORD_DICTIONARY = new Set(
  charsDictionary
    .trim()
    .replace(/^['"]|['"]$/gu, "")
    .split(",")
    .map((word) => word.trim().toLocaleLowerCase("zh-CN"))
    .filter(Boolean),
);
const MAX_DICTIONARY_WORD_LENGTH = Math.max(
  ...Array.from(WORD_DICTIONARY, (word) => Array.from(word).length),
);

const STOP_WORDS = new Set(
  [
    "的", "了", "是", "我", "你", "他", "她", "它", "我们", "你们", "他们",
    "这个", "那个", "这些", "那些", "一个", "一些", "什么", "怎么", "为什么",
    "因为", "所以", "但是", "而且", "然后", "可以", "已经", "正在", "对于",
    "以及", "如果", "还有", "没有", "不是", "不要", "非常", "比较", "很",
    "最", "都", "也", "又", "就", "才", "被", "把", "给", "和", "与", "在",
    "到", "从", "向", "为", "着", "过", "啊", "呢", "吧", "吗", "哦", "嗯",
    "喔", "哈", "嘛", "啦", "诶", "唔", "而", "及", "并", "则", "所", "其",
    "此", "该", "等", "下", "上", "中",
  ],
);
const ORDERED_STOP_WORDS = Array.from(STOP_WORDS).sort(
  (a, b) => b.length - a.length,
);

const ENGLISH_STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "for",
  "from", "had", "has", "have", "he", "her", "hers", "him", "his", "i",
  "if", "in", "into", "is", "it", "its", "me", "my", "of", "on", "or",
  "our", "ours", "she", "that", "the", "their", "them", "they", "this",
  "to", "was", "we", "were", "what", "when", "where", "which", "who",
  "will", "with", "you", "your",
]);

interface WordSegment {
  segment: string;
  index: number;
  isWordLike?: boolean;
}

interface WordSegmenter {
  segment(text: string): Iterable<WordSegment>;
}

interface IntlWithSegmenter {
  Segmenter?: new (
    locale: string,
    options: { granularity: "word" },
  ) => WordSegmenter;
}

const Segmenter: IntlWithSegmenter["Segmenter"] = Reflect.get(
  Intl,
  "Segmenter",
);
const segmenter = Segmenter
  ? new Segmenter("zh-CN", { granularity: "word" })
  : null;

interface SegmentationPath {
  matchedCharacters: number;
  tokens: string[];
}

const isBetterPath = (
  candidate: SegmentationPath,
  current: SegmentationPath,
) => {
  if (candidate.matchedCharacters !== current.matchedCharacters) {
    return candidate.matchedCharacters > current.matchedCharacters;
  }
  if (candidate.tokens.length !== current.tokens.length) {
    return candidate.tokens.length < current.tokens.length;
  }
  return (
    (candidate.tokens[0]?.length ?? 0) > (current.tokens[0]?.length ?? 0)
  );
};

const trimStopWords = (text: string) => {
  let word = text;
  let changed = true;

  while (changed && Array.from(word).length > 1) {
    changed = false;
    for (const stopWord of ORDERED_STOP_WORDS) {
      if (word.startsWith(stopWord) && word.length > stopWord.length) {
        word = word.slice(stopWord.length);
        changed = true;
        break;
      }
      if (word.endsWith(stopWord) && word.length > stopWord.length) {
        word = word.slice(0, -stopWord.length);
        changed = true;
        break;
      }
    }
  }

  return word;
};

const splitWithDictionary = (text: string): string[] | null => {
  if (WORD_DICTIONARY.has(text)) return [text];

  const characters = Array.from(text);
  const paths: Array<SegmentationPath | undefined> = Array(
    characters.length + 1,
  ).fill(undefined);
  paths[characters.length] = {
    matchedCharacters: 0,
    tokens: [],
  };

  for (let start = characters.length - 1; start >= 0; start -= 1) {
    let bestPath: SegmentationPath | undefined;
    const maximumLength = Math.min(
      MAX_DICTIONARY_WORD_LENGTH,
      characters.length - start,
    );

    for (let length = 1; length <= maximumLength; length += 1) {
      const word = characters.slice(start, start + length).join("");
      const remainder = paths[start + length];
      if (!remainder) continue;

      if (length === 1 || !WORD_DICTIONARY.has(word)) continue;

      const candidate: SegmentationPath = {
        matchedCharacters: remainder.matchedCharacters + length,
        tokens: [word, ...remainder.tokens],
      };
      if (!bestPath || isBetterPath(candidate, bestPath)) {
        bestPath = candidate;
      }
    }

    paths[start] = bestPath;
  }

  const result = paths[0];
  if (
    !result ||
    result.matchedCharacters !== characters.length ||
    result.tokens.length < 2
  ) {
    return null;
  }
  return result.tokens;
};

const refineChineseSegment = (text: string) => {
  const trimmed = trimStopWords(text);
  if (!trimmed) return [];

  const dictionarySplit = splitWithDictionary(trimmed);
  if (dictionarySplit) return dictionarySplit;

  return [trimmed];
};

const shouldCount = (word: string) => {
  const normalized = word.toLocaleLowerCase("zh-CN");
  if (!normalized || STOP_WORDS.has(normalized)) return false;
  if (
    HAN_RUN.test(normalized) &&
    Array.from(normalized).length === 1 &&
    !WORD_DICTIONARY.has(normalized)
  ) {
    return false;
  }
  if (/^[\p{N}_]+$/u.test(normalized)) return false;
  if (
    !HAN_CHAR.test(normalized) &&
    (normalized.length < 2 || ENGLISH_STOP_WORDS.has(normalized))
  ) {
    return false;
  }
  return true;
};

export const tokenizeMemoryText = (text: string): string[] => {
  const tokens: string[] = [];
  if (!segmenter) {
    const fallbackTokens = text.match(/[\p{Script=Han}]+|[\p{L}\p{N}]+/gu) ?? [];
    fallbackTokens.forEach((token) => {
      const normalized = token.toLocaleLowerCase("zh-CN");
      const words = HAN_RUN.test(normalized)
        ? refineChineseSegment(normalized)
        : [normalized];
      words.forEach((word) => {
        if (shouldCount(word)) tokens.push(word);
      });
    });
    return tokens;
  }

  let chineseSegments: string[] = [];
  let previousChineseEnd = -1;

  const flushChineseSegments = () => {
    if (chineseSegments.length === 0) return;

    const expanded = chineseSegments.flatMap(refineChineseSegment);
    for (let index = 0; index < expanded.length; index += 1) {
      const current = expanded[index];
      const next = expanded[index + 1];
      if (
        next &&
        Array.from(current).length === 1 &&
        Array.from(next).length === 1 &&
        WORD_DICTIONARY.has(current + next)
      ) {
        if (shouldCount(current + next)) tokens.push(current + next);
        index += 1;
      } else if (shouldCount(current)) {
        tokens.push(current);
      }
    }

    chineseSegments = [];
    previousChineseEnd = -1;
  };

  for (const segment of segmenter.segment(text)) {
    const word = segment.segment.toLocaleLowerCase("zh-CN");
    if (segment.isWordLike && HAN_RUN.test(word)) {
      if (
        previousChineseEnd !== -1 &&
        previousChineseEnd !== segment.index
      ) {
        flushChineseSegments();
      }
      chineseSegments.push(word);
      previousChineseEnd = segment.index + segment.segment.length;
      continue;
    }

    flushChineseSegments();
    if (segment.isWordLike && shouldCount(word)) tokens.push(word);
  }

  flushChineseSegments();
  return tokens;
};

export const getMemoryWordFrequencies = (
  memoryTexts: string[],
): MemoryWordFrequency[] => {
  const counts = new Map<string, number>();

  memoryTexts.forEach((text) => {
    tokenizeMemoryText(text).forEach((word) => {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    });
  });

  return Array.from(counts, ([word, count]) => ({ word, count })).sort(
    (a, b) => b.count - a.count || a.word.localeCompare(b.word, "zh-CN"),
  );
};
