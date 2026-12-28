/** Cennik udawanego salonu: `/services` i oferta widoczna online. Etapów usług symulator nie zna. */
import { randomUUID } from "node:crypto";
import { exactlyOne, SimError, type Json } from "./errors.ts";

type Option = { id?: string; name: string; price_cents: number };

const PRICE_FIELDS = ["price", "variants", "vat_rate_percent"];

/** Czy żądanie rusza cenę, warianty albo stawkę VAT, czyli wymaga także `write:prices`. */
export const touchesPrices = (body: Json) => PRICE_FIELDS.some((field) => body[field] !== undefined);

function withIds(variants: Json): Json {
  return {
    unit: null, quantity_label: null, quantities: [], ...variants,
    options: (variants.options as Option[]).map((option) => ({ ...option, id: option.id ?? randomUUID() })),
  };
}

/** Usługa z wariantami dostaje cenę „od” równą najtańszemu z nich. */
const cheapest = (variants: Json): Json => ({ mode: "from", min_cents: Math.min(...(variants.options as Option[]).map((option) => option.price_cents)) });

/** Próba dodania: usługa i jej nowe warianty nie mają identyfikatora, zostają tylko podane w żądaniu. */
export function withoutNewIds(service: Json, body: Json): Json {
  const variants = service.variants as Json | null;
  const given = new Set(((body.variants as Json | undefined)?.options as Option[] | undefined)?.map((option) => option.id));
  const options = (variants?.options as Option[] | undefined)?.map((option) => ({ ...option, id: given.has(option.id) ? option.id : null }));
  return { ...service, id: null, variants: variants && { ...variants, options } };
}

export class ServiceBook {
  services: Json[];

  constructor(initial: Json[]) {
    this.services = initial;
  }

  get(id: string | undefined): Json {
    const service = this.services.find((item) => item.id === id);
    if (!service) throw new SimError("not_found");
    return service;
  }

  list(locationId: string | null, includeArchived: boolean): Json {
    const data = this.services.filter((item) => (!locationId || item.location_id === locationId) && (includeArchived || item.archived_at === null));
    return { data: structuredClone(data), next_cursor: null };
  }

  /** Istnienie salonów sprawdza wywołujący: przy jednym nieznanym nie powstaje nic. */
  create(body: Json): Json {
    exactlyOne(body, ["price", "variants"]);
    const variants = body.variants ? withIds(body.variants as Json) : null;
    const { location_ids, ...fields } = body;
    const added = (location_ids as string[]).map((locationId) => ({
      id: randomUUID(), location_id: locationId, name: "", description: null, category: null, duration_minutes: 0, duration_from_steps: false,
      buffer_before_minutes: 0, buffer_after_minutes: 0, vat_rate_percent: 0, online_visibility: "visible",
      ...fields, price: variants ? cheapest(variants) : body.price, variants, archived_at: null,
    }));
    this.services.push(...added);
    return { data: structuredClone(added) };
  }

  update(id: string | undefined, body: Json): Json {
    const service = this.get(id);
    if (!Object.keys(body).length) throw new SimError("invalid_request", { issues: ["podaj co najmniej jedno pole"] });
    if (service.archived_at) throw new SimError("service_rejected", { reason: "service_archived" });
    const variants = body.variants === undefined ? service.variants : body.variants && withIds(body.variants as Json);
    if (body.price && variants) throw new SimError("service_rejected", { reason: "price_from_variants" });
    Object.assign(service, body, { variants }, body.variants ? { price: cheapest(variants as Json) } : {});
    return structuredClone(service);
  }

  /** Usługi salonu w kształcie `listServices`: bez ukrytych i zarchiwizowanych. */
  offer(locationId: unknown): Json[] {
    return this.services.filter((item) => item.location_id === locationId && item.online_visibility === "visible" && !item.archived_at && item.price).map((item) => {
      const price = item.price as { mode: string; amount_cents?: number; min_cents?: number; max_cents?: number };
      const options = ((item.variants as Json | null)?.options ?? []) as Option[];
      return {
        id: item.id, name: item.name, category: item.category, duration_minutes: item.duration_minutes, price_mode: price.mode,
        price_cents: price.amount_cents ?? null, price_min_cents: price.min_cents ?? null, price_max_cents: price.max_cents ?? null,
        variants: options.map((option) => ({ key: option.id, name: option.name, price_cents: option.price_cents, duration_minutes: item.duration_minutes })),
        requires_specialist: true,
      };
    });
  }
}
