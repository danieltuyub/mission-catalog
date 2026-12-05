import { currentLanguage } from '../i18n'

/** The text in the viewer's language; the other one when that is empty. */
export const localized = (es: string, en: string): string => (currentLanguage() === 'en' ? en || es : es || en)
