import "server-only";
import { cookies } from "next/headers";
import words from "@/lib/chat-words.json";
import { chatLangFromCookies, type ChatLang } from "@/lib/chat-translate";

// Chat screens (FLAME PH Chat, Phase 6): English, Filipino (Taglish) or Bisaya, chosen on the chat screen and kept in
// the "chat_lang" cookie (same cookie name on all four sites). lib/chat-words.json is MarketplacePH's chat word file
// (its English and Filipino chat.* words, plus Taglish-friendly Filipino and Bisaya), the same file on all four sites.

export type ChatWords = Record<string, string>;
const W = words as unknown as { en: ChatWords; fil: ChatWords; ceb: ChatWords };

export function makeChatT(list: ChatWords) {
  return (key: string, vars?: Record<string, string | number>) => {
    let s = list[key] ?? W.en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}

/** The member's chat language on this device, its words (sent to the browser: one language only) and t(). */
export async function getChatWords(): Promise<{ lang: ChatLang; words: ChatWords; t: ReturnType<typeof makeChatT> }> {
  const jar = await cookies();
  const lang = chatLangFromCookies((n) => jar.get(n)?.value);
  return { lang, words: W[lang], t: makeChatT(W[lang]) };
}

/** Translate is on when the site has a Google key (Vercel setting GOOGLE_TRANSLATE_API_KEY). */
export const translateConfigured = () => Boolean(process.env.GOOGLE_TRANSLATE_API_KEY);
