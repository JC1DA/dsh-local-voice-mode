/** Every language code maps to a pinned pack and every pack is reachable. */
import { describe, expect, it } from 'vitest'
import { LANGUAGES, languageByCode, modelCodeForLanguage, packForLanguage, type LanguagePack } from '../src/shared/languages.ts'
import { PACK_ASSETS } from '../src/runtime/manifest.ts'

describe('LANGUAGES', () => {
  it('lists 74 unique language codes', () => {
    expect(LANGUAGES.length).toBe(74)
    const codes = LANGUAGES.map((entry) => entry.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const code of codes) expect(code).toMatch(/^[a-z]{2,3}$/)
  })

  it('maps every language to a pack in the pinned manifest', () => {
    for (const entry of LANGUAGES) expect(Object.hasOwn(PACK_ASSETS, entry.pack)).toBe(true)
  })

  it('reaches every pack from at least one language', () => {
    const packs = new Set(LANGUAGES.map((entry) => entry.pack))
    for (const pack of Object.keys(PACK_ASSETS)) expect(packs.has(pack as LanguagePack)).toBe(true)
  })

  it('selects the Norwegian model variants without changing saved codes or the shared pack', () => {
    expect(modelCodeForLanguage('nb')).toBe('no-Bokmål')
    expect(modelCodeForLanguage('nn')).toBe('no-Nynorsk')
    expect(packForLanguage('nb')).toBe('nl-sv-no-da-is-af')
    expect(packForLanguage('nn')).toBe(packForLanguage('nb'))
    expect(languageByCode('nb')?.code).toBe('nb')
    expect(languageByCode('nn')?.code).toBe('nn')
  })

  it('passes all other picker codes to TinyASR unchanged', () => {
    for (const { code } of LANGUAGES) {
      if (code !== 'nb' && code !== 'nn') expect(modelCodeForLanguage(code)).toBe(code)
    }
  })

  it('looks up known and unknown codes', () => {
    expect(languageByCode('en')?.name).toBe('English')
    expect(packForLanguage('en')).toBe('en-ru-uk')
    expect(packForLanguage('zh')).toBe('zh')
    expect(languageByCode('xx')).toBeUndefined()
    expect(packForLanguage('xx')).toBeUndefined()
  })
})
