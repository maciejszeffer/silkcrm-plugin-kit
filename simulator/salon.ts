/**
 * Stan udawanego salonu. Startuje z przykładów w `spec/openapi.json` i trzyma wszystko w pamięci.
 * To NIE są reguły prawdziwego salonu: brak tu kolizji, zasad zadatku, czarnej listy i limitów planu.
 */
import { randomUUID } from "node:crypto";
import type { OpenApi, Operation } from "../tools/spec.ts";
import { exactlyOne, SimError, type Json } from "./errors.ts";
import { dateWindow, localClock, ScheduleBook } from "./schedules.ts";
import { ServiceBook, withoutNewIds } from "./services.ts";

const VOUCHER_MIN = 5_000;
const VOUCHER_MAX = 50_000;
const CALENDAR_MAX_DAYS = 31;
/** Godziny (UTC), o których symulator proponuje wizytę. Prawdziwy salon liczy też sprzęt i godziny otwarcia. */
const SLOT_HOURS = [9, 10, 11, 12, 13, 14];

function example(operation: Operation): Json {
  const media = Object.entries(operation.raw.responses).find(([status]) => status.startsWith("2"))?.[1].content?.["application/json"];
  const examples = media?.examples ?? {};
  const value = (examples[operation.id] ?? Object.values(examples)[0])?.value;
  return structuredClone(value) as Json;
}

/** Najmniejszy PDF z bajtami spoza UTF-8: klient, który potraktuje plik jak tekst, zepsuje go. */
const SAMPLE_PDF = Buffer.concat([
  Buffer.from("%PDF-1.4\n%"), Buffer.from([0xe2, 0xe3, 0xcf, 0xd3]),
  Buffer.from("\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"),
]);

type Fund = { kind: "vouchers" | "passes"; shop: string; line: string | null; data: Json };

export class Salon {
  readonly #spec: OpenApi;
  readonly #operations: Map<string, Operation>;
  #clients = new Map<string, string>();
  #funds: Fund[] = [];
  #appointments = new Map<string, Json>();
  readonly #services: ServiceBook;
  readonly #schedules: ScheduleBook;

  constructor(spec: OpenApi, operations: Operation[]) {
    this.#spec = spec;
    this.#operations = new Map(operations.map((operation) => [operation.id, operation]));
    const booked = this.#example("getAppointment");
    this.#appointments.set(String(booked.id), booked);
    this.#services = new ServiceBook(this.#example("listManagedServices").data as Json[]);
    const [location] = this.#example("listLocations").data as Json[];
    this.#schedules = new ScheduleBook(this.#example("listSchedules").data as Json[], String(location?.timezone));
  }

  /** Wykonuje operację. Dla próby stan wraca do punktu wyjścia, a nowe obiekty mają `id: null`. */
  run(operation: Operation, path: Record<string, string>, query: URLSearchParams, body: Json, dryRun: boolean): Json {
    const before = structuredClone({
      clients: this.#clients, funds: this.#funds, appointments: this.#appointments,
      services: this.#services.services, people: this.#schedules.people, timeOff: this.#schedules.timeOff,
    });
    const restore = () => {
      this.#clients = before.clients;
      this.#funds = before.funds;
      this.#appointments = before.appointments;
      this.#services.services = before.services;
      this.#schedules.people = before.people;
      this.#schedules.timeOff = before.timeOff;
    };
    try {
      const result = this.#execute(operation, path, query, body);
      if (!operation.write) return result;
      if (!dryRun) return { ...result, dry_run: false };
      const known = new Set(before.clients.values());
      const added = new Set([...this.#clients.values()].filter((id) => !known.has(id)));
      restore();
      // Karta klientki założona w tej próbie też nie istnieje.
      const cards = ["client_id", "purchaser_client_id"].filter((name) => added.has(String(result[name]))).map((name) => [name, null]);
      return { ...result, ...Object.fromEntries(cards), dry_run: true };
    } catch (error) {
      restore();
      throw error;
    }
  }

  /** W próbie nowe obiekty nie mają jeszcze identyfikatora. */
  static hideNewIds(operation: Operation, result: Json, body: Json): Json {
    if (operation.id === "createService") return { ...result, data: (result.data as Json[]).map((service) => withoutNewIds(service, body)) };
    if (operation.id === "createTimeOff") return { ...result, id: null };
    if (operation.id === "resolveClient") return result.created ? { ...result, client_id: null } : result;
    if (operation.id === "createVoucher" || operation.id === "createPass") {
      return { ...result, id: null, created_at: null, ...(operation.id === "createPass" ? { expires_at: null } : {}) };
    }
    if (operation.id !== "createAppointment") return result;
    return { ...result, id: null, items: (result.items as Json[]).map((item) => ({ ...item, id: null })), created_at: null, updated_at: null };
  }

  #example(id: string): Json {
    const operation = this.#operations.get(id);
    if (!operation) throw new Error(`Brak operacji ${id} w specyfikacji`);
    return example(operation);
  }

  #execute(operation: Operation, path: Record<string, string>, query: URLSearchParams, body: Json): Json {
    switch (operation.id) {
      case "listServices":
        this.#location(path.location_id);
        return { data: this.#services.offer(path.location_id), next_cursor: null };
      case "listSpecialists":
        this.#location(path.location_id);
        return example(operation);
      case "listPassTemplates":
        return { ...example(operation), data: this.#passTemplates() };
      case "resolveClient":
        return { dry_run: false, ...this.#resolveClient(body.client as Json) };
      case "createVoucher":
        return this.#createVoucher(body);
      case "createPass":
        return this.#createPass(body);
      case "getVoucher":
        return structuredClone(this.#fund("vouchers", path.id).data);
      case "getPass":
        return structuredClone(this.#fund("passes", path.id).data);
      case "voidVoucher":
        return this.#void("vouchers", path.id, body);
      case "voidPass":
        return this.#void("passes", path.id, body);
      case "getOrder":
        return this.#order(path.external_order_id ?? "", query.get("shop"));
      case "listCalendar":
        return this.#calendar(path.location_id, query);
      case "listAvailability":
        return this.#availability(path.location_id, query);
      case "getAppointment":
        return structuredClone(this.#appointment(path.id));
      case "createAppointment":
        return this.#createAppointment(body);
      case "updateAppointment":
        return this.#updateAppointment(path.id ?? "", body);
      case "cancelAppointment":
        return this.#cancelAppointment(path.id ?? "", body);
      case "listManagedServices":
        if (query.has("location_id")) this.#location(query.get("location_id"));
        return this.#services.list(query.get("location_id"), query.get("include_archived") === "true");
      case "getManagedService":
        return structuredClone(this.#services.get(path.id));
      case "createService":
        for (const id of body.location_ids as string[]) this.#location(id);
        return this.#services.create(body);
      case "updateService":
        return this.#services.update(path.id, body);
      case "listSchedules":
        this.#location(path.location_id);
        return this.#schedules.list(query);
      case "updateWeeklySchedule":
        return this.#schedules.setWeek(path.id ?? "", body);
      case "updateScheduleDay":
        return this.#schedules.setDay(path.id ?? "", path.date ?? "", body);
      case "createTimeOff":
        return this.#withConflicts(this.#schedules.addTimeOff(path.id ?? "", body));
      case "updateTimeOff":
        return this.#withConflicts(this.#schedules.moveTimeOff(path.id ?? "", path.time_off_id ?? "", body));
      case "listBillingInvoices":
        return { ...example(operation), data: this.#invoices() };
      default:
        // Nowa operacja po `sync-spec` działa od razu: odpowiada przykładem ze specyfikacji.
        return example(operation);
    }
  }

  #location(id: unknown): Json {
    const location = (this.#example("listLocations").data as Json[]).find((item) => item.id === id);
    if (!location) throw new SimError("not_found");
    return location;
  }

  #appointment(id: string | undefined): Json {
    const appointment = this.#appointments.get(id ?? "");
    if (!appointment) throw new SimError("not_found");
    return appointment;
  }

  /** Wpis kalendarza nie niesie notatek, cen ani zadatku. Dzień liczymy w strefie salonu, jak produkcja. */
  #calendar(locationId: string | undefined, query: URLSearchParams): Json {
    const timeZone = String(this.#location(locationId).timezone);
    const { from, to } = dateWindow(query, CALENDAR_MAX_DAYS);
    const data = [...this.#appointments.values()]
      .filter((item) => item.location_id === locationId)
      .filter((item) => {
        const { date } = localClock(String(item.start), timeZone);
        return date >= from && date <= to;
      })
      .sort((a, b) => String(a.start).localeCompare(String(b.start)))
      .map(({ id, location_id, client_id, status, start, end, items, updated_at }) => ({
        id, location_id, client_id, status, start, end,
        items: (items as Json[]).map(({ service_id, service_name, specialist_id }) => ({ service_id, service_name, specialist_id })),
        updated_at,
      }));
    return { data, next_cursor: null };
  }

  /** Wizyty osoby, które nachodzą na podany czas. Odwołane terminu nie zajmują. */
  #overlapping(specialistId: unknown, start: number, end: number): Json[] {
    return [...this.#appointments.values()].filter((item) => item.status !== "cancelled"
      && Date.parse(String(item.start)) < end && Date.parse(String(item.end)) > start
      && (item.items as Json[]).some((line) => line.specialist_id === specialistId));
  }

  /** Nieobecność nie rusza umówionych wizyt, tylko wymienia te, z którymi koliduje. */
  #withConflicts(timeOff: { specialist_id: string; starts_at: string; ends_at: string }): Json {
    const conflicts = this.#overlapping(timeOff.specialist_id, Date.parse(timeOff.starts_at), Date.parse(timeOff.ends_at));
    return { ...timeOff, conflicting_appointments: conflicts.map(({ id, start }) => ({ id, start })) };
  }

  /** Faktura z przykładu i druga bez pliku: jej PDF to 404. */
  #invoices(): Json[] {
    const invoices = this.#example("listBillingInvoices").data as Json[];
    return [...invoices, { ...invoices[0], id: "8f1c0000-0000-4000-8000-0000000000fe", number: "FV 13/12/2026", pdf_available: false }];
  }

  invoicePdf(id: string | undefined): Buffer {
    if (!this.#invoices().find((item) => item.id === id)?.pdf_available) throw new SimError("not_found");
    return SAMPLE_PDF;
  }

  /** Stałe godziny w grafiku osoby, minus jej nieobecności i wizyty: po zapisie termin znika, jak w salonie. */
  #availability(locationId: string | undefined, query: URLSearchParams): Json {
    this.#location(locationId);
    const service = this.#services.offer(locationId).find((item) => item.id === query.get("service_id"));
    if (!service) throw new SimError("not_found");
    const wanted = query.get("specialist_id");
    const specialists = (this.#example("listSpecialists").data as Json[])
      .filter((item) => (item.service_ids as string[]).includes(String(service.id)) && (!wanted || item.id === wanted));
    const isFree = (id: string, start: number, end: number) =>
      this.#schedules.isWorking(id, start, end) && !this.#schedules.isAbsent(id, start, end) && !this.#overlapping(id, start, end).length;
    const data = SLOT_HOURS.flatMap((hour) => {
      const start = Date.parse(`${query.get("date")}T00:00:00.000Z`) + hour * 3_600_000;
      const end = start + Number(service.duration_minutes) * 60_000;
      const free = specialists.find((item) => isFree(String(item.id), start, end));
      return free ? [{ start: new Date(start).toISOString(), end: new Date(end).toISOString(), specialist_id: free.id, specialist_name: free.display_name }] : [];
    });
    return { data };
  }

  /** Szablon z przykładu i drugi, którego salon nie sprzedaje poza kasą: wtyczka ma go pominąć. */
  #passTemplates(): Json[] {
    const templates = this.#example("listPassTemplates").data as Json[];
    return [...templates, { ...templates[0], id: "8f1c0000-0000-4000-8000-0000000000ff", name: "Karnet tylko w salonie", sellable: false }];
  }

  #resolveClient(client: Json): { client_id: string; created: boolean } {
    const identity = client.phone ? `tel:${String(client.phone).replace(/\D/g, "").slice(-9)}` : client.email ? `mail:${String(client.email).toLowerCase()}` : null;
    if (!identity) throw new SimError("client_identity_required");
    const known = this.#clients.get(identity);
    if (known) return { client_id: known, created: false };
    const id = randomUUID();
    this.#clients.set(identity, id);
    return { client_id: id, created: true };
  }

  #clientId(body: Json): string {
    return body.client ? this.#resolveClient(body.client as Json).client_id : String(body.client_id);
  }

  #claimLine(kind: Fund["kind"], body: Json, data: Json): Json {
    const shop = String(body.shop ?? "other");
    const line = body.external_order_line_id === undefined ? null : String(body.external_order_line_id);
    const existing = this.#funds.find((fund) => fund.shop === shop && fund.line === line && fund.data.external_order_id === data.external_order_id);
    if (existing) throw new SimError("order_line_already_fulfilled", { existing_id: existing.data.id });
    this.#funds.push({ kind, shop, line, data });
    return structuredClone(data);
  }

  #createVoucher(body: Json): Json {
    exactlyOne(body, ["client_id", "client", "recipient_phone"]);
    const amount = Number(body.amount_cents);
    if (amount < VOUCHER_MIN || amount > VOUCHER_MAX) throw new SimError("voucher_amount_out_of_range", { min_cents: VOUCHER_MIN, max_cents: VOUCHER_MAX });
    if (Number(body.paid_cents) > amount) throw new SimError("payment_exceeds_value");
    const purchaser = body.purchaser as Json | undefined;
    const { dry_run: _ignored, ...template } = this.#example("createVoucher");
    return this.#claimLine("vouchers", body, {
      ...template,
      id: randomUUID(),
      amount_cents: amount,
      balance_cents: amount,
      paid_cents: body.paid_cents,
      client_id: body.recipient_phone ? null : this.#clientId(body),
      recipient_phone: body.recipient_phone ?? null,
      purchaser_client_id: purchaser ? this.#clientId(purchaser) : null,
      gift_message: body.gift_message ?? null,
      external_order_id: String(body.external_order_id).trim(),
      created_at: new Date().toISOString(),
    });
  }

  #createPass(body: Json): Json {
    exactlyOne(body, ["client_id", "client"]);
    const pass = this.#passTemplates().find((item) => item.id === body.template_id);
    if (!pass?.sellable) throw new SimError("pass_template_not_sellable");
    if (Number(body.paid_cents) > Number(pass.price_cents)) throw new SimError("payment_exceeds_value");
    const { dry_run: _ignored, ...template } = this.#example("createPass");
    return this.#claimLine("passes", body, {
      ...template,
      id: randomUUID(),
      paid_cents: body.paid_cents,
      unit_value_cents: Math.floor(Number(body.paid_cents) / Number(pass.uses_total)),
      client_id: this.#clientId(body),
      external_order_id: String(body.external_order_id).trim(),
      created_at: new Date().toISOString(),
    });
  }

  #fund(kind: Fund["kind"], id: string | undefined): Fund {
    const fund = this.#funds.find((item) => item.kind === kind && item.data.id === id);
    if (!fund) throw new SimError("not_found");
    return fund;
  }

  #void(kind: Fund["kind"], id: string | undefined, body: Json): Json {
    const fund = this.#fund(kind, id);
    if (fund.shop !== String(body.shop ?? "other") || fund.data.external_order_id !== String(body.external_order_id).trim()) throw new SimError("not_found");
    if (fund.data.status === "void") throw new SimError("fund_already_closed");
    fund.data = { ...fund.data, status: "void", [kind === "vouchers" ? "balance_cents" : "uses_left"]: 0 };
    return structuredClone(fund.data);
  }

  #order(orderId: string, shop: string | null): Json {
    const found = this.#funds.filter((fund) => fund.data.external_order_id === orderId && (!shop || fund.shop === shop));
    if (!found.length) throw new SimError("not_found");
    const pick = (kind: Fund["kind"]) => found.filter((fund) => fund.kind === kind).map((fund) => structuredClone(fund.data));
    return { external_order_id: orderId, shop: found[0]?.shop ?? null, vouchers: pick("vouchers"), passes: pick("passes") };
  }

  #createAppointment(body: Json): Json {
    this.#location(body.location_id);
    const services = this.#services.offer(body.location_id);
    let minutes = 0;
    const items = (body.items as Json[]).map((item) => {
      const service = services.find((candidate) => candidate.id === item.service_id);
      if (!service) throw new SimError("not_found");
      const option = item.variant as Json | undefined;
      const variant = option ? (service.variants as Json[]).find((candidate) => candidate.key === option.option_id) : undefined;
      if (option && !variant) throw new SimError("appointment_rejected", { reason: "variant_not_found" });
      const price = Number(variant?.price_cents ?? service.price_cents ?? service.price_min_cents ?? 0);
      minutes += Number(service.duration_minutes);
      return { ...((this.#example("createAppointment").items as Json[])[0] as Json), id: randomUUID(), service_id: service.id, service_name: service.name, specialist_id: item.specialist_id ?? "8f1c0000-0000-4000-8000-000000000005", duration_minutes: service.duration_minutes, price_cents: price, final_price_cents: price };
    });
    const start = new Date(String(body.requested_start));
    const now = new Date().toISOString();
    const { dry_run: _ignored, ...template } = this.#example("createAppointment");
    const appointment = {
      ...template,
      id: randomUUID(),
      location_id: body.location_id,
      client_id: body.client_id ?? null,
      start: start.toISOString(),
      end: new Date(start.getTime() + minutes * 60_000).toISOString(),
      items,
      total_cents: items.reduce((sum, item) => sum + item.final_price_cents, 0),
      created_at: now,
      updated_at: now,
    };
    this.#appointments.set(appointment.id, appointment);
    return structuredClone(appointment);
  }

  #updateAppointment(id: string, body: Json): Json {
    const current = this.#appointment(id);
    this.#requireOpen(current, body);
    const next = { ...current };
    if (body.start) {
      const length = Date.parse(String(current.end)) - Date.parse(String(current.start));
      next.start = new Date(String(body.start)).toISOString();
      next.end = new Date(Date.parse(String(next.start)) + length).toISOString();
    }
    if (body.notes !== undefined) next.notes = body.notes;
    if (body.client_id !== undefined) next.client_id = body.client_id;
    return this.#saveAppointment(id, next);
  }

  /** Symulator nie liczy zasad zadatku: każda wizyta jest bez wpłaty, więc decyzja to zawsze `none`. */
  #cancelAppointment(id: string, body: Json): Json {
    const current = this.#appointment(id);
    this.#requireOpen(current, body);
    return {
      ...this.#saveAppointment(id, { ...current, status: "cancelled" }),
      cancellation: {
        reason: body.reason,
        cancelled_by: body.reason === "client_cancelled" ? "client" : "salon",
        deposit: { outcome: "none", paid_cents: 0, refund_cents: 0, kept_cents: 0, manual_refund: false },
      },
    };
  }

  #requireOpen(appointment: Json, body: Json): void {
    if (appointment.status === "cancelled") throw new SimError("appointment_conflict", { reason: "already_cancelled", status: "cancelled" });
    if (body.expected_updated_at !== appointment.updated_at) throw new SimError("appointment_changed");
  }

  #saveAppointment(id: string, next: Json): Json {
    const saved = { ...next, updated_at: new Date(Math.max(Date.now(), Date.parse(String(next.updated_at)) + 1)).toISOString() };
    this.#appointments.set(id, saved);
    return structuredClone(saved);
  }

  get spec(): OpenApi {
    return this.#spec;
  }
}
