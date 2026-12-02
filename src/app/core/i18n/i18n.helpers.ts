import { Language } from '../api/models/common/common.enums';

export function browserLanguage(): Language {
  return navigator.language.toLowerCase().startsWith('uk') ? Language.Uk : Language.En;
}
