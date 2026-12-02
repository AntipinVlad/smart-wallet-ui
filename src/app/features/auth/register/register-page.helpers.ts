import { Language } from '../../../core/api/models/common/common.enums';
import { FALLBACK_ZONE } from '../auth-form.constants';

export function supportedZones(): readonly string[] {
  const zones = Intl.supportedValuesOf('timeZone');
  return zones.includes(FALLBACK_ZONE) ? zones : [...zones, FALLBACK_ZONE];
}

export function toLanguage(code: string): Language {
  return Object.values(Language).find((language) => language === code) ?? Language.En;
}
