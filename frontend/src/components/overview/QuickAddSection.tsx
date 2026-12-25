import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Zap,
  Plus,
  Pencil,
  Trash2,
  Check,
  Loader2,
  X,
  Utensils,
  Car,
  ShoppingBag,
  Receipt,
  Coffee,
  HeartPulse,
  GraduationCap,
  Layers,
  AlertCircle,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../../services/expenseService';
import {
  quickAddService,
  QuickAddItem,
} from '../../services/quickAddService';

interface QuickAddSectionProps {
  refreshTrigger?: number;
  onExpenseTriggered: (message: string) => Promise<void> | void;
}

const DEFAULT_MAX_ITEMS = 5;

export const QuickAddSection: React.FC<QuickAddSectionProps> = ({
  refreshTrigger = 0,
  onExpenseTriggered,
}) => {
  const [items, setItems] = useState<QuickAddItem[]>([]);
  const [maxItems, setMaxItems] = useState<number>(DEFAULT_MAX_ITEMS);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [recentlyTriggeredId, setRecentlyTriggeredId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const triggerInFlightRef = useRef<boolean>(false);
  const recentlyTriggeredTimerRef = useRef<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<QuickAddItem | null>(null);
  const [label, setLabel] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [merchant, setMerchant] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState<boolean>(false);

  const fetchItems = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await quickAddService.getItems();
      if (res.data) {
        setItems(res.data.items || []);
        setMaxItems(res.data.maxItems || DEFAULT_MAX_ITEMS);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to load quick add items.';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems, refreshTrigger]);

  useEffect(() => {
    return () => {
      if (recentlyTriggeredTimerRef.current !== null) {
        window.clearTimeout(recentlyTriggeredTimerRef.current);
      }
    };
  }, []);

  const resetForm = () => {
    setIsFormOpen(false);
    setEditingItem(null);
    setLabel('');
    setAmount('');
    setCategory('Food & Dining');
    setPaymentMethod('UPI');
    setMerchant('');
    setFormError(null);
  };

  const openCreateForm = () => {
    if (items.length >= maxItems) return;
    setEditingItem(null);
    setLabel('');
    setAmount('');
    setCategory('Food & Dining');
    setPaymentMethod('UPI');
    setMerchant('');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (item: QuickAddItem) => {
    setEditingItem(item);
    setLabel(item.label);
    setAmount(String(item.amountInRupees));
    setCategory(item.category);
    setPaymentMethod(item.paymentMethod || 'UPI');
    setMerchant(item.merchant || '');
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleAmountChange = (raw: string) => {
    const cleaned = raw.replace(/[₹,\s]/g, '').replace(/[^0-9.]/g, '');
    if (cleaned === '' || /^\d*(\.\d{0,2})?$/.test(cleaned)) {
      setAmount(cleaned);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setFormError('Please enter an item name, such as Milk or Metro.');
      return;
    }

    const trimmedAmount = amount.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmedAmount)) {
      setFormError('Please enter a valid positive amount with up to 2 decimal places.');
      return;
    }

    const numericAmount = Math.round(Number(trimmedAmount) * 100) / 100;
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      setFormError('Please enter a valid amount between ₹0.01 and ₹1,00,00,000.');
      return;
    }

    try {
      setSavingForm(true);
      if (editingItem) {
        await quickAddService.updateItem(editingItem.id, {
          label: trimmedLabel,
          amount: numericAmount,
          category,
          paymentMethod,
          merchant: merchant.trim(),
          item: trimmedLabel,
        });
      } else {
        await quickAddService.createItem({
          label: trimmedLabel,
          amount: numericAmount,
          category,
          paymentMethod,
          merchant: merchant.trim(),
          item: trimmedLabel,
        });
      }
      resetForm();
      await fetchItems();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to save quick add item.';
      setFormError(msg);
    } finally {
      setSavingForm(false);
    }
  };

  const handleDelete = async (item: QuickAddItem) => {
    try {
      setDeletingId(item.id);
      setLoadError(null);
      await quickAddService.deleteItem(item.id);
      if (editingItem?.id === item.id) {
        resetForm();
      }
      await fetchItems();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to delete quick add item.';
      setLoadError(msg);
    } finally {
      setDeletingId(null);
    }
  };

  const handleTrigger = async (item: QuickAddItem) => {
    if (triggerInFlightRef.current || triggeringId || deletingId) return;
    triggerInFlightRef.current = true;
    try {
      setTriggeringId(item.id);
      setLoadError(null);
      const res = await quickAddService.triggerItem(item.id);
      setRecentlyTriggeredId(item.id);
      if (recentlyTriggeredTimerRef.current !== null) {
        window.clearTimeout(recentlyTriggeredTimerRef.current);
      }
      recentlyTriggeredTimerRef.current = window.setTimeout(() => {
        setRecentlyTriggeredId((prev) => (prev === item.id ? null : prev));
      }, 1800);

      if (res.data?.preset) {
        setItems((prev) =>
          prev.map((p) => (p.id === item.id ? res.data!.preset : p))
        );
      }

      const msg =
        res.data?.message ||
        `Added ${item.label} (₹${item.amountInRupees.toLocaleString('en-IN')}) to your expenses.`;
      await onExpenseTriggered(msg);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to log quick expense.';
      setLoadError(msg);
    } finally {
      triggerInFlightRef.current = false;
      setTriggeringId(null);
    }
  };

  const formatAmount = (rupees: number) => {
    const hasDecimals = Math.round(rupees * 100) % 100 !== 0;
    return (
      '₹' +
      rupees.toLocaleString('en-IN', {
        minimumFractionDigits: hasDecimals ? 2 : 0,
        maximumFractionDigits: 2,
      })
    );
  };

  const getCategoryIcon = (cat: ExpenseCategory) => {
    switch (cat) {
      case 'Food & Dining':
        return Utensils;
      case 'Transport':
        return Car;
      case 'Shopping':
        return ShoppingBag;
      case 'Bills & Utilities':
        return Receipt;
      case 'Entertainment':
        return Coffee;
      case 'Health':
        return HeartPulse;
      case 'Education':
        return GraduationCap;
      default:
        return Layers;
    }
  };

  const isAtLimit = items.length >= maxItems;

  return (
    <section
      aria-label="Quick Add regular buys"
      className="bg-white border border-[#E2E8E4] rounded-2xl p-3.5 sm:p-5 shadow-xs space-y-3 sm:space-y-4"
    >
      {/* Header Row */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-[#1B6E4A] shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-[#141C17] truncate">
                Quick Add
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold bg-[#F6F8F7] dark:bg-[#19241F] border border-[#E2E8E4] text-[#556159] shrink-0">
                <span className="sm:hidden">{items.length}/{maxItems}</span>
                <span className="hidden sm:inline">{items.length} / {maxItems} saved</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            disabled={isAtLimit || loading}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-3 py-1.5 sm:py-2 text-xs font-semibold rounded-xl border transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed bg-[#1B6E4A] hover:bg-[#145639] text-white border-[#1B6E4A] disabled:bg-[#F3F5F4] disabled:text-[#7A867E] disabled:border-[#E2E8E4]"
            title={
              isAtLimit
                ? `Maximum ${maxItems} quick add items saved`
                : 'Save a new frequent item'
            }
          >
            <Plus className="w-3.5 h-3.5" />
            {isAtLimit ? (
              <>
                <span className="sm:hidden">Limit 5/5</span>
                <span className="hidden sm:inline">5 / 5 Limit Reached</span>
              </>
            ) : (
              <>
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add Quick Item</span>
              </>
            )}
          </button>
        </div>
        <p className="text-xs text-[#7A867E] pl-10 sm:pl-10.5">
          Tap a saved item to add it straight to expenses
        </p>
      </div>

      {/* Inline Error Message */}
      {loadError && (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#C24141]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{loadError}</span>
          <button
            type="button"
            onClick={() => setLoadError(null)}
            className="text-[#C24141] hover:opacity-80 p-0.5 cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create / Edit Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSaveForm}
          className="bg-[#F6F8F7] dark:bg-[#19241F] border border-[#D5DDD8] rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#141C17]">
              {editingItem ? `Edit "${editingItem.label}"` : 'New Quick Add Item'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              className="p-1 text-[#7A867E] hover:text-[#141C17] rounded-lg cursor-pointer"
              aria-label="Close quick add form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#C24141]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="quick-add-label"
                className="block text-xs font-semibold text-[#556159] mb-1"
              >
                Item Name
              </label>
              <input
                id="quick-add-label"
                type="text"
                maxLength={40}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Milk, Coffee, Metro"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D5DDD8] rounded-xl text-[#141C17] placeholder:text-[#9CA7A0] focus:outline-none focus:border-[#1B6E4A]"
              />
            </div>

            <div>
              <label
                htmlFor="quick-add-amount"
                className="block text-xs font-semibold text-[#556159] mb-1"
              >
                Amount (₹)
              </label>
              <input
                id="quick-add-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="e.g. 60"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D5DDD8] rounded-xl text-[#141C17] placeholder:text-[#9CA7A0] focus:outline-none focus:border-[#1B6E4A]"
              />
            </div>

            <div>
              <label
                htmlFor="quick-add-category"
                className="block text-xs font-semibold text-[#556159] mb-1"
              >
                Category
              </label>
              <select
                id="quick-add-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D5DDD8] rounded-xl text-[#141C17] focus:outline-none focus:border-[#1B6E4A]"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="quick-add-method"
                className="block text-xs font-semibold text-[#556159] mb-1"
              >
                Payment Method
              </label>
              <select
                id="quick-add-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D5DDD8] rounded-xl text-[#141C17] focus:outline-none focus:border-[#1B6E4A]"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1 max-w-sm">
              <label
                htmlFor="quick-add-merchant"
                className="block text-xs font-semibold text-[#556159] mb-1"
              >
                Merchant or Store (Optional)
              </label>
              <input
                id="quick-add-merchant"
                type="text"
                maxLength={60}
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="e.g. Mother Dairy, Local Vendor"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D5DDD8] rounded-xl text-[#141C17] placeholder:text-[#9CA7A0] focus:outline-none focus:border-[#1B6E4A]"
              />
            </div>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={resetForm}
                className="px-3.5 py-2 text-xs font-semibold text-[#556159] bg-white border border-[#D5DDD8] hover:bg-[#F3F5F4] rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B6E4A] hover:bg-[#145639] rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
              >
                {savingForm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{editingItem ? 'Save Changes' : 'Save Quick Item'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Items List / Mobile Action Stack / Desktop Grid / Empty / Loading */}
      {loading ? (
        <div className="flex flex-col gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-5 sm:gap-3">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-14 sm:h-28 rounded-xl bg-[#F6F8F7] dark:bg-[#19241F] border border-[#E2E8E4] animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        !isFormOpen && (
          <div className="px-4 py-3.5 rounded-xl bg-[#F6F8F7] dark:bg-[#19241F] border border-dashed border-[#D5DDD8]">
            <p className="text-xs text-[#556159]">
              Save up to {maxItems} daily buys like Milk, Coffee, or Metro fare to add them in one click.
            </p>
          </div>
        )
      ) : (
        <div className="flex flex-col gap-2 sm:grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 sm:gap-3">
          {items.map((item) => {
            const Icon = getCategoryIcon(item.category);
            const isTriggering = triggeringId === item.id;
            const isJustAdded = recentlyTriggeredId === item.id;
            const isDeleting = deletingId === item.id;

            return (
              <div
                key={item.id}
                className={`relative group w-full rounded-xl border transition-all duration-150 flex items-center sm:block motion-reduce:transition-colors motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 ${
                  isJustAdded
                    ? 'bg-[#EAF7EE] border-[#1B6E4A] shadow-xs'
                    : 'bg-[#F6F8F7] dark:bg-[#19241F] border-[#E2E8E4] hover:bg-[#F8FCF9] hover:border-[#1B6E4A] hover:shadow-sm sm:hover:-translate-y-0.5 active:bg-[#EAF7EE] active:scale-[0.985]'
                }`}
              >
                {/* Full-row (mobile) / Full-card (desktop) one-click add button */}
                <button
                  type="button"
                  onClick={() => handleTrigger(item)}
                  disabled={Boolean(triggeringId) || isDeleting}
                  aria-label={`Add ${item.label} (${formatAmount(item.amountInRupees)}) to expenses`}
                  className="flex-1 min-w-0 sm:w-full sm:h-full text-left px-3 py-2.5 sm:p-3.5 flex items-center sm:flex-col sm:items-stretch sm:justify-between gap-2.5 rounded-l-xl sm:rounded-xl cursor-pointer disabled:cursor-wait focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6E4A]"
                >
                  <div className="flex items-center sm:pr-16 shrink-0">
                    <div
                      className={`w-9 h-9 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors duration-150 ${
                        isJustAdded
                          ? 'bg-[#1B6E4A] text-white border border-[#1B6E4A]'
                          : 'bg-white border border-[#E2E8E4] text-[#1B6E4A] group-hover:bg-[#1B6E4A] group-hover:text-white group-hover:border-[#1B6E4A]'
                      }`}
                    >
                      {isTriggering ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isJustAdded ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Icon className="w-4 h-4" />
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 sm:w-full flex items-center justify-between gap-2 sm:block sm:space-y-0.5">
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-[#141C17] group-hover:text-[#1B6E4A] transition-colors truncate block w-full">
                        {item.label}
                      </span>
                      <span className="text-xs text-[#7A867E] truncate block sm:hidden">
                        {isJustAdded
                          ? 'Added to expenses'
                          : `${item.category} · ${item.paymentMethod}`}
                      </span>
                    </div>
                    <span className="text-sm sm:text-base font-extrabold font-mono text-[#1B6E4A] shrink-0 sm:block">
                      {formatAmount(item.amountInRupees)}
                    </span>
                    <span className="hidden sm:block text-xs text-[#7A867E] truncate pt-0.5">
                      {isJustAdded
                        ? 'Added to expenses'
                        : `${item.category} · ${item.paymentMethod}`}
                    </span>
                  </div>
                </button>

                {/* Sibling edit & delete actions */}
                <div className="shrink-0 pr-2 pl-1.5 border-l border-[#E2E8E4] sm:border-l-0 sm:pl-0 sm:pr-0 sm:absolute sm:top-3 sm:right-3 sm:z-10 flex items-center gap-0.5 sm:gap-1">
                  <button
                    type="button"
                    onClick={() => openEditForm(item)}
                    disabled={isTriggering || isDeleting}
                    className="p-2 sm:p-1.5 rounded-lg text-[#7A867E] hover:text-[#141C17] hover:bg-white border border-transparent hover:border-[#E2E8E4] transition-colors cursor-pointer"
                    aria-label={`Edit ${item.label}`}
                    title={`Edit ${item.label}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    disabled={isTriggering || isDeleting}
                    className="p-2 sm:p-1.5 rounded-lg text-[#7A867E] hover:text-[#C24141] hover:bg-[#FEF2F2] border border-transparent hover:border-[#FECACA] transition-colors cursor-pointer"
                    aria-label={`Delete ${item.label}`}
                    title={`Delete ${item.label}`}
                  >
                    {isDeleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
