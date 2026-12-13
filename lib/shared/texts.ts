// Every sentence a user reads, in Turkish, in one place. A program passes `texts` to replace any
// of them (its own words: "Çağrı", "Arıza kaydı"); `{name}` marks a value filled in.

const SLA_TEXTS = {
  priorityRules: {
    notFound:
      "Öncelik kuralı bulunamadı; silinmiş olabilir. Listeyi yenileyip yeniden seçin.",
    fieldInvalid:
      "Koşul alanı geçersiz: küçük harf, rakam ve alt çizgiyle, noktayla ayrılmış en çok {max} karakter (ör. kanal, triage.isinma_yok).",
    valueRequired: "Koşul değerini yazın.",
    valueLong: "Koşul değeri en çok {max} karakter olabilir.",
    points: "Puan -{max} ile {max} arasında bir tam sayı olmalı.",
    descriptionLong: "Açıklama en çok {max} karakter olabilir.",
    active: "Etkin seçimi evet ya da hayır olmalı.",
    duplicate:
      "Bu koşul için zaten bir kural var ({field} = {value}); onu düzenleyin.",
    versionMissing: "Kaydın sürümü eksik; kaydı yenileyip yeniden deneyin.",
    installInvalid: "Kurulacak kurallar bir liste olmalı.",
    installTooMany: "Bir seferde en çok {max} kural kurulabilir.",
  },
  priority: {
    receivedInvalid: "Talebin alındığı an geçersiz.",
    atInvalid: "Puanın hesaplanacağı an geçersiz.",
    factsInvalid: "Talebin öncelik bilgileri okunamadı.",
    gradeUnknown: "Öncelik derecesi tanınmıyor.",
    reasonRequired: "Öncelik derecesini değiştirmek için gerekçe yazın.",
    reasonLong: "Gerekçe en çok {max} karakter olabilir.",
    batchInvalid: "Puanlanacak talepler bir liste olmalı.",
    batchTooMany: "Bir seferde en çok {max} talep puanlanabilir.",
    keyInvalid: "Her talebin bir anahtarı olmalı.",
    keyDuplicate: "Aynı talep iki kez puanlanamaz ({key}).",
  },
  grades: {
    urgent: "acil",
    high: "yüksek",
    normal: "normal",
    low: "düşük",
  },
};

/** Every sentence, group by group. */
type SlaTexts = {
  readonly [Group in keyof typeof SLA_TEXTS]: {
    readonly [Key in keyof (typeof SLA_TEXTS)[Group]]: string;
  };
};

/** Any of the sentences replaced, group by group. */
type SlaTextOverrides = {
  readonly [Group in keyof SlaTexts]?: Partial<SlaTexts[Group]>;
};

/** The sentences with a program's replacements over them. */
const mergeSlaTexts = (overrides: SlaTextOverrides = {}): SlaTexts => {
  const merged: Record<string, Record<string, string>> = {};
  for (const [group, sentences] of Object.entries(SLA_TEXTS))
    merged[group] = {
      ...sentences,
      ...(overrides[group as keyof SlaTexts] as Record<string, string>),
    };
  return merged as SlaTexts;
};

/** A sentence with its `{name}` marks filled in; a mark without a value stays as it is. */
const fillText = (
  text: string,
  values: Readonly<Record<string, string | number>> = {}
): string =>
  text.replace(/\{(\w+)\}/g, (mark, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : mark
  );

export { fillText, mergeSlaTexts, SLA_TEXTS };
export type { SlaTextOverrides, SlaTexts };
