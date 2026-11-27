/**
 * The lists a client is built from.
 *
 * Kept in one place and served through a service, so adding a city or a payment
 * method is a data change rather than an edit to five dropdowns that have each
 * drifted slightly.
 */

/* Arabic alongside English on every list. Optional, because a new entry is
   often added in a hurry and an empty Arabic field is better than a wrong one
   — but the client-facing screens use it when it is there. */
export const CITIES = [
  { value: 'Riyadh', label: 'Riyadh', labelAr: 'الرياض', region: 'Riyadh' },
  { value: 'Jeddah', label: 'Jeddah', labelAr: 'جدة', region: 'Makkah' },
  { value: 'Makkah', label: 'Makkah', labelAr: 'مكة المكرمة', region: 'Makkah' },
  { value: 'Madinah', label: 'Madinah', labelAr: 'المدينة المنورة', region: 'Madinah' },
  { value: 'Dammam', label: 'Dammam', labelAr: 'الدمام', region: 'Eastern' },
  { value: 'Khobar', label: 'Khobar', labelAr: 'الخبر', region: 'Eastern' },
  { value: 'Dhahran', label: 'Dhahran', labelAr: 'الظهران', region: 'Eastern' },
  { value: 'Tabuk', label: 'Tabuk', labelAr: 'تبوك', region: 'Tabuk' },
  { value: 'Abha', label: 'Abha', labelAr: 'أبها', region: 'Asir' },
  { value: 'Buraydah', label: 'Buraydah', labelAr: 'بريدة', region: 'Qassim' },
  { value: 'Hail', label: 'Hail', labelAr: 'حائل', region: 'Hail' },
  { value: 'Najran', label: 'Najran', labelAr: 'نجران', region: 'Najran' },
  { value: 'Jubail', label: 'Jubail', labelAr: 'الجبيل', region: 'Eastern' },
  { value: 'Yanbu', label: 'Yanbu', labelAr: 'ينبع', region: 'Madinah' },
  { value: 'Taif', label: 'Taif', labelAr: 'الطائف', region: 'Makkah' },
]

/* What the client does. Drives reporting, and the till layout they get. */
export const SERVICES = [
  { value: 'Laundry', labelAr: 'مغسلة', label: 'Laundry', icon: 'Shirt' },
  { value: 'Retail', labelAr: 'متجر تجزئة', label: 'Retail shop', icon: 'ShoppingBag' },
  { value: 'Restaurant', labelAr: 'مطعم', label: 'Restaurant', icon: 'UtensilsCrossed' },
  { value: 'Barber', labelAr: 'حلاق', label: 'Barber shop', icon: 'Scissors' },
  { value: 'Grocery', labelAr: 'بقالة', label: 'Grocery', icon: 'ShoppingCart' },
  { value: 'Pharmacy', labelAr: 'صيدلية', label: 'Pharmacy', icon: 'Pill' },
  { value: 'Cafe', labelAr: 'مقهى', label: 'Cafe', icon: 'Coffee' },
  { value: 'CarWash', labelAr: 'مغسلة سيارات', label: 'Car wash', icon: 'Car' },
  { value: 'Bakery', labelAr: 'مخبز', label: 'Bakery', icon: 'Croissant' },
]

export const PAYMENT_METHODS = [
  { value: 'Cash', labelAr: 'نقدي', label: 'Cash', kind: 'cash' },
  { value: 'Mada', labelAr: 'مدى', label: 'Mada', kind: 'card' },
  { value: 'Visa', labelAr: 'فيزا', label: 'Visa', kind: 'card' },
  { value: 'Mastercard', labelAr: 'ماستركارد', label: 'Mastercard', kind: 'card' },
  { value: 'ApplePay', labelAr: 'أبل باي', label: 'Apple Pay', kind: 'wallet' },
  { value: 'STCPay', labelAr: 'إس تي سي باي', label: 'STC Pay', kind: 'wallet' },
  { value: 'BankTransfer', labelAr: 'تحويل بنكي', label: 'Bank transfer', kind: 'bank' },
  { value: 'Credit', labelAr: 'رصيد المتجر', label: 'Store credit', kind: 'credit' },
]

/* Why a client was deactivated. A free-text box alone makes the reasons
   impossible to count, and "how many did we lose to non-payment" is the first
   question anyone asks. */
export const DEACTIVATION_REASONS = [
  { value: 'non_payment', labelAr: 'عدم السداد', label: 'Non-payment' },
  { value: 'requested', labelAr: 'طلب العميل الإغلاق', label: 'Client requested closure' },
  { value: 'fraud', labelAr: 'اشتباه في احتيال', label: 'Suspected fraud or misuse' },
  { value: 'trial_ended', labelAr: 'انتهت الفترة التجريبية', label: 'Trial ended without conversion' },
  { value: 'duplicate', labelAr: 'حساب مكرر', label: 'Duplicate account' },
  { value: 'migration', labelAr: 'نُقل إلى حساب آخر', label: 'Moved to another account' },
  { value: 'other', labelAr: 'أخرى — انظر التعليق', label: 'Other — see comment' },
]

/**
 * Plans, including a trial whose length is configurable.
 *
 * The trial is a plan like any other rather than a flag, so its limits and
 * duration are edited in the same place as everything else.
 */
export const PLAN_DEFS = [
  {
    key: 'Trial', label: 'Free trial', monthlyH: 0, annualH: null,
    trialDays: 15, isTrial: true,
    branches: 1, devices: 2, users: 3, transactions: 500, storageGb: 1,
    features: ['Full POS', 'One branch', 'Expires automatically'],
  },
  {
    key: 'Basic', label: 'Basic', monthlyH: 29900, annualH: 299000,
    branches: 1, devices: 3, users: 5, transactions: 5000, storageGb: 5,
    features: ['POS', 'Inventory', 'Basic reports'],
  },
  {
    key: 'Pro', label: 'Pro', monthlyH: 79900, annualH: 799000,
    branches: 5, devices: 20, users: 25, transactions: 25000, storageGb: 20,
    features: ['Everything in Basic', 'Multi-branch', 'Payroll', 'API access'],
  },
  {
    key: 'Enterprise', label: 'Enterprise', monthlyH: null, annualH: null,
    branches: null, devices: null, users: null, transactions: null, storageGb: null,
    features: ['Everything in Pro', 'Unlimited everything', 'Priority support'],
  },
]

export const masterData = {
  cities: () => CITIES,
  services: () => SERVICES,
  paymentMethods: () => PAYMENT_METHODS,
  reasons: () => DEACTIVATION_REASONS,
  plans: () => PLAN_DEFS,

  /** Options shaped for SearchSelect, which every dropdown uses. */
  options: (list, subKey) => list.map((x) => ({
    value: x.value ?? x.key, label: x.label, sub: subKey ? x[subKey] : undefined,
  })),
}
