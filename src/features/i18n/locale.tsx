"use client";
import { createContext, useContext, useTransition } from "react";
import { Languages } from "lucide-react";
import messages from "./de.json";
import { chooseLanguage } from "./actions";

export type Language = "de" | "en";
const Locale = createContext<Language>("en");
const german: Record<string, string> = messages;
function translator(language: Language) {
  return Object.assign(
    (value: string) => (language === "de" && Object.hasOwn(german, value) ? german[value] : value),
    { language }
  );
}
const translators = { en: translator("en"), de: translator("de") };
export function useTranslator() {
  return translators[useContext(Locale)];
}
export function LocaleProvider({
  language,
  children,
}: {
  language: Language;
  children: React.ReactNode;
}) {
  return <Locale.Provider value={language}>{children}</Locale.Provider>;
}

export function LanguageSelect() {
  const tr = useTranslator();
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center justify-between gap-3 text-sm font-medium">
      <span className="tool-row">
        <Languages className="size-4" />
        {tr("Language")}
      </span>
      <select
        aria-label={tr("Language")}
        className="rounded-lg border bg-background px-2 py-1.5"
        value={tr.language}
        disabled={pending}
        onChange={(e) => {
          const language = e.target.value;
          start(() => chooseLanguage(language));
        }}
      >
        <option value="de">Deutsch</option>
        <option value="en">English</option>
      </select>
    </label>
  );
}
