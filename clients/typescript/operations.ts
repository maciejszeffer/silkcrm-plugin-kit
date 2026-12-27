// WYGENEROWANE przez tools/generate.ts ze spec/openapi.json. Nie edytuj ręcznie.
import type { Appointment, Availability, BillingChargeList, BillingInvoiceList, BillingSubscription, CalendarList, CancelAppointmentRequest, CancelledAppointment, CreateAppointmentRequest, CreatePassRequest, CreateServiceRequest, CreateServiceResponse, CreateTimeOffRequest, CreateVoucherRequest, LocationList, ManagedService, ManagedServiceList, Order, Pass, PassTemplateList, ResolveClientRequest, ResolveClientResponse, ScheduleDayResponse, ScheduleList, ServiceList, SpecialistList, TimeOff, UpdateAppointmentRequest, UpdateScheduleDayRequest, UpdateServiceRequest, UpdateTimeOffRequest, UpdateWeeklyScheduleRequest, VoidFundRequest, Voucher, WeeklyScheduleResponse } from "./types.ts";

/** `binary`: odpowiedzią jest plik PDF, więc `data` to bajty. */
export type OperationDefinition = { method: string; path: string; write: boolean; binary: boolean; query: readonly string[] };

/** Jedyne operacje, które klient umie wysłać. */
export const OPERATIONS = {
  listLocations: { method: "GET", path: "/locations", write: false, binary: false, query: ["limit","cursor"] },
  listServices: { method: "GET", path: "/locations/{location_id}/services", write: false, binary: false, query: ["limit","cursor"] },
  listSpecialists: { method: "GET", path: "/locations/{location_id}/specialists", write: false, binary: false, query: ["limit","cursor"] },
  listPassTemplates: { method: "GET", path: "/pass-templates", write: false, binary: false, query: ["limit","cursor"] },
  resolveClient: { method: "POST", path: "/clients/resolve", write: true, binary: false, query: [] },
  listCalendar: { method: "GET", path: "/locations/{location_id}/calendar", write: false, binary: false, query: ["limit","cursor","from","to"] },
  listAvailability: { method: "GET", path: "/locations/{location_id}/availability", write: false, binary: false, query: ["service_id","date","specialist_id"] },
  getAppointment: { method: "GET", path: "/appointments/{id}", write: false, binary: false, query: [] },
  updateAppointment: { method: "PATCH", path: "/appointments/{id}", write: true, binary: false, query: [] },
  createAppointment: { method: "POST", path: "/appointments", write: true, binary: false, query: [] },
  cancelAppointment: { method: "POST", path: "/appointments/{id}/cancel", write: true, binary: false, query: [] },
  listManagedServices: { method: "GET", path: "/services", write: false, binary: false, query: ["limit","cursor","location_id","include_archived"] },
  createService: { method: "POST", path: "/services", write: true, binary: false, query: [] },
  getManagedService: { method: "GET", path: "/services/{id}", write: false, binary: false, query: [] },
  updateService: { method: "PATCH", path: "/services/{id}", write: true, binary: false, query: [] },
  listSchedules: { method: "GET", path: "/locations/{location_id}/schedules", write: false, binary: false, query: ["limit","cursor","from","to"] },
  updateWeeklySchedule: { method: "PUT", path: "/specialists/{id}/schedule", write: true, binary: false, query: [] },
  updateScheduleDay: { method: "PUT", path: "/specialists/{id}/schedule/overrides/{date}", write: true, binary: false, query: [] },
  createTimeOff: { method: "POST", path: "/specialists/{id}/time-off", write: true, binary: false, query: [] },
  updateTimeOff: { method: "PATCH", path: "/specialists/{id}/time-off/{time_off_id}", write: true, binary: false, query: [] },
  createVoucher: { method: "POST", path: "/vouchers", write: true, binary: false, query: [] },
  getVoucher: { method: "GET", path: "/vouchers/{id}", write: false, binary: false, query: [] },
  voidVoucher: { method: "POST", path: "/vouchers/{id}/void", write: true, binary: false, query: [] },
  createPass: { method: "POST", path: "/passes", write: true, binary: false, query: [] },
  getPass: { method: "GET", path: "/passes/{id}", write: false, binary: false, query: [] },
  voidPass: { method: "POST", path: "/passes/{id}/void", write: true, binary: false, query: [] },
  getOrder: { method: "GET", path: "/orders/{external_order_id}", write: false, binary: false, query: ["shop"] },
  getBillingSubscription: { method: "GET", path: "/billing/subscription", write: false, binary: false, query: [] },
  listBillingCharges: { method: "GET", path: "/billing/charges", write: false, binary: false, query: ["limit","cursor"] },
  listBillingInvoices: { method: "GET", path: "/billing/invoices", write: false, binary: false, query: ["limit","cursor"] },
  getBillingInvoicePdf: { method: "GET", path: "/billing/invoices/{id}/pdf", write: false, binary: true, query: [] },
} as const satisfies Record<string, OperationDefinition>;

export type OperationId = keyof typeof OPERATIONS;

export type SilkResult<T> = {
  status: number;
  data: T;
  /** `true` = próba: Silk niczego nie zapisał. */
  dryRun: boolean;
  /** `true` = powtórka wcześniejszej odpowiedzi dla tego samego klucza idempotencji. */
  replayed: boolean;
  keyExpiresAt: string | null;
};

export type WriteOptions = {
  /** Stały dla jednej czynności biznesowej, np. `idempotencyKeyFrom("order", 1043, "voucher")`. */
  idempotencyKey: string;
};

export type CallInput = {
  path: Record<string, string>;
  body?: unknown;
  query?: Record<string, unknown>;
  idempotencyKey?: string;
};

export abstract class SilkOperations {
  protected abstract call<T>(operation: OperationId, input: CallInput): Promise<SilkResult<T>>;

  /** Lista salonów. GET /locations, zakres `read:*`. */
  listLocations(query: { limit?: number; cursor?: string } = {}): Promise<SilkResult<LocationList>> {
    return this.call<LocationList>("listLocations", { path: {}, query });
  }

  /** Usługi salonu. GET /locations/{location_id}/services, zakres `read:*`. */
  listServices(locationId: string, query: { limit?: number; cursor?: string } = {}): Promise<SilkResult<ServiceList>> {
    return this.call<ServiceList>("listServices", { path: { location_id: locationId }, query });
  }

  /** Specjalistki salonu. GET /locations/{location_id}/specialists, zakres `read:*`. */
  listSpecialists(locationId: string, query: { limit?: number; cursor?: string } = {}): Promise<SilkResult<SpecialistList>> {
    return this.call<SpecialistList>("listSpecialists", { path: { location_id: locationId }, query });
  }

  /** Szablony karnetów. GET /pass-templates, zakres `read:*`. */
  listPassTemplates(query: { limit?: number; cursor?: string } = {}): Promise<SilkResult<PassTemplateList>> {
    return this.call<PassTemplateList>("listPassTemplates", { path: {}, query });
  }

  /** Znajdź albo załóż kartę klientki. POST /clients/resolve, zakres `write:commerce`. */
  resolveClient(body: ResolveClientRequest, options: WriteOptions): Promise<SilkResult<ResolveClientResponse>> {
    return this.call<ResolveClientResponse>("resolveClient", { path: {}, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Wizyty salonu w oknie dat. GET /locations/{location_id}/calendar, zakres `read:appointments`. */
  listCalendar(locationId: string, query: { limit?: number; cursor?: string; from: string; to: string }): Promise<SilkResult<CalendarList>> {
    return this.call<CalendarList>("listCalendar", { path: { location_id: locationId }, query });
  }

  /** Wolne terminy usługi. GET /locations/{location_id}/availability, zakres `read:appointments`. */
  listAvailability(locationId: string, query: { service_id: string; date: string; specialist_id?: string }): Promise<SilkResult<Availability>> {
    return this.call<Availability>("listAvailability", { path: { location_id: locationId }, query });
  }

  /** Szczegóły wizyty. GET /appointments/{id}, zakres `read:appointments`. */
  getAppointment(id: string): Promise<SilkResult<Appointment>> {
    return this.call<Appointment>("getAppointment", { path: { id } });
  }

  /** Zmień wizytę. PATCH /appointments/{id}, zakres `write:appointments`. */
  updateAppointment(id: string, body: UpdateAppointmentRequest, options: WriteOptions): Promise<SilkResult<Appointment>> {
    return this.call<Appointment>("updateAppointment", { path: { id }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Zapisz wizytę. POST /appointments, zakres `write:appointments`. */
  createAppointment(body: CreateAppointmentRequest, options: WriteOptions): Promise<SilkResult<Appointment>> {
    return this.call<Appointment>("createAppointment", { path: {}, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Odwołaj wizytę. POST /appointments/{id}/cancel, zakres `write:appointments`. */
  cancelAppointment(id: string, body: CancelAppointmentRequest, options: WriteOptions): Promise<SilkResult<CancelledAppointment>> {
    return this.call<CancelledAppointment>("cancelAppointment", { path: { id }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Usługi salonów. GET /services, zakres `read:services`. */
  listManagedServices(query: { limit?: number; cursor?: string; location_id?: string; include_archived?: "true" | "false" } = {}): Promise<SilkResult<ManagedServiceList>> {
    return this.call<ManagedServiceList>("listManagedServices", { path: {}, query });
  }

  /** Dodaj usługę. POST /services, zakres `write:services`. */
  createService(body: CreateServiceRequest, options: WriteOptions): Promise<SilkResult<CreateServiceResponse>> {
    return this.call<CreateServiceResponse>("createService", { path: {}, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Szczegóły usługi. GET /services/{id}, zakres `read:services`. */
  getManagedService(id: string): Promise<SilkResult<ManagedService>> {
    return this.call<ManagedService>("getManagedService", { path: { id } });
  }

  /** Zmień usługę. PATCH /services/{id}, zakres `write:services`. */
  updateService(id: string, body: UpdateServiceRequest, options: WriteOptions): Promise<SilkResult<ManagedService>> {
    return this.call<ManagedService>("updateService", { path: { id }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Grafiki salonu. GET /locations/{location_id}/schedules, zakres `read:schedules`. */
  listSchedules(locationId: string, query: { limit?: number; cursor?: string; from: string; to: string }): Promise<SilkResult<ScheduleList>> {
    return this.call<ScheduleList>("listSchedules", { path: { location_id: locationId }, query });
  }

  /** Ustaw grafik tygodniowy. PUT /specialists/{id}/schedule, zakres `write:schedules`. */
  updateWeeklySchedule(id: string, body: UpdateWeeklyScheduleRequest, options: WriteOptions): Promise<SilkResult<WeeklyScheduleResponse>> {
    return this.call<WeeklyScheduleResponse>("updateWeeklySchedule", { path: { id }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Ustaw godziny jednego dnia. PUT /specialists/{id}/schedule/overrides/{date}, zakres `write:schedules`. */
  updateScheduleDay(id: string, date: string, body: UpdateScheduleDayRequest, options: WriteOptions): Promise<SilkResult<ScheduleDayResponse>> {
    return this.call<ScheduleDayResponse>("updateScheduleDay", { path: { id, date }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Dodaj nieobecność. POST /specialists/{id}/time-off, zakres `write:schedules`. */
  createTimeOff(id: string, body: CreateTimeOffRequest, options: WriteOptions): Promise<SilkResult<TimeOff>> {
    return this.call<TimeOff>("createTimeOff", { path: { id }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Zmień godziny niedostępności. PATCH /specialists/{id}/time-off/{time_off_id}, zakres `write:schedules`. */
  updateTimeOff(id: string, timeOffId: string, body: UpdateTimeOffRequest, options: WriteOptions): Promise<SilkResult<TimeOff>> {
    return this.call<TimeOff>("updateTimeOff", { path: { id, time_off_id: timeOffId }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Wydaj voucher kwotowy. POST /vouchers, zakres `write:commerce`. */
  createVoucher(body: CreateVoucherRequest, options: WriteOptions): Promise<SilkResult<Voucher>> {
    return this.call<Voucher>("createVoucher", { path: {}, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Odczytaj voucher. GET /vouchers/{id}, zakres `read:*`. */
  getVoucher(id: string): Promise<SilkResult<Voucher>> {
    return this.call<Voucher>("getVoucher", { path: { id } });
  }

  /** Unieważnij voucher (zwrot w sklepie). POST /vouchers/{id}/void, zakres `write:commerce`. */
  voidVoucher(id: string, body: VoidFundRequest, options: WriteOptions): Promise<SilkResult<Voucher>> {
    return this.call<Voucher>("voidVoucher", { path: { id }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Wydaj karnet. POST /passes, zakres `write:commerce`. */
  createPass(body: CreatePassRequest, options: WriteOptions): Promise<SilkResult<Pass>> {
    return this.call<Pass>("createPass", { path: {}, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Odczytaj karnet. GET /passes/{id}, zakres `read:*`. */
  getPass(id: string): Promise<SilkResult<Pass>> {
    return this.call<Pass>("getPass", { path: { id } });
  }

  /** Unieważnij karnet (zwrot w sklepie). POST /passes/{id}/void, zakres `write:commerce`. */
  voidPass(id: string, body: VoidFundRequest, options: WriteOptions): Promise<SilkResult<Pass>> {
    return this.call<Pass>("voidPass", { path: { id }, body, idempotencyKey: options?.idempotencyKey });
  }

  /** Stan zamówienia sklepu w Silku. GET /orders/{external_order_id}, zakres `read:*`. */
  getOrder(externalOrderId: string, query: { shop?: "shopify" | "woocommerce" | "other" } = {}): Promise<SilkResult<Order>> {
    return this.call<Order>("getOrder", { path: { external_order_id: externalOrderId }, query });
  }

  /** Abonament salonu. GET /billing/subscription, zakres `read:billing`. */
  getBillingSubscription(): Promise<SilkResult<BillingSubscription>> {
    return this.call<BillingSubscription>("getBillingSubscription", { path: {} });
  }

  /** Płatności za abonament. GET /billing/charges, zakres `read:billing`. */
  listBillingCharges(query: { limit?: number; cursor?: string } = {}): Promise<SilkResult<BillingChargeList>> {
    return this.call<BillingChargeList>("listBillingCharges", { path: {}, query });
  }

  /** Faktury VAT. GET /billing/invoices, zakres `read:billing`. */
  listBillingInvoices(query: { limit?: number; cursor?: string } = {}): Promise<SilkResult<BillingInvoiceList>> {
    return this.call<BillingInvoiceList>("listBillingInvoices", { path: {}, query });
  }

  /** Plik PDF faktury. GET /billing/invoices/{id}/pdf, zakres `read:billing`. Wynik to bajty pliku PDF. */
  getBillingInvoicePdf(id: string): Promise<SilkResult<Uint8Array>> {
    return this.call<Uint8Array>("getBillingInvoicePdf", { path: { id } });
  }
}
