/** Every language code maps to a pinned pack and every pack is reachable. */
import { describe, expect, it } from 'vitest'
import { LANGUAGES, languageByCode, packForLanguage, type LanguagePack } from '../src/shared/languages.ts'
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

  it('looks up known and unknown codes', () => {
    expect(languageByCode('en')?.name).toBe('English')
    expect(packForLanguage('en')).toBe('en-ru-uk')
    expect(packForLanguage('zh')).toBe('zh')
    expect(languageByCode('xx')).toBeUndefined()
    expect(packForLanguage('xx')).toBeUndefined()
  })
})
