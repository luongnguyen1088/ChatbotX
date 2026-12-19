type HintMessage = {
  senderType: string
  messageType: string
  text: string | null
  createdAt: Date | string
  deletedAt?: Date | string | null
}

const phonePattern =
  /(?<![\d\p{L}])(?:0|\+?84)(?:[ .-]?\d){8,10}(?![ .-]?\d|\p{L})/gu
const addressPattern =
  /(?:địa chỉ|đ\/c|đc\s*[:：-]|số nhà|ngõ|hẻm|ngách|đường|phố|phường|xã|thị trấn|quận|huyện|thành phố|tỉnh|(?<![\p{L}\d])(?:tp\.|q\.|p\.|h\.|x\.)|chung cư|tòa)/iu
const linePattern = /[\r\n]+/
const explicitLabelCuePattern =
  /(?<![\p{L}\d])(?:(?:địa chỉ|đ\/c)\s*[:：-]?|đc\s*[:：-])\s*/iu
const deliveryCuePattern =
  /(?<![\p{L}\d])(?:giao về|ship về|gửi về|nhận ở|nhận tại)\s*[:：-]?\s*/iu
const questionEndPattern = /[?？]\s*$/
const digitPattern = /\d/
const trailingParticlePattern = /(?:\s+(?:nhé|nha|nhá|ạ))+[.!]?\s*$/iu
const whitespacePattern = /\s+/g

/** Customer text only; newest suggestions first, without changing store order. */
export function extractChatOrderHints(messages: readonly HintMessage[]) {
  const phones = new Set<string>()
  const addresses = new Set<string>()
  const seenAddresses = new Set<string>()
  const incoming = messages
    .filter(
      (m) =>
        m.senderType === "contact" &&
        m.messageType === "incoming" &&
        !m.deletedAt,
    )
    .slice()
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  for (const message of incoming) {
    const text = message.text ?? ""
    for (const match of text.matchAll(phonePattern)) {
      phones.add(normalizeVietnamesePhone(match[0]))
    }
    for (const line of text.split(linePattern)) {
      const explicitCue = explicitLabelCuePattern.exec(line)
      const shippingCue = explicitCue ? null : deliveryCuePattern.exec(line)
      const matchedCue = explicitCue ?? shippingCue
      const candidate = matchedCue
        ? line.slice(matchedCue.index + matchedCue[0].length)
        : line
      if (
        (!explicitCue && questionEndPattern.test(candidate)) ||
        !(
          explicitCue ||
          addressPattern.test(candidate) ||
          candidate.split(",").filter((part) => part.trim()).length >= 3 ||
          (shippingCue && digitPattern.test(candidate))
        )
      ) {
        continue
      }
      const address = candidate
        .replace(trailingParticlePattern, "")
        .trim()
        .replace(whitespacePattern, " ")
        .slice(0, 180)
      const key = address.toLocaleLowerCase("vi")
      if (address && !seenAddresses.has(key)) {
        seenAddresses.add(key)
        addresses.add(address)
      }
    }
  }
  return { phones: [...phones], addresses: [...addresses] }
}

export function normalizeVietnamesePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  return digits.startsWith("84") ? `0${digits.slice(2)}` : digits
}

export function findPhoneMatchesInText(
  text: string,
): Array<{ raw: string; normalized: string; start: number; end: number }> {
  return [...text.matchAll(phonePattern)].map((match) => ({
    raw: match[0],
    normalized: normalizeVietnamesePhone(match[0]),
    start: match.index,
    end: match.index + match[0].length,
  }))
}
