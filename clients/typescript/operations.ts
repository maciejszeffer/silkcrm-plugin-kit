// WYGENEROWANE przez tools/generate.ts ze spec/openapi.json. Nie edytuj ręcznie.
import type { Appointment, Availability, CalendarList, CreateAppointmentRequest, CreatePassRequest, CreateVoucherRequest, LocationList, Order, Pass, PassTemplateList, ResolveClientRequest, ResolveClientResponse, ServiceList, SpecialistList, UpdateAppointmentRequest, VoidFundRequest, Voucher } from "./types.ts";

export type OperationDefinition = { method: string; path: string; write: boolean; query: readonly string[] };

/** Jedyne operacje, które klient umie wysłać. */
export const OPERATIONS = {
  listLocations: { method: "GET", path: "/locations", write: false, query: ["limit","cursor"] },
  listServices: { method: "GET", path: "/locations/{location_id}/services", write: false, query: ["limit","cursor"] },
  listSpecialists: { method: "GET", path: "/locations/{location_id}/specialists", write: false, query: ["limit","cursor"] },
  listPassTemplates: { method: "GET", path: "/pass-templates", write: false, query: ["limit","cursor"] },
  resolveClient: { method: "POST", path: "/clients/resolve", write: true, query: [] },
  listCalendar: { method: "GET", path: "/locations/{location_id}/calendar", write: false, query: ["limit","cursor","from","to"] },
  listAvailability: { method: "GET", path: "/locations/{location_id}/availability", write: false, query: ["service_id","date","specialist_id"] },
  getAppointment: { method: "GET", path: "/appointments/{id}", write: false, query: [] },
  updateAppointment: { method: "PATCH", path: "/appointments/{id}", write: true, query: [] },
  createAppointment: { method: "POST", path: "/appointments", write: true, query: [] },
  createVoucher: { method: "POST", path: "/vouchers", write: true, query: [] },
  getVoucher: { method: "GET", path: "/vouchers/{id}", write: false, query: [] },
  voidVoucher: { method: "POST", path: "/vouchers/{id}/void", write: true, query: [] },
  createPass: { method: "POST", path: "/passes", write: true, query: [] },
  getPass: { method: "GET", path: "/passes/{id}", write: false, query: [] },
  voidPass: { method: "POST", path: "/passes/{id}/void", write: true, query: [] },
  getOrder: { method: "GET", path: "/orders/{external_order_id}", write: false, query: ["shop"] },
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
}
