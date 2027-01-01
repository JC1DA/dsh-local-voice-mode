/** The 74 TinyASR language codes and the pack that recognizes each one. */

/** One selectable language. */
export interface LanguageEntry {
  /** ISO 639-1 code, or a Norwegian variant code. */
  readonly code: string
  /** Exact model code when TinyASR does not accept the saved code. */
  readonly modelCode?: string
  /** Display name in English. */
  readonly name: string
  /** TinyASR pack that recognizes the language. */
  readonly pack: string
}

/** Language codes in picker order. */
export const LANGUAGES = [
  { code: 'af', name: 'Afrikaans', pack: 'nl-sv-no-da-is-af' },
  { code: 'am', name: 'Amharic', pack: 'am' },
  { code: 'ar', name: 'Arabic', pack: 'ar' },
  { code: 'as', name: 'Assamese', pack: 'gu-bn-pa-si-or-as' },
  { code: 'az', name: 'Azerbaijani', pack: 'tr-az' },
  { code: 'ba', name: 'Bashkir', pack: 'tt-ba' },
  { code: 'be', name: 'Belarusian', pack: 'be' },
  { code: 'bg', name: 'Bulgarian', pack: 'bg-sr-hr-bs-sl-mk' },
  { code: 'bn', name: 'Bengali', pack: 'bn' },
  { code: 'bs', name: 'Bosnian', pack: 'bg-sr-hr-bs-sl-mk' },
  { code: 'cs', name: 'Czech', pack: 'pl-cs-sk' },
  { code: 'da', name: 'Danish', pack: 'nl-sv-no-da-is-af' },
  { code: 'de', name: 'German', pack: 'fr-de' },
  { code: 'el', name: 'Greek', pack: 'el' },
  { code: 'en', name: 'English', pack: 'en-ru-uk' },
  { code: 'es', name: 'Spanish', pack: 'en-es-it-pt' },
  { code: 'et', name: 'Estonian', pack: 'hu-fi-et' },
  { code: 'fa', name: 'Persian', pack: 'fa' },
  { code: 'fi', name: 'Finnish', pack: 'hu-fi-et' },
  { code: 'fr', name: 'French', pack: 'fr-de' },
  { code: 'gu', name: 'Gujarati', pack: 'gu-bn-pa-si-or-as' },
  { code: 'he', name: 'Hebrew', pack: 'he' },
  { code: 'hi', name: 'Hindi', pack: 'hi-mr-ur' },
  { code: 'hr', name: 'Croatian', pack: 'bg-sr-hr-bs-sl-mk' },
  { code: 'hu', name: 'Hungarian', pack: 'hu-fi-et' },
  { code: 'hy', name: 'Armenian', pack: 'ka-hy' },
  { code: 'id', name: 'Indonesian', pack: 'id-ms' },
  { code: 'is', name: 'Icelandic', pack: 'nl-sv-no-da-is-af' },
  { code: 'it', name: 'Italian', pack: 'en-es-it-pt' },
  { code: 'ja', name: 'Japanese', pack: 'ja' },
  { code: 'ka', name: 'Georgian', pack: 'ka-hy' },
  { code: 'kk', name: 'Kazakh', pack: 'kk-ky' },
  { code: 'km', name: 'Khmer', pack: 'en-km' },
  { code: 'kn', name: 'Kannada', pack: 'ta-te-kn-ml' },
  { code: 'ko', name: 'Korean', pack: 'ko' },
  { code: 'ku', name: 'Kurdish', pack: 'ku' },
  { code: 'ky', name: 'Kyrgyz', pack: 'kk-ky' },
  { code: 'lo', name: 'Lao', pack: 'th-lo' },
  { code: 'lt', name: 'Lithuanian', pack: 'lt-lv' },
  { code: 'lv', name: 'Latvian', pack: 'lt-lv' },
  { code: 'mk', name: 'Macedonian', pack: 'bg-sr-hr-bs-sl-mk' },
  { code: 'ml', name: 'Malayalam', pack: 'ta-te-kn-ml' },
  { code: 'mn', name: 'Mongolian', pack: 'mn' },
  { code: 'mr', name: 'Marathi', pack: 'hi-mr-ur' },
  { code: 'ms', name: 'Malay', pack: 'id-ms' },
  { code: 'my', name: 'Burmese', pack: 'my' },
  { code: 'nb', modelCode: 'no-Bokmål', name: 'Norwegian Bokmål', pack: 'nl-sv-no-da-is-af' },
  { code: 'nl', name: 'Dutch', pack: 'nl-sv-no-da-is-af' },
  { code: 'nn', modelCode: 'no-Nynorsk', name: 'Norwegian Nynorsk', pack: 'nl-sv-no-da-is-af' },
  { code: 'or', name: 'Odia', pack: 'gu-bn-pa-si-or-as' },
  { code: 'pa', name: 'Punjabi', pack: 'gu-bn-pa-si-or-as' },
  { code: 'pl', name: 'Polish', pack: 'pl-cs-sk' },
  { code: 'pt', name: 'Portuguese', pack: 'en-es-it-pt' },
  { code: 'ro', name: 'Romanian', pack: 'ro-sq' },
  { code: 'ru', name: 'Russian', pack: 'en-ru-uk' },
  { code: 'si', name: 'Sinhala', pack: 'gu-bn-pa-si-or-as' },
  { code: 'sk', name: 'Slovak', pack: 'pl-cs-sk' },
  { code: 'sl', name: 'Slovenian', pack: 'bg-sr-hr-bs-sl-mk' },
  { code: 'sq', name: 'Albanian', pack: 'ro-sq' },
  { code: 'sr', name: 'Serbian', pack: 'bg-sr-hr-bs-sl-mk' },
  { code: 'sv', name: 'Swedish', pack: 'nl-sv-no-da-is-af' },
  { code: 'ta', name: 'Tamil', pack: 'ta-te-kn-ml' },
  { code: 'te', name: 'Telugu', pack: 'ta-te-kn-ml' },
  { code: 'tg', name: 'Tajik', pack: 'tg' },
  { code: 'th', name: 'Thai', pack: 'th-lo' },
  { code: 'tk', name: 'Turkmen', pack: 'tk' },
  { code: 'tr', name: 'Turkish', pack: 'tr-az' },
  { code: 'tt', name: 'Tatar', pack: 'tt-ba' },
  { code: 'uk', name: 'Ukrainian', pack: 'en-ru-uk' },
  { code: 'ur', name: 'Urdu', pack: 'hi-mr-ur' },
  { code: 'uz', name: 'Uzbek', pack: 'uz' },
  { code: 'vi', name: 'Vietnamese', pack: 'vi' },
  { code: 'yue', name: 'Cantonese', pack: 'yue' },
  { code: 'zh', name: 'Chinese', pack: 'zh' },
] as const satisfies readonly LanguageEntry[]

/** A language code from {@link LANGUAGES}. */
export type LanguageCode = typeof LANGUAGES[number]['code']
/** A pack name from {@link LANGUAGES}. */
export type LanguagePack = typeof LANGUAGES[number]['pack']

/** Look up one language entry by code. */
export function languageByCode(code: string): LanguageEntry | undefined {
  return LANGUAGES.find((entry) => entry.code === code)
}

/** Use the model variant when the picker code differs from TinyASR's code. */
export function modelCodeForLanguage(code: string): string {
  return languageByCode(code)?.modelCode ?? code
}

/** The pack that recognizes one language code. */
export function packForLanguage(code: string): LanguagePack | undefined {
  return languageByCode(code)?.pack as LanguagePack | undefined
}
