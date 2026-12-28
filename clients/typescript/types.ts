// WYGENEROWANE przez tools/generate.ts ze spec/openapi.json. Nie edytuj ręcznie.

/** Nadanie zgody marketingowej ze sklepu z chwilą jej udzielenia. Cofnąć zgody sklep nie może. */
export type ConsentGrant = {
  granted: true;
  granted_at: string;
};

/** Klientka podana przez sklep: wymagany telefon albo e-mail (inaczej 422 `client_identity_required`). */
export type ClientInput = {
  phone?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  consents?: {
    sms?: ConsentGrant;
    email?: ConsentGrant;
  };
};

/** Kupująca vouchera (prezent): dokładnie jedno z `client_id` i `client`. */
export type PurchaserInput = {
  client_id?: string;
  client?: ClientInput;
};

/** Treść `POST /clients/resolve`. */
export type ResolveClientRequest = {
  external_order_id: string;
  external_order_line_id?: string;
  shop?: "shopify" | "woocommerce" | "other";
  client: ClientInput;
};

/** Treść `POST /vouchers`: dokładnie jedno z `client_id`, `client`, `recipient_phone`. */
export type CreateVoucherRequest = {
  external_order_id: string;
  external_order_line_id?: string;
  shop?: "shopify" | "woocommerce" | "other";
  amount_cents: number;
  paid_cents: number;
  client_id?: string;
  client?: ClientInput;
  recipient_phone?: string;
  purchaser?: PurchaserInput;
  gift_message?: string;
};

/** Treść `POST /passes`: dokładnie jedno z `client_id` i `client`. */
export type CreatePassRequest = {
  external_order_id: string;
  external_order_line_id?: string;
  shop?: "shopify" | "woocommerce" | "other";
  template_id: string;
  paid_cents: number;
  client_id?: string;
  client?: ClientInput;
};

/** Treść `POST /appointments`: bez kwot, cena pochodzi z cennika. `requested_start` to początek usługi. */
export type CreateAppointmentRequest = {
  location_id: string;
  client_id?: string;
  requested_start: string;
  items: Array<{
    service_id: string;
    specialist_id?: string;
    variant?: {
      option_id: string;
      quantity?: number;
    };
  }>;
};

/** Treść `PATCH /appointments/{id}`: `price`, `discount` i `price_reason` wymagają zakresu `write:prices`. */
export type UpdateAppointmentRequest = {
  expected_updated_at: string;
  start?: string;
  client_id?: string;
  notes?: string | null;
  price_reason?: string;
  items?: Array<{
    appointment_item_id?: string;
    service_id: string;
    specialist_id?: string | null;
    variant?: {
      option_id: string;
      quantity?: number;
    } | null;
    duration_minutes?: number | null;
    price?: number;
    discount?: {
      kind: "percent";
      value: number;
    } | {
      kind: "amount";
      value: number;
    } | null;
  }>;
};

/** Treść `POST /appointments/{id}/cancel`: `reason` bez wartości domyślnej, bo `client_cancelled` może oznaczać utratę zadatku. */
export type CancelAppointmentRequest = {
  expected_updated_at: string;
  reason: "client_cancelled" | "service_unavailable" | "specialist_changed" | "other";
  note?: string | null;
};

/** Treść `POST /services`: dokładnie jedno z `price` i `variants`. Kwoty w groszach. */
export type CreateServiceRequest = {
  location_ids: Array<string>;
  name: string;
  duration_minutes: number;
  description?: string | null;
  category?: string | null;
  buffer_before_minutes?: number;
  buffer_after_minutes?: number;
  vat_rate_percent: number;
  online_visibility?: "visible" | "hidden" | "disabled";
  price?: {
    mode: "fixed";
    amount_cents: number;
  } | {
    mode: "from";
    min_cents: number;
  } | {
    mode: "per_hour";
    min_cents: number;
  } | {
    mode: "range";
    min_cents: number;
    max_cents: number;
  };
  variants?: {
    label: string;
    pricing: "fixed" | "per_unit";
    unit?: string | null;
    quantity_label?: string | null;
    quantities?: Array<number>;
    options: Array<{
      id?: string;
      name: string;
      price_cents: number;
    }>;
  };
};

/** Treść `PATCH /services/{id}`: co najmniej jedno pole. */
export type UpdateServiceRequest = {
  name?: string;
  description?: string | null;
  category?: string | null;
  duration_minutes?: number;
  buffer_before_minutes?: number;
  buffer_after_minutes?: number;
  vat_rate_percent?: number;
  online_visibility?: "visible" | "hidden" | "disabled";
  price?: {
    mode: "fixed";
    amount_cents: number;
  } | {
    mode: "from";
    min_cents: number;
  } | {
    mode: "per_hour";
    min_cents: number;
  } | {
    mode: "range";
    min_cents: number;
    max_cents: number;
  };
  variants?: {
    label: string;
    pricing: "fixed" | "per_unit";
    unit?: string | null;
    quantity_label?: string | null;
    quantities?: Array<number>;
    options: Array<{
      id?: string;
      name: string;
      price_cents: number;
    }>;
  } | null;
};

/** Treść `PUT /specialists/{id}/schedule`: siedem różnych dni. Dzień pracy ma obie godziny, dzień wolny żadnej. */
export type UpdateWeeklyScheduleRequest = {
  days: Array<{
    day_of_week: number;
    start_time?: string | null;
    end_time?: string | null;
    is_day_off: boolean;
  }>;
  confirm_unavailability_adjustment?: boolean;
};

/** Treść `PUT /specialists/{id}/schedule/overrides/{date}`. */
export type UpdateScheduleDayRequest = {
  start_time?: string | null;
  end_time?: string | null;
  is_day_off: boolean;
  confirm_unavailability_adjustment?: boolean;
};

/** Treść `POST /specialists/{id}/time-off`: chwile z przesunięciem strefy, koniec po początku. */
export type CreateTimeOffRequest = {
  kind: "break" | "vacation" | "day_off" | "training" | "absence";
  starts_at: string;
  ends_at: string;
};

/** Treść `PATCH /specialists/{id}/time-off/{time_off_id}`. */
export type UpdateTimeOffRequest = {
  starts_at: string;
  ends_at: string;
};

/** Treść zwrotu: numer zamówienia, z którego powstał obiekt; `reason` domyślnie „Zwrot w sklepie internetowym”. */
export type VoidFundRequest = {
  external_order_id: string;
  external_order_line_id?: string;
  shop?: "shopify" | "woocommerce" | "other";
  reason?: string;
};

/** Salon (lokalizacja) konta. */
export type Location = {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  timezone: string;
  accepts_online_bookings: boolean;
};

/** Wariant usługi; dla wariantów „za jednostkę” cena jednej jednostki. */
export type ServiceVariant = {
  key: string;
  name: string;
  price_cents: number;
  duration_minutes: number;
};

/** Usługa widoczna online. `price_cents` tylko dla `fixed`; `price_min_cents` dla `range`, `from` i `per_hour` (za godzinę); `price_max_cents` tylko dla `range`. */
export type Service = {
  id: string;
  name: string;
  category: string | null;
  duration_minutes: number;
  price_mode: "fixed" | "range" | "per_hour" | "from";
  price_cents: number | null;
  price_min_cents: number | null;
  price_max_cents: number | null;
  variants: Array<ServiceVariant>;
  requires_specialist: boolean;
};

/** Specjalistka salonu z usługami, które wykonuje. */
export type Specialist = {
  id: string;
  display_name: string;
  service_ids: Array<string>;
};

/** Szablon karnetu ze stałą ceną; `sellable` = salon sprzedaje go poza kasą. */
export type PassTemplate = {
  id: string;
  name: string;
  description: string | null;
  uses_total: number;
  price_cents: number;
  validity_days: number | null;
  service_ids: Array<string>;
  sellable: boolean;
};

/** Strona listy salonów. */
export type LocationList = {
  data: Array<Location>;
  next_cursor: string | null;
};

/** Strona listy usług. */
export type ServiceList = {
  data: Array<Service>;
  next_cursor: string | null;
};

/** Strona listy specjalistek. */
export type SpecialistList = {
  data: Array<Specialist>;
  next_cursor: string | null;
};

/** Strona listy szablonów karnetów. */
export type PassTemplateList = {
  data: Array<PassTemplate>;
  next_cursor: string | null;
};

/** Identyfikator karty klientki, bez danych osobowych. */
export type ResolveClientResponse = {
  dry_run: boolean;
  client_id: string | null;
  created: boolean;
};

/** Wizyta z pozycjami, cenami w groszach i zadatkiem, bez danych osobowych klientki. `updated_at` podaj jako `expected_updated_at` przy zmianie. W dry-runie obiekty, które dopiero by powstały, mają `id: null`. */
export type Appointment = {
  id: string | null;
  location_id: string;
  client_id: string | null;
  status: string;
  start: string;
  end: string;
  notes: string | null;
  items: Array<{
    id: string | null;
    service_id: string;
    service_name: string | null;
    specialist_id: string | null;
    duration_minutes: number | null;
    variant: {
      option_id: string;
      quantity: number | null;
    } | null;
    price_cents: number | null;
    discount: {
      kind: "percent";
      value: number;
    } | {
      kind: "amount";
      value: number;
    } | null;
    final_price_cents: number | null;
  }>;
  total_cents: number;
  deposit: {
    required: boolean;
    amount_cents: number | null;
    status: string | null;
  };
  created_at: string | null;
  updated_at: string | null;
  dry_run?: boolean;
};

/** Odwołana wizyta z decyzją o zadatku (`cancellation.deposit`). */
export type CancelledAppointment = {
  id: string | null;
  location_id: string;
  client_id: string | null;
  status: string;
  start: string;
  end: string;
  notes: string | null;
  items: Array<{
    id: string | null;
    service_id: string;
    service_name: string | null;
    specialist_id: string | null;
    duration_minutes: number | null;
    variant: {
      option_id: string;
      quantity: number | null;
    } | null;
    price_cents: number | null;
    discount: {
      kind: "percent";
      value: number;
    } | {
      kind: "amount";
      value: number;
    } | null;
    final_price_cents: number | null;
  }>;
  total_cents: number;
  deposit: {
    required: boolean;
    amount_cents: number | null;
    status: string | null;
  };
  created_at: string | null;
  updated_at: string | null;
  dry_run?: boolean;
  cancellation: {
    reason: "client_cancelled" | "service_unavailable" | "specialist_changed" | "other";
    cancelled_by: "client" | "salon";
    deposit: {
      outcome: "none" | "refund_full" | "refund_partial" | "forfeit";
      paid_cents: number;
      refund_cents: number;
      kept_cents: number;
      manual_refund: boolean;
    };
  };
};

/** Usługa jednego salonu z ceną, wariantami i stawką VAT. `price: null` = salon nie podał ceny. */
export type ManagedService = {
  id: string;
  location_id: string;
  name: string;
  description: string | null;
  category: string | null;
  duration_minutes: number;
  duration_from_steps: boolean;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  vat_rate_percent: number;
  online_visibility: "visible" | "hidden" | "disabled";
  price: {
    mode: "fixed";
    amount_cents: number;
  } | {
    mode: "from";
    min_cents: number;
  } | {
    mode: "per_hour";
    min_cents: number;
  } | {
    mode: "range";
    min_cents: number;
    max_cents: number;
  } | null;
  variants: {
    label: string;
    pricing: "fixed" | "per_unit";
    unit: string | null;
    quantity_label: string | null;
    quantities: Array<number>;
    options: Array<{
      id: string;
      name: string;
      price_cents: number;
    }>;
  } | null;
  archived_at: string | null;
  dry_run?: boolean;
};

/** Strona usług salonów. */
export type ManagedServiceList = {
  data: Array<ManagedService>;
  next_cursor: string | null;
};

/** Utworzona usługa jednego salonu. W dry-runie `id` usługi i `id` nowych wariantów to `null`, bo jeszcze nie powstały. */
export type CreatedService = {
  id: string | null;
  location_id: string;
  name: string;
  description: string | null;
  category: string | null;
  duration_minutes: number;
  duration_from_steps: boolean;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  vat_rate_percent: number;
  online_visibility: "visible" | "hidden" | "disabled";
  price: {
    mode: "fixed";
    amount_cents: number;
  } | {
    mode: "from";
    min_cents: number;
  } | {
    mode: "per_hour";
    min_cents: number;
  } | {
    mode: "range";
    min_cents: number;
    max_cents: number;
  } | null;
  variants: {
    label: string;
    pricing: "fixed" | "per_unit";
    unit: string | null;
    quantity_label: string | null;
    quantities: Array<number>;
    options: Array<{
      id: string | null;
      name: string;
      price_cents: number;
    }>;
  } | null;
  archived_at: string | null;
  dry_run?: boolean;
};

/** Utworzone usługi, po jednej na salon. */
export type CreateServiceResponse = {
  data: Array<CreatedService>;
  dry_run: boolean;
};

/** Grafik osoby: wzorzec tygodnia, godziny w dniach okna i nieobecności bez powodu. */
export type SpecialistSchedule = {
  specialist_id: string;
  display_name: string;
  weekly_schedule: Array<{
    day_of_week: number;
    start_time: string | null;
    end_time: string | null;
    is_day_off: boolean;
  }>;
  days: Array<{
    date: string;
    start_time: string | null;
    end_time: string | null;
    is_day_off: boolean;
    source: "weekly" | "override" | "none";
  }>;
  time_off: Array<{
    id: string;
    kind: "break" | "vacation" | "day_off" | "training" | "absence";
    starts_at: string;
    ends_at: string;
  }>;
};

/** Strona grafików salonu. */
export type ScheduleList = {
  data: Array<SpecialistSchedule>;
  next_cursor: string | null;
};

/** Skutek zmiany godzin dla niedostępności: `trim` = przycięta do `new_starts_at` i `new_ends_at`, `remove` = usunięta. */
export type ScheduleAdjustment = {
  action: "trim" | "remove";
  time_off_id: string;
  date: string;
  starts_at: string;
  ends_at: string;
  new_starts_at: string | null;
  new_ends_at: string | null;
};

/** Zapisany grafik tygodniowy i zmienione niedostępności. */
export type WeeklyScheduleResponse = {
  specialist_id: string;
  weekly_schedule: Array<{
    day_of_week: number;
    start_time: string | null;
    end_time: string | null;
    is_day_off: boolean;
  }>;
  adjustments: Array<ScheduleAdjustment>;
  dry_run: boolean;
};

/** Zapisany wyjątek dzienny i zmienione niedostępności. */
export type ScheduleDayResponse = {
  specialist_id: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  is_day_off: boolean;
  adjustments: Array<ScheduleAdjustment>;
  dry_run: boolean;
};

/** Nieobecność i wizyty, które z nią kolidują. `id: null` tylko w próbie dodania. */
export type TimeOff = {
  id: string | null;
  specialist_id: string;
  kind: "break" | "vacation" | "day_off" | "training" | "absence";
  starts_at: string;
  ends_at: string;
  conflicting_appointments: Array<{
    id: string;
    start: string;
  }>;
  dry_run: boolean;
};

/** Wpis kalendarza salonu: wizyta bez notatek, cen i danych osobowych klientki. */
export type CalendarEntry = {
  id: string;
  location_id: string;
  client_id: string | null;
  status: string;
  start: string;
  end: string;
  items: Array<{
    service_id: string;
    service_name: string | null;
    specialist_id: string | null;
  }>;
  updated_at: string | null;
};

/** Strona wizyt w oknie dat. */
export type CalendarList = {
  data: Array<CalendarEntry>;
  next_cursor: string | null;
};

/** Wolny termin. `specialist_id: null` = usługa bez specjalistki (np. na urządzeniu). */
export type AvailabilitySlot = {
  start: string;
  end: string;
  specialist_id: string | null;
  specialist_name: string | null;
};

/** Wolne terminy usługi w jednym dniu, bez stronicowania. */
export type Availability = {
  data: Array<AvailabilitySlot>;
};

/** Voucher kwotowy. `amount_cents` = wartość, `balance_cents` = saldo, `paid_cents` = zapłata w sklepie. `expires_at` wynika z ustawienia salonu „Ważność vouchera”; `null` = bezterminowo. Voucher wydany przez API jest od razu `active`, potem `used_up`, `expired` albo `void`; `pending_payment` dotyczy wyłącznie sprzedaży w aplikacji klientki. W dry-runie pola obiektów, które dopiero by powstały, są `null`. */
export type Voucher = {
  id: string | null;
  status: "pending_payment" | "active" | "used_up" | "expired" | "void";
  amount_cents: number;
  balance_cents: number;
  paid_cents: number;
  client_id: string | null;
  recipient_phone: string | null;
  purchaser_client_id: string | null;
  gift_message: string | null;
  expires_at: string | null;
  external_order_id: string | null;
  created_at: string | null;
  dry_run?: boolean;
};

/** Karnet. `uses_left` = pozostałe wejścia, `unit_value_cents` = wartość jednego wejścia. W dry-runie pola obiektów, które dopiero by powstały, są `null`. */
export type Pass = {
  id: string | null;
  status: "pending_payment" | "active" | "used_up" | "expired" | "void";
  template_id: string | null;
  name: string;
  uses_total: number;
  uses_left: number;
  paid_cents: number;
  unit_value_cents: number | null;
  service_ids: Array<string>;
  client_id: string | null;
  expires_at: string | null;
  external_order_id: string | null;
  created_at: string | null;
  dry_run?: boolean;
};

/** Vouchery i karnety utworzone przez API dla zamówienia sklepu. */
export type Order = {
  external_order_id: string;
  shop: "shopify" | "woocommerce" | "other" | null;
  vouchers: Array<Voucher>;
  passes: Array<Pass>;
};

/** Abonament salonu w Silku: plan, działające dodatki, konta i zużycie SMS oraz e-maili w tym miesiącu. */
export type BillingSubscription = {
  plan: string;
  status: "trial" | "active" | "past_due" | "cancelled" | "expired" | "incomplete" | "incomplete_expired" | "none";
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  trial_ends_at: string | null;
  addons: {
    website: boolean;
    client_app: boolean;
    social_posts: boolean;
    extra_users: number;
  };
  seats: {
    used: number;
    limit: number | null;
  };
  monthly_usage: {
    sms: {
      recipients_used: number;
      free_pool_monthly: number;
      free_remaining: number;
      paid_remaining: number;
      charge_net_cents: number;
    };
    email: {
      recipients_used: number;
      free_pool_monthly: number;
      free_remaining: number;
      paid_remaining: number;
      charge_net_cents: number;
    };
  };
  next_invoice: {
    amount_cents: number;
    currency: string;
    charge_at: string | null;
  } | null;
};

/** Płatność za abonament. Kwoty brutto w najmniejszej jednostce waluty. Adresy `pdf_url` i `hosted_url` otwierają się bez logowania. */
export type BillingCharge = {
  id: string;
  number: string | null;
  status: "draft" | "open" | "paid" | "uncollectible" | "void" | null;
  amount_due_cents: number;
  amount_paid_cents: number;
  currency: string;
  created_at: string;
  period_start: string;
  period_end: string;
  pdf_url: string | null;
  hosted_url: string | null;
};

/** Strona płatności, od najnowszej. */
export type BillingChargeList = {
  data: Array<BillingCharge>;
  next_cursor: string | null;
};

/** Faktura VAT albo korekta wystawiona salonowi. `amount_cents` to kwota brutto. */
export type BillingInvoice = {
  id: string;
  number: string | null;
  type: "invoice" | "correction";
  corrected_invoice_id: string | null;
  charge_id: string | null;
  amount_cents: number;
  currency: string;
  issued_at: string | null;
  paid_at: string | null;
  ksef_status: string | null;
  ksef_number: string | null;
  pdf_available: boolean;
};

/** Strona faktur, od najnowszej. */
export type BillingInvoiceList = {
  data: Array<BillingInvoice>;
  next_cursor: string | null;
};

/** Jedyny kształt błędu API. Kody i statusy: `x-error-codes`. */
export type ErrorBody = {
  error: {
    code: "unauthorized" | "api_key_required" | "signature_required" | "signature_expired" | "signature_invalid" | "signature_replayed" | "signature_unavailable" | "ip_not_allowed" | "insufficient_scope" | "key_owner_not_authorized" | "feature_not_available_on_plan" | "tenant_suspended" | "module_disabled" | "rate_limited" | "invalid_request" | "invalid_cursor" | "not_found" | "idempotency_key_required" | "idempotency_key_reused" | "idempotency_in_progress" | "order_line_already_fulfilled" | "client_not_found" | "client_identity_required" | "client_limit_reached" | "vouchers_disabled" | "voucher_amount_out_of_range" | "issue_daily_limit_reached" | "passes_disabled" | "pass_template_not_sellable" | "pass_template_promotional" | "payment_exceeds_value" | "fund_partially_used" | "fund_already_closed" | "appointment_conflict" | "appointment_changed" | "appointment_rejected" | "service_rejected" | "schedule_adjustment_required" | "schedule_rejected" | "invoice_pdf_unavailable" | "internal_error" | "service_unavailable";
    message: string;
    details?: Record<string, unknown>;
    request_id: string;
  };
};
