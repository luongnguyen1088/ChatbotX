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
  /(?:địa chỉ|đ\/c|đc|số nhà|ngõ|hẻm|ngách|đường|phố|phường|xã|thị trấn|quận|huyện|thành phố|tỉnh|tp\.|q\.|p\.|chung cư|tòa)/iu
const linePattern = /[\r\n]+/
const labelPattern = /^(?:địa chỉ|đ\/c|đc)\s*[:：-]?\s*/iu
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
      const digits = match[0].replace(/\D/g, "")
      phones.add(digits.startsWith("84") ? `0${digits.slice(2)}` : digits)
    }
    for (const line of text.split(linePattern)) {
      if (
        !(
          addressPattern.test(line) ||
          line.split(",").filter((part) => part.trim()).length >= 3
        )
      ) {
        continue
      }
      const address = line
        .replace(labelPattern, "")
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
