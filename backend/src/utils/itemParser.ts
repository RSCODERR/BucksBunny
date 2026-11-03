/**
 * Utility for parsing item descriptions and calculating user-specific allocated consumption.
 * Handles quantities, units, and discrete items in unequal bill splits.
 */

export interface ParsedItem {
  raw: string;
  name: string;
  normalizedName: string;
  quantity: number;
  unit: string | null;
}

export interface ItemConsumptionRecord {
  normalizedName: string;
  displayName: string;
  totalPersonalSpendInPaise: number;
  totalPersonalSpendInRupees: number;
  totalEffectiveQuantity: number;
  unit: string | null;
  transactionCount: number;
  averageUnitCostInRupees: number;
  isDiscrete: boolean;
  formattedQuantity: string;
}

/**
 * Continuous units that allow fractional decimals (e.g. 1.5 kg, 2.5 L).
 */
const CONTINUOUS_UNITS = new Set(['kg', 'g', 'l', 'ml', 'km', 'hr', 'hours', 'liter', 'litres', 'liters']);

/**
 * Checks if an item represents a discrete countable good (like cigarettes, burgers, beers).
 */
export function isDiscreteItem(normalizedName: string, unit: string | null): boolean {
  if (unit && CONTINUOUS_UNITS.has(unit.toLowerCase())) {
    return false;
  }
  return true;
}

/**
 * Normalizes item names by trimming, converting common plurals to singular,
 * and handling common phonetic variants (e.g., ciggerate -> cigarette).
 */
export function normalizeItemName(name: string): string {
  let cleaned = name.toLowerCase().trim();

  // Common spelling corrections
  cleaned = cleaned.replace(/\bcig+er+at+e?s?\b/g, 'cigarette');
  cleaned = cleaned.replace(/\bcigs?\b/g, 'cigarette');

  // Strip leading/trailing non-alphanumeric
  cleaned = cleaned.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');

  // Convert basic regular plurals to singular for grouping
  if (cleaned.endsWith('ies') && cleaned.length > 4) {
    cleaned = cleaned.slice(0, -3) + 'y';
  } else if (cleaned.endsWith('ses') || cleaned.endsWith('xes') || cleaned.endsWith('ches') || cleaned.endsWith('shes')) {
    cleaned = cleaned.slice(0, -2);
  } else if (cleaned.endsWith('s') && !cleaned.endsWith('ss') && cleaned.length > 3) {
    cleaned = cleaned.slice(0, -1);
  }

  return cleaned;
}

/**
 * Parses raw item text to extract count, unit, and item name.
 */
export function parseItemDescription(rawText: string): ParsedItem {
  if (!rawText || typeof rawText !== 'string') {
    return {
      raw: '',
      name: 'Unspecified',
      normalizedName: 'unspecified',
      quantity: 1,
      unit: null,
    };
  }

  const trimmed = rawText.trim();

  // Pattern 1: Leading quantity e.g. "2 burgers", "1.5L petrol", "3x coffees", "2 packs of cigarettes"
  const leadingQtyRegex = /^(\d+(?:\.\d+)?)\s*(?:x\s*)?(?:(kg|g|l|ml|pcs|pieces|pack|packs|bottle|bottles|plate|plates)\s+(?:of\s+)?)?(.+)$/i;
  const leadingMatch = trimmed.match(leadingQtyRegex);

  if (leadingMatch) {
    const qty = parseFloat(leadingMatch[1]);
    const unit = leadingMatch[2] ? leadingMatch[2].toLowerCase() : null;
    const namePart = leadingMatch[3].trim();
    const normalized = normalizeItemName(namePart);

    if (normalized.length > 0 && !isNaN(qty) && qty > 0) {
      return {
        raw: trimmed,
        name: namePart,
        normalizedName: normalized,
        quantity: qty,
        unit,
      };
    }
  }

  // Pattern 2: Trailing quantity e.g. "Burger x 2", "Coffee 2"
  const trailingQtyRegex = /^(.+?)\s*(?:x\s*|\*\s*|\s+)(\d+(?:\.\d+)?)$/i;
  const trailingMatch = trimmed.match(trailingQtyRegex);

  if (trailingMatch) {
    const namePart = trailingMatch[1].trim();
    const qty = parseFloat(trailingMatch[2]);
    const normalized = normalizeItemName(namePart);

    if (normalized.length > 0 && !isNaN(qty) && qty > 0) {
      return {
        raw: trimmed,
        name: namePart,
        normalizedName: normalized,
        quantity: qty,
        unit: null,
      };
    }
  }

  // Default: single unit
  const normalized = normalizeItemName(trimmed);
  return {
    raw: trimmed,
    name: trimmed,
    normalizedName: normalized || 'unspecified',
    quantity: 1,
    unit: null,
  };
}

/**
 * Accurately calculates the user's effective quantity of an item consumed in a split.
 * 
 * Solves the unequal price scenario (e.g. 3 cigarettes for 3 friends, where user got the ₹15 one
 * and 2 friends got ₹25 ones):
 * - If total item quantity equals participant count (e.g. 3 cigarettes for 3 friends), each person took 1!
 * - If item quantity was specified as 1 (user logging their own item), user got 1!
 * - For discrete countable goods, consumption cannot be an absurd fraction like 0.69 or 2.7.
 */
export function calculateEffectiveItemQuantity(
  parsed: ParsedItem,
  personalPaise: number,
  totalAmountPaise: number,
  participantCount: number = 1
): number {
  if (personalPaise <= 0 || totalAmountPaise <= 0) {
    return 0;
  }

  const discrete = isDiscreteItem(parsed.normalizedName, parsed.unit);

  // If not split or single participant, return the parsed quantity
  if (participantCount <= 1 || personalPaise >= totalAmountPaise) {
    return parsed.quantity;
  }

  // Case 1: User explicitly logged their personal single unit (e.g. "1 cigarette" or "1 burger")
  // Even if total bill was ₹65 because it included friends' items, user got 1 unit.
  if (parsed.quantity === 1) {
    return 1;
  }

  // Case 2: Total item count matches participant count (e.g. 3 cigarettes for 3 people)
  // Each participant got exactly 1 unit, regardless of price differences (e.g. ₹15 vs ₹25)
  if (parsed.quantity === participantCount) {
    return 1;
  }

  // Case 3: Total item count is an exact multiple of participant count (e.g. 6 beers for 3 people)
  if (parsed.quantity % participantCount === 0) {
    return parsed.quantity / participantCount;
  }

  // Case 4: General split
  const monetaryRatio = personalPaise / totalAmountPaise;
  const rawQty = parsed.quantity * monetaryRatio;

  if (discrete) {
    // For discrete countable goods, round to the nearest whole integer (minimum 1 if user paid personal share)
    return Math.max(1, Math.round(rawQty));
  }

  // For continuous units (e.g. kg, L), preserve 1 decimal place
  return Math.round(rawQty * 10) / 10;
}

/**
 * Capitalizes a normalized item name nicely for UI presentation.
 */
export function formatItemDisplayName(normalizedName: string): string {
  if (!normalizedName) return 'Item';
  return normalizedName
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Natural language formatter for quantities and item names.
 * Avoids awkward outputs like "2.7 unit of Cigarette".
 * Produces: "1 cigarette", "3 cigarettes", "2 burgers", "1.5 kg apples".
 */
export function formatQuantityWithItem(quantity: number, displayName: string, unit: string | null): string {
  const isWhole = Number.isInteger(quantity);
  const qtyStr = isWhole ? String(quantity) : quantity.toFixed(1);
  const lowerName = displayName.toLowerCase();

  if (unit) {
    return `${qtyStr} ${unit} of ${lowerName}`;
  }

  if (quantity === 1) {
    return `1 ${lowerName}`;
  }

  // Pluralize regular English words
  let plural = lowerName;
  if (lowerName.endsWith('y') && !lowerName.endsWith('ey') && !lowerName.endsWith('ay') && !lowerName.endsWith('oy')) {
    plural = lowerName.slice(0, -1) + 'ies';
  } else if (lowerName.endsWith('s') || lowerName.endsWith('sh') || lowerName.endsWith('ch') || lowerName.endsWith('x')) {
    plural = lowerName + 'es';
  } else {
    plural = lowerName + 's';
  }

  return `${qtyStr} ${plural}`;
}
