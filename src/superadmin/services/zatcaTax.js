/**
 * The document money, exactly as TAX_RULES.md specifies it.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * Every rule here is from 05-specs-and-design/TAX_RULES.md §1.0–§1.4. The
 * numbers this produces have to agree with the terminal's Kotlin engine to
 * the halala, because the console's trial document and the terminal's real
 * one are supposed to be the same document.
 *
 * The three rules that matter, and the reason each exists:
 *
 * 1. Integer halalas throughout. No float ever touches an amount.
 *
 * 2. VAT is extracted ONCE per (category, rate) breakdown, from the summed
 *    gross — never per line and then summed. Extracting per line still
 *    passes ZATCA's BR-CO-17 / BR-S-09 tolerance, which is why it survives
 *    in so many implementations, but it puts a different total on the
 *    invoice from the cash in the drawer. §1.4: "Passing ZATCA validation is
 *    not the same as being correct."
 *
 * 3. The net is then distributed back onto the lines by gross weight, so
 *    lineNet + lineVat equals the shelf price the customer read, and the
 *    line VATs still sum to the breakdown VAT exactly.
 *
 * `selfCheck()` at the bottom reproduces the kit's own signed sample
 * (04-sample-invoices/2-invoice-chain-with-credit-note/01-invoice.xml):
 * 140.00 gross over two lines must give 121.74 / 18.26 and lines of
 * 100.00 and 21.74. If a change here breaks that, it breaks the terminal.
 * ──────────────────────────────────────────────────────────────────────────
 */

/** Minor units per halala for a unit price. 1 unit = 1/10000 SAR. */
export const PRICE_SCALE = 100n

/** 1500 bp = 15%. An Int, never a Double: BR-KSA-DEC-02 caps the XML rate at
 *  two decimals, so one basis point is the last representable digit. */
export const STANDARD_RATE_BP = 1500

/** The categories a simplified document may carry. */
export const TAX_CATEGORY = {
  S: { label: 'Standard rated', rateBp: 1500, fixed: true },
  Z: { label: 'Zero rated', rateBp: 0, fixed: true },
  E: { label: 'Exempt', rateBp: 0, fixed: true },
  O: { label: 'Out of scope', rateBp: null, fixed: true },
}

/**
 * Half away from zero, on integers.
 *
 * Not Math.round: that is half-up, so it rounds −0.5 to 0 and breaks the
 * symmetry a credit note depends on.
 */
export function scale(amount, numerator, denominator) {
  const a = BigInt(amount), n = BigInt(numerator), d = BigInt(denominator)
  if (d === 0n) throw new Error('scale: zero denominator')
  const neg = (a < 0n) !== (n < 0n) !== (d < 0n)
  const abs = (x) => (x < 0n ? -x : x)
  const q = (abs(a) * abs(n) * 2n + abs(d)) / (abs(d) * 2n)
  return neg ? -q : q
}

/**
 * Split `amount` across `weights` so the parts sum to it exactly.
 *
 * Largest remainder: floor each share, then hand the leftover halalas to the
 * largest remainders. Any scheme that rounds each share independently leaves
 * a residue, and a residue on an invoice is a line that does not add up.
 */
export function distribute(amount, weights) {
  const total = weights.reduce((n, w) => n + BigInt(w), 0n)
  if (total === 0n) return weights.map(() => 0n)

  const a = BigInt(amount)
  const floors = weights.map((w) => (a * BigInt(w)) / total)
  let left = a - floors.reduce((n, f) => n + f, 0n)

  const order = weights
    .map((w, i) => ({ i, rem: (a * BigInt(w)) % total }))
    .sort((x, y) => (y.rem > x.rem ? 1 : y.rem < x.rem ? -1 : x.i - y.i))

  const out = [...floors]
  for (const { i } of order) {
    if (left <= 0n) break
    out[i] += 1n
    left -= 1n
  }
  return out
}

/**
 * The VAT-inclusive pipeline — §1.3.
 *
 * A Saudi shelf price includes VAT, and ZATCA's document model has no field
 * for one, so the net has to be extracted. This is the only place it happens.
 *
 * `lines`: { name, grossPriceMinor, qty, category }
 *   grossPriceMinor — the shelf price in minor units (1/10000 SAR)
 *   qty             — whole thousandths, so 2.5 is 2500
 */
export function computeInclusive(lines) {
  /* 1. Line gross. One rounding per line, always — even at qty 1, so there
        is exactly one code path. */
  const lineGross = lines.map((l) =>
    scale(l.grossPriceMinor, l.qty, 1000n * PRICE_SCALE))

  /* 3. Group by (category, rate). */
  const groups = new Map()
  lines.forEach((l, i) => {
    const rateBp = TAX_CATEGORY[l.category]?.rateBp ?? 0
    const key = `${l.category}:${rateBp}`
    const g = groups.get(key) ?? { category: l.category, rateBp, idx: [], grossH: 0n }
    g.idx.push(i)
    g.grossH += lineGross[i]
    groups.set(key, g)
  })

  /* 5. Extract once per breakdown, from the summed gross. */
  const breakdowns = [...groups.values()].map((g) => {
    const taxH = g.rateBp ? scale(g.grossH, g.rateBp, 10000 + g.rateBp) : 0n
    return { ...g, taxH, taxableH: g.grossH - taxH }
  })

  /* 6-7. Distribute the net back, then the line VAT is the remainder. */
  const lineNet = new Array(lines.length).fill(0n)
  const lineVat = new Array(lines.length).fill(0n)

  for (const b of breakdowns) {
    const parts = distribute(b.taxableH, b.idx.map((i) => lineGross[i]))
    b.idx.forEach((i, k) => {
      lineNet[i] = parts[k]
      lineVat[i] = lineGross[i] - parts[k]
    })
  }

  /* 8. Totals. No rounding occurs anywhere below. */
  const taxableH = breakdowns.reduce((n, b) => n + b.taxableH, 0n)
  const vatH = breakdowns.reduce((n, b) => n + b.taxH, 0n)
  const grossH = lineGross.reduce((n, g) => n + g, 0n)

  /* The figure ZATCA's BR-CO-17 / BR-S-09 measure, with a tolerance of one
     halala per line. On this path it is proven never to exceed 1. Surfaced
     rather than asserted, because a console that shows the margin is one you
     can debug against. */
    const deviation = breakdowns.map((b) => ({
    category: b.category,
    dev: Number(b.rateBp
      ? (b.taxH - scale(b.taxableH, b.rateBp, 10000)) < 0n
        ? -(b.taxH - scale(b.taxableH, b.rateBp, 10000))
        : (b.taxH - scale(b.taxableH, b.rateBp, 10000))
      : 0n),
  }))

  return {
    lines: lines.map((l, i) => ({
      ...l,
      grossH: lineGross[i], netH: lineNet[i], vatH: lineVat[i],
    })),
    breakdowns,
    taxableH, vatH, grossH,
    /* BT-112 must equal the cash collected, exactly. That is the test worth
       writing — not merely the tolerance assertion. */
    payableH: grossH,
    deviation,
    toleranceH: lines.length,
  }
}

/** Halalas to the two-decimal string the XML carries. */
export const amt = (h) => {
  const n = BigInt(h)
  const neg = n < 0n
  const a = neg ? -n : n
  return `${neg ? '-' : ''}${a / 100n}.${String(a % 100n).padStart(2, '0')}`
}

/*──────────────────────────────────────────────────────────── the QR code ──*/

/**
 * The ZATCA QR payload, BER-TLV then base64.
 *
 * Tags, from the kit's own samples: 1 seller name, 2 VAT number, 3 timestamp,
 * 4 total with VAT, 5 VAT amount, 6 invoice hash, 7 signature, 8 public key,
 * 9 certificate signature. Tags 6–9 exist only once the backend has signed,
 * so the console builds 1–5 and says plainly that the rest are the signer's.
 *
 * The length is written BER long-form from 128 bytes. No shipped document
 * reaches it — the seller name is capped at 127 UTF-8 bytes at provisioning,
 * precisely so the ambiguity between the guideline text ("one byte") and the
 * SDK's encoder never arises.
 */
export const SELLER_NAME_MAX_BYTES = 127

export function tlv(tag, value) {
  const bytes = new TextEncoder().encode(value)
  const len = bytes.length
  const head = len < 128 ? [tag, len]
    : len < 256 ? [tag, 0x81, len]
    : [tag, 0x82, (len >> 8) & 0xff, len & 0xff]
  return Uint8Array.from([...head, ...bytes])
}

export function qrPayload({ sellerName, vat, timestamp, totalH, vatH }) {
  const parts = [
    tlv(1, sellerName), tlv(2, vat), tlv(3, timestamp),
    tlv(4, amt(totalH)), tlv(5, amt(vatH)),
  ]
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { all.set(p, o); o += p.length }

  let bin = ''
  for (const b of all) bin += String.fromCharCode(b)
  return btoa(bin)
}

/*────────────────────────────────────────────────────────────── self-check ──*/

/**
 * The kit's own signed sample, recomputed.
 *
 * 04-sample-invoices/2-invoice-chain-with-credit-note/01-invoice.xml: two
 * lines at 115.00 and 25.00 inclusive, validated by the official ZATCA SDK.
 * It must come back 121.74 taxable / 18.26 VAT, with lines of 100.00 and
 * 21.74. Run from the trial screen so a regression is visible, not silent.
 */
export function selfCheck() {
  /* Line 1: one unit at 115.00 inclusive. Line 2: 2.5 units at 10.00, so
     25.00 inclusive — the sample's BaseQuantity is 2.5 and its PriceAmount
     is the net for the whole 2.5, which is why the unit price here is 10.00
     and not 25.00. */
  const out = computeInclusive([
    { name: 'Test Item 1', grossPriceMinor: 1150000n, qty: 1000n, category: 'S' },
    { name: 'Test Item 2', grossPriceMinor: 100000n, qty: 2500n, category: 'S' },
  ])

  const checks = [
    ['Payable (BT-112)', amt(out.payableH), '140.00'],
    ['Taxable (BT-109)', amt(out.taxableH), '121.74'],
    ['VAT (BT-110)', amt(out.vatH), '18.26'],
    ['Line 1 net', amt(out.lines[0].netH), '100.00'],
    ['Line 2 net', amt(out.lines[1].netH), '21.74'],
    ['Line VATs sum to BT-110',
      amt(out.lines.reduce((n, l) => n + l.vatH, 0n)), '18.26'],
  ]

  return {
    checks: checks.map(([label, got, want]) => ({ label, got, want, pass: got === want })),
    pass: checks.every(([, got, want]) => got === want),
    source: '04-sample-invoices/2-invoice-chain-with-credit-note/01-invoice.xml',
  }
}

/*────────────────────────────────────────────────────────────── the UBL ──*/

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * The unsigned UBL 2.1 document.
 *
 * Shaped on the kit's samples: ProfileID reporting:1.0, the three
 * AdditionalDocumentReference blocks (ICV, PIH, QR), an empty
 * AccountingCustomerParty for a simplified B2C sale, and the line shape where
 * cac:TaxTotal/cbc:RoundingAmount carries the gross the customer paid.
 *
 * The signature block is deliberately absent. The device signs — this is what
 * goes in, not what comes out, and a browser that could emit a complete signed
 * document would be a browser holding a merchant's private key.
 */
export function buildUbl({ merchant, device, doc, totals, qr }) {
  const typeCode = doc.documentType
  /* 388 is an Invoice; 381 and 383 are both UBL CreditNote documents, told
     apart by the type code rather than the root element. */
  const root = typeCode === 388 ? 'Invoice' : 'CreditNote'
  const lineTag = typeCode === 388 ? 'cac:InvoiceLine' : 'cac:CreditNoteLine'
  const qtyTag = typeCode === 388 ? 'cbc:InvoicedQuantity' : 'cbc:CreditedQuantity'

  const line = (l, i) => `    <${lineTag}>
        <cbc:ID>${i + 1}</cbc:ID>
        <${qtyTag} unitCode="PCE">${Number(l.qty) / 1000}</${qtyTag}>
        <cbc:LineExtensionAmount currencyID="SAR">${amt(l.netH)}</cbc:LineExtensionAmount>
        <cac:TaxTotal>
            <cbc:TaxAmount currencyID="SAR">${amt(l.vatH)}</cbc:TaxAmount>
            <cbc:RoundingAmount currencyID="SAR">${amt(l.grossH)}</cbc:RoundingAmount>
        </cac:TaxTotal>
        <cac:Item>
            <cbc:Name>${esc(l.name)}</cbc:Name>
            <cac:ClassifiedTaxCategory>
                <cbc:ID>${l.category}</cbc:ID>
                <cbc:Percent>${(TAX_CATEGORY[l.category].rateBp / 100).toFixed(2)}</cbc:Percent>
                <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
            </cac:ClassifiedTaxCategory>
        </cac:Item>
        <cac:Price>
            <cbc:PriceAmount currencyID="SAR">${amt(l.netH)}</cbc:PriceAmount>
            <cbc:BaseQuantity unitCode="PCE">${Number(l.qty) / 1000}</cbc:BaseQuantity>
        </cac:Price>
    </${lineTag}>`

  const subtotal = (b) => `        <cac:TaxSubtotal>
            <cbc:TaxableAmount currencyID="SAR">${amt(b.taxableH)}</cbc:TaxableAmount>
            <cbc:TaxAmount currencyID="SAR">${amt(b.taxH)}</cbc:TaxAmount>
            <cac:TaxCategory>
                <cbc:ID>${b.category}</cbc:ID>
                <cbc:Percent>${(b.rateBp / 100).toFixed(2)}</cbc:Percent>
                <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
            </cac:TaxCategory>
        </cac:TaxSubtotal>`

  return `<?xml version="1.0" encoding="UTF-8"?><${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2">
    <!-- ext:UBLExtensions is added by the signer. The device holds the key. -->
    <cbc:ProfileID>reporting:1.0</cbc:ProfileID>
    <cbc:ID>${esc(doc.number)}</cbc:ID>
    <cbc:UUID>${doc.uuid}</cbc:UUID>
    <cbc:IssueDate>${doc.issuedAt.slice(0, 10)}</cbc:IssueDate>
    <cbc:IssueTime>${doc.issuedAt.slice(11, 19)}</cbc:IssueTime>
    <cbc:${typeCode === 388 ? 'Invoice' : 'CreditNote'}TypeCode name="0200000">${typeCode}</cbc:${typeCode === 388 ? 'Invoice' : 'CreditNote'}TypeCode>
    <cbc:DocumentCurrencyCode>SAR</cbc:DocumentCurrencyCode>
    <cbc:TaxCurrencyCode>SAR</cbc:TaxCurrencyCode>
    <cac:AdditionalDocumentReference>
        <cbc:ID>ICV</cbc:ID>
        <cbc:UUID>${doc.icv}</cbc:UUID>
    </cac:AdditionalDocumentReference>
    <cac:AdditionalDocumentReference>
        <cbc:ID>PIH</cbc:ID>
        <cac:Attachment>
            <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${doc.pih ?? ''}</cbc:EmbeddedDocumentBinaryObject>
        </cac:Attachment>
    </cac:AdditionalDocumentReference>
    <cac:AdditionalDocumentReference>
        <cbc:ID>QR</cbc:ID>
        <cac:Attachment>
            <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${qr}</cbc:EmbeddedDocumentBinaryObject>
        </cac:Attachment>
    </cac:AdditionalDocumentReference>
${doc.originalInvoice ? `    <cac:BillingReference>
        <cac:InvoiceDocumentReference>
            <cbc:ID>${esc(doc.originalInvoice)}</cbc:ID>
        </cac:InvoiceDocumentReference>
    </cac:BillingReference>
` : ''}    <cac:Signature>
        <cbc:ID>urn:oasis:names:specification:ubl:signature:${root}</cbc:ID>
        <cbc:SignatureMethod>urn:oasis:names:specification:ubl:dsig:enveloped:xades</cbc:SignatureMethod>
    </cac:Signature>
    <cac:AccountingSupplierParty>
        <cac:Party>
            <cac:PartyIdentification>
                <cbc:ID schemeID="CRN">${esc(merchant.cr)}</cbc:ID>
            </cac:PartyIdentification>
            <cac:PostalAddress>
                <cbc:StreetName>${esc(merchant.street)}</cbc:StreetName>
                <cbc:BuildingNumber>${esc(merchant.building)}</cbc:BuildingNumber>
                <cbc:CitySubdivisionName>${esc(merchant.district)}</cbc:CitySubdivisionName>
                <cbc:CityName>${esc(merchant.city)}</cbc:CityName>
                <cbc:PostalZone>${esc(merchant.postal)}</cbc:PostalZone>
                <cac:Country><cbc:IdentificationCode>${esc(merchant.country)}</cbc:IdentificationCode></cac:Country>
            </cac:PostalAddress>
            <cac:PartyTaxScheme>
                <cbc:CompanyID>${esc(merchant.vat)}</cbc:CompanyID>
                <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
            </cac:PartyTaxScheme>
            <cac:PartyLegalEntity>
                <cbc:RegistrationName>${esc(merchant.name)}</cbc:RegistrationName>
            </cac:PartyLegalEntity>
        </cac:Party>
    </cac:AccountingSupplierParty>
    <cac:AccountingCustomerParty/>
    <cac:PaymentMeans>
        <cbc:PaymentMeansCode>${doc.paymentMeans}</cbc:PaymentMeansCode>
    </cac:PaymentMeans>
    <cac:TaxTotal>
        <cbc:TaxAmount currencyID="SAR">${amt(totals.vatH)}</cbc:TaxAmount>
    </cac:TaxTotal>
    <cac:TaxTotal>
        <cbc:TaxAmount currencyID="SAR">${amt(totals.vatH)}</cbc:TaxAmount>
${totals.breakdowns.map(subtotal).join('\n')}
    </cac:TaxTotal>
    <cac:LegalMonetaryTotal>
        <cbc:LineExtensionAmount currencyID="SAR">${amt(totals.taxableH)}</cbc:LineExtensionAmount>
        <cbc:TaxExclusiveAmount currencyID="SAR">${amt(totals.taxableH)}</cbc:TaxExclusiveAmount>
        <cbc:TaxInclusiveAmount currencyID="SAR">${amt(totals.grossH)}</cbc:TaxInclusiveAmount>
        <cbc:PayableAmount currencyID="SAR">${amt(totals.payableH)}</cbc:PayableAmount>
    </cac:LegalMonetaryTotal>
${totals.lines.map(line).join('\n')}
</${root}>`
}

/** Payment means codes the kit's archetypes use. */
export const PAYMENT_MEANS = {
  10: 'Cash', 48: 'Card', 1: 'Instrument not defined (split or credit sale)',
}
