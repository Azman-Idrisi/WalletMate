
const detectCardBrand = (cardNumber) => {
  const num = cardNumber.replace(/\s/g, "");

  if (!num) return null;

  const n = parseInt(num.substring(0, 6), 10);
  const starts = (prefix) => num.startsWith(String(prefix));
  const inRange = (val, min, max) => val >= min && val <= max;

  // Hipercard — must come before Hiper (more specific 6-digit prefix)
  if (starts("606282")) return "Hipercard";


  const hiperBins = ["637095", "637568", "637599", "637609", "637612"];
  if (hiperBins.some((bin) => starts(bin))) return "Hiper";

  // Mir — 2200–2204
  if (num.length >= 4 && inRange(parseInt(num.substring(0, 4), 10), 2200, 2204))
    return "Mir";

  // Mastercard — 2221–2720 or 51–55
  if (num.length >= 4 && inRange(parseInt(num.substring(0, 4), 10), 2221, 2720))
    return "Mastercard";
  if (num.length >= 2 && inRange(parseInt(num.substring(0, 2), 10), 51, 55))
    return "Mastercard";

  // American Express — 34, 37
  if (starts("34") || starts("37")) return "American Express";

  // Diners Club — 300–305, 36, 38, 39
  if (num.length >= 3 && inRange(parseInt(num.substring(0, 3), 10), 300, 305))
    return "Diners Club";
  if (starts("36") || starts("38") || starts("39")) return "Diners Club";

  // JCB — 3528–3589
  if (num.length >= 4 && inRange(parseInt(num.substring(0, 4), 10), 3528, 3589))
    return "JCB";

  // Discover — 6011, 622126–622925, 644–649, 65
  if (starts("6011")) return "Discover";
  if (num.length >= 6 && inRange(parseInt(num.substring(0, 6), 10), 622126, 622925))
    return "Discover";
  if (num.length >= 3 && inRange(parseInt(num.substring(0, 3), 10), 644, 649))
    return "Discover";
  if (starts("65")) return "Discover";

  // Elo — specific 4–6 digit BINs (checked before UnionPay/Maestro/Visa)
  const eloPrefixes4 = ["4011", "4312", "4389", "4514", "4576", "5041", "5066", "6277", "6362", "6363"];
  const eloPrefixes3 = ["509"];
  if (eloPrefixes4.some((p) => starts(p))) return "Elo";
  if (eloPrefixes3.some((p) => starts(p))) return "Elo";

  // RuPay — 508, 60, 81, 82
  if (starts("508")) return "RuPay";
  if (starts("60") || starts("81") || starts("82")) return "RuPay";

  // UnionPay — 62
  if (starts("62")) return "UnionPay";

  // Maestro — 50, 56–69
  if (starts("50")) return "Maestro";
  if (num.length >= 2 && inRange(parseInt(num.substring(0, 2), 10), 56, 69))
    return "Maestro";

  // Visa — starts with 4 (broad, checked last among 4xx ranges)
  if (starts("4")) return "Visa";

  return null;
};

export default detectCardBrand;
