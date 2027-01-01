import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { GlobalStandardProps, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import { LANGUAGES, languageByCode, type LanguageCode } from '../shared/languages.ts'
import { LIVE_CHUNK_SECONDS } from './audio.ts'
import { CHUNK_STEP, MAX_CHUNKS, MIN_CHUNKS } from './chunk-limit.ts'
import type { NS } from './locales.ts'

interface VoiceSettingsProps {
  readonly useDocumentPortal: GlobalStandardProps['useDocumentPortal']
  readonly t: TranslateNS<typeof NS>
  readonly language: string
  readonly autoSend: boolean
  readonly maxChunks: number
  readonly chunkLimitSaved: boolean
  readonly onChunkLimitChange: (count: number) => void
  readonly onLanguageChange: (language: LanguageCode) => void
  readonly onAutoSendChange: (enabled: boolean) => void
}

type Panel = 'closed' | 'settings' | 'languages'

function Chevron() {
  return (
    <svg className="ds-voice-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="m2.5 4.5 3.5 3.5 3.5-3.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** The slot's portal keeps the chooser clear of the composer's overflow clips. */
export function VoiceSettings({
  useDocumentPortal, t, language, autoSend, maxChunks, chunkLimitSaved,
  onLanguageChange, onAutoSendChange, onChunkLimitChange,
}: VoiceSettingsProps) {
  const Portal = useDocumentPortal()
  const id = useId()
  const anchor: CSSProperties & { '--ds-voice-anchor': string } = {
    '--ds-voice-anchor': `--ds-voice-${id.replace(/[^\w-]/g, '')}`,
  }
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const languageButton = useRef<HTMLButtonElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const seconds = maxChunks * LIVE_CHUNK_SECONDS
  const [panel, setPanel] = useState<Panel>('closed')
  const open = panel !== 'closed'
  const name = languageByCode(language)?.name ?? language
  const description = [t('voiceSettings'), name, autoSend && t('autoSendOn')].filter(Boolean).join(', ')

  useLayoutEffect(() => {
    if (panel === 'settings') languageButton.current?.focus({ preventScroll: true })
  }, [panel])

  useEffect(() => {
    const doc = trigger.current?.ownerDocument
    if (!open || !doc) return
    function dismissOutside(event: Event) {
      const target = event.target as Node
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setPanel('closed')
    }
    doc.addEventListener('pointerdown', dismissOutside, true)
    doc.addEventListener('focusin', dismissOutside, true)
    return () => {
      doc.removeEventListener('pointerdown', dismissOutside, true)
      doc.removeEventListener('focusin', dismissOutside, true)
    }
  }, [open])

  function close() {
    setPanel('closed')
    trigger.current?.focus({ preventScroll: true })
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return
    const lastInDirection = event.shiftKey ? languageButton : slider
    if (event.key === 'Escape') {
      if (panel === 'languages') setPanel('settings')
      else close()
    } else if (event.key === 'Tab' && panel === 'settings' && event.target === lastInDirection.current) {
      close()
    } else if (event.target === slider.current) {
      return
    } else if (panel === 'settings' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      const fromLanguage = event.target === languageButton.current
      const next = event.key === 'ArrowDown' ? (fromLanguage ? toggle : slider) : (fromLanguage ? slider : languageButton)
      next.current?.focus()
    } else if (event.key === 'ArrowRight' && event.target === languageButton.current) {
      setPanel('languages')
    } else {
      return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <>
      <button
        type="button" ref={trigger} className="ds-voice-trigger" style={anchor}
        title={description} aria-label={description} aria-haspopup="dialog"
        aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => setPanel(open ? 'closed' : 'settings')}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setPanel('settings')
          }
        }}
      >
        <span className="ds-voice-name">{name}</span>
        <span className="ds-voice-code">{language.toUpperCase()}</span>
        {autoSend && (
          <svg className="ds-voice-auto" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 7 14 2 9 14 7 9 2 7Zm5 2 7-7" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none" />
          </svg>
        )}
        <Chevron />
      </button>
      {open && (
        <Portal>
          <div
            ref={menu} className="ds-voice-menu" style={anchor} id={id}
            role="dialog" aria-label={t('voiceSettings')} onKeyDown={handleKeys}
          >
            {panel === 'settings' ? (
              <>
                <button type="button" ref={languageButton} className="ds-voice-row" onClick={() => setPanel('languages')}>
                  <span>{t('language')}</span>{' '}
                  <span className="ds-voice-value" title={name}>{name}</span>
                  <Chevron />
                </button>
                <button
                  type="button" ref={toggle} className="ds-voice-row" role="switch"
                  aria-checked={autoSend} onClick={() => onAutoSendChange(!autoSend)}
                >
                  {t('autoSend')}
                  <span className="ds-voice-track" aria-hidden="true" />
                </button>
                <div className="ds-voice-chunks">
                  <div className="ds-voice-row">
                    <label htmlFor={`${id}-chunks`}>{t('maxChunks')}</label>
                    <span className="ds-voice-value">{maxChunks} · ≈{t('seconds', { seconds })}</span>
                  </div>
                  <input
                    ref={slider} id={`${id}-chunks`} type="range"
                    min={MIN_CHUNKS} max={MAX_CHUNKS} step={CHUNK_STEP} value={maxChunks}
                    aria-valuetext={t('chunkDuration', { count: maxChunks, seconds })}
                    onChange={event => onChunkLimitChange(event.currentTarget.valueAsNumber)}
                  />
                  <div className="ds-voice-bounds" aria-hidden="true"><span>{MIN_CHUNKS}</span><span>{MAX_CHUNKS}</span></div>
                  {!chunkLimitSaved && <div role="status">{t('chunkLimitUnsaved')}</div>}
                </div>
              </>
            ) : (
              <LanguagePicker
                t={t} language={language} onBack={() => setPanel('settings')}
                onSelect={code => {
                  if (code !== language) onLanguageChange(code)
                  setPanel('settings')
                }}
              />
            )}
          </div>
        </Portal>
      )}
    </>
  )
}

interface LanguagePickerProps {
  readonly t: VoiceSettingsProps['t']
  readonly language: string
  readonly onBack: () => void
  readonly onSelect: VoiceSettingsProps['onLanguageChange']
}

function LanguagePicker({ t, language, onBack, onSelect }: LanguagePickerProps) {
  const listId = useId()
  const back = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const highlighted = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(() => Math.max(0, LANGUAGES.findIndex(entry => entry.code === language)))
  const filter = query.trim().toLowerCase()
  const choices = LANGUAGES.filter(entry => entry.name.toLowerCase().includes(filter) || entry.code === filter)
    .sort((left, right) => Number(right.code === filter) - Number(left.code === filter))
  const active = choices[index]

  useLayoutEffect(() => {
    const touch = search.current?.ownerDocument.defaultView?.matchMedia?.('(pointer: coarse)').matches
    const initialFocus = touch ? back : search
    initialFocus.current?.focus({ preventScroll: true })
  }, [])

  useLayoutEffect(() => {
    highlighted.current?.scrollIntoView?.({ block: 'nearest' })
  }, [active, query])

  function handleSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Tab' && !event.shiftKey) {
      onBack()
    } else if (event.key === 'Enter') {
      if (active) onSelect(active.code)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (choices.length) setIndex((index + step + choices.length) % choices.length)
    } else {
      return
    }
    event.stopPropagation()
    event.preventDefault()
  }

  return (
    <>
      <div className="ds-voice-search">
        <button type="button" ref={back} onClick={onBack} aria-label={t('back')}><Chevron /></button>
        <input
          ref={search} role="combobox" aria-expanded="true" aria-autocomplete="list"
          aria-label={t('searchLanguages')} placeholder={t('searchLanguages')} autoComplete="off"
          aria-controls={listId} aria-activedescendant={active && `${listId}-${active.code}`}
          value={query} onKeyDown={handleSearchKey}
          onChange={event => {
            setQuery(event.target.value)
            setIndex(0)
          }}
        />
      </div>
      <div className="ds-voice-options" id={listId} role="listbox" aria-label={t('language')}>
        {choices.map(entry => (
          <button
            key={entry.code} id={`${listId}-${entry.code}`} type="button" className="ds-voice-row"
            ref={active === entry ? highlighted : undefined} data-active={active === entry}
            tabIndex={-1} role="option" aria-selected={entry.code === language}
            onClick={() => onSelect(entry.code)}
          >
            {entry.name}
            {entry.code === language && (
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="m3 8 3.5 3.5 6.5-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </svg>
            )}
          </button>
        ))}
      </div>
      {!choices.length && <div className="ds-voice-empty" role="status">{t('noLanguages')}</div>}
    </>
  )
}
