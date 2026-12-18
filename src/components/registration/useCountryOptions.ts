import { useEffect, useState } from "react";
import { COUNTRY_CODES } from "@/lib/countries";
import type { Language } from "@/lib/registration-fields";

/**
 * Country names in the visitor's language. Built after hydration because
 * the server's and the browser's country-name data can differ slightly.
 */
export function useCountryOptions(lang: Language) {
  const [countryOptions, setCountryOptions] = useState<{ code: string; name: string }[]>([]);
  useEffect(() => {
    const names = new Intl.DisplayNames([lang], { type: "region" });
    const list = COUNTRY_CODES.map((code) => ({ code, name: names.of(code) ?? code }));
    list.sort((a, b) => a.name.localeCompare(b.name, lang));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- derived from a browser API
    setCountryOptions(list);
  }, [lang]);
  return countryOptions;
}
