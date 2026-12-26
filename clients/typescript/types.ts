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

/** Jedyny kształt błędu API. Kody i statusy: `x-error-codes`. */
export type ErrorBody = {
  error: {
    code: "unauthorized" | "api_key_required" | "signature_required" | "signature_expired" | "signature_invalid" | "signature_replayed" | "signature_unavailable" | "ip_not_allowed" | "insufficient_scope" | "key_owner_not_authorized" | "feature_not_available_on_plan" | "tenant_suspended" | "module_disabled" | "rate_limited" | "invalid_request" | "invalid_cursor" | "not_found" | "idempotency_key_required" | "idempotency_key_reused" | "idempotency_in_progress" | "order_line_already_fulfilled" | "client_not_found" | "client_identity_required" | "client_limit_reached" | "vouchers_disabled" | "voucher_amount_out_of_range" | "issue_daily_limit_reached" | "passes_disabled" | "pass_template_not_sellable" | "pass_template_promotional" | "payment_exceeds_value" | "fund_partially_used" | "fund_already_closed" | "appointment_conflict" | "appointment_changed" | "appointment_rejected" | "internal_error" | "service_unavailable";
    message: string;
    details?: Record<string, unknown>;
    request_id: string;
  };
};
