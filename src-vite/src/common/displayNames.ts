/**
 * Names the backend generates for people the user has not named yet.
 * They use a language-neutral stored form and are translated only for display.
 */

type Translate = (key: string, named?: any) => string;

/** Mirrors `t_common::AUTO_PERSON_NAME_PREFIX` on the Rust side. */
export const AUTO_PERSON_NAME_PREFIX = 'Person';

const AUTO_PERSON_NAME = new RegExp(`^${AUTO_PERSON_NAME_PREFIX} (\\d+)$`);

/** The cluster number behind an auto-generated person name, or null for a real name. */
export function autoPersonNameIndex(name?: string | null): number | null {
  const match = AUTO_PERSON_NAME.exec(String(name ?? '').trim());
  return match ? Number(match[1]) : null;
}

/** The auto name of person `index` as the stored language-neutral form. */
export function autoPersonName(index: number): string {
  return `${AUTO_PERSON_NAME_PREFIX} ${index}`;
}

/** The auto name of person `index` in the current interface language. */
export function localizedAutoPersonName(index: number, t: Translate): string {
  return t('person.auto_name', { n: index });
}

/** A person's name for display, translating only generated names. */
export function personDisplayName(person: any, t: Translate): string {
  const index = autoPersonNameIndex(person?.name);
  if (index !== null) return localizedAutoPersonName(index, t);
  return String(person?.name ?? '').trim() || t('menu.person.unnamed');
}

/** Keep an untouched generated name in its stored form during rename. */
export function canonicalPersonName(name: string, index: number | null, t: Translate): string {
  if (index !== null && name.trim() === localizedAutoPersonName(index, t)) {
    return autoPersonName(index);
  }
  return name;
}
