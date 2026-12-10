import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { updateDevice } from './data/deviceStore'
import { labelDate, localTime } from './data/values'
import { translate } from './messages'
import type { Language, MessageKey, MessageValues } from './messages'

const preferenceKey = 'preptrack:language'
const areaKeys: Record<string, MessageKey> = { 'Khu chung': 'commonArea', 'Tủ trước': 'frontFridge', 'Tủ sau': 'backFridge' }
const categoryKeys: Record<string, MessageKey> = {
  'Milk & Dairy': 'dairy', Frozen: 'frozen', 'Fresh Fruits': 'fruit', 'Bakery & Desserts': 'dessert',
  'Tea & Coffee': 'drinks', 'Jelly & Toppings': 'toppings', Foam: 'foam', 'Other Prep': 'otherPrep',
}
const recordKeys: Record<string, MessageKey> = {
  'Tem cũ': 'oldLabel',
  'Cần đối chiếu ngày trên tem': 'checkLabelDates',
  'Cần đối chiếu tem cũ': 'checkOldLabel',
  'Tồn thay đổi trong lúc kiểm kê hoặc đang có chuyến giao': 'stockChanged',
  'Cần kiểm tra số lượng': 'checkAmount',
}
const unitKeys: Record<string, MessageKey> = {
  each: 'each', box: 'box', bag: 'bag', case: 'case', bottle: 'bottle', cup: 'cup', tray: 'tray', container: 'container',
}
const pluralPackages: Record<string, string> = { bag: 'bags', case: 'cases', bottle: 'bottles', box: 'boxes' }

function languageOf(value: string | null): Language {
  return value === 'vi' ? 'vi' : 'en'
}

function initialLanguage() {
  try { return languageOf(localStorage.getItem(preferenceKey)) } catch { return 'en' }
}

function localizedText(language: Language) {
  const t = (key: MessageKey, values?: MessageValues) => translate(language, key, values)
  const named = (keys: Record<string, MessageKey>, value: string) =>
    Object.hasOwn(keys, value) ? t(keys[value]) : value
  const unit = (value: string) => named(unitKeys, value)
  return {
    t, unit,
    amount: (value: string, unitId: string) => value + ' ' + (language === 'en' && Number(value) !== 1
      && Object.hasOwn(pluralPackages, unitId) ? pluralPackages[unitId] : unit(unitId)),
    date: (value: string | null) => value ? labelDate(value) : t('unknownDate'),
    time: (value: string | null) => value ? localTime(value, language) : t('notCounted'),
    area: (value: string) => named(areaKeys, value),
    category: (value: string) => named(categoryKeys, value),
    record: (value: string) => named(recordKeys, value),
  }
}

const Locale = createContext<ReturnType<typeof localizedText> & {
  language: Language; setLanguage: (value: Language) => void
} | null>(null)

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, selectLanguage] = useState<Language>(initialLanguage)
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === preferenceKey) selectLanguage(languageOf(event.newValue))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    document.documentElement.lang = language
    void updateDevice<Language>('language', () => language).catch(() => undefined)
  }, [language])
  const value = useMemo(() => ({
    ...localizedText(language), language,
    setLanguage(next: Language) {
      try { localStorage.setItem(preferenceKey, next) } catch { /* In-memory language still works. */ }
      selectLanguage(next)
    },
  }), [language])
  return <Locale.Provider value={value}>{children}</Locale.Provider>
}

export function useLocale() {
  const value = useContext(Locale)
  if (!value) throw new Error('LocaleProvider is required')
  return value
}
