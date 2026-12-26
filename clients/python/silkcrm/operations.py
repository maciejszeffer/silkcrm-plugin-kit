# WYGENEROWANE przez tools/generate.ts ze spec/openapi.json. Nie edytuj ręcznie.
from __future__ import annotations

from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from .client import SilkResult

# Jedyne operacje, które klient umie wysłać.
OPERATIONS: dict = {
    "listLocations": {"method": "GET", "path": "/locations", "write": False, "query": ("limit", "cursor",)},
    "listServices": {"method": "GET", "path": "/locations/{location_id}/services", "write": False, "query": ("limit", "cursor",)},
    "listSpecialists": {"method": "GET", "path": "/locations/{location_id}/specialists", "write": False, "query": ("limit", "cursor",)},
    "listPassTemplates": {"method": "GET", "path": "/pass-templates", "write": False, "query": ("limit", "cursor",)},
    "resolveClient": {"method": "POST", "path": "/clients/resolve", "write": True, "query": ()},
    "listCalendar": {"method": "GET", "path": "/locations/{location_id}/calendar", "write": False, "query": ("limit", "cursor", "from", "to",)},
    "listAvailability": {"method": "GET", "path": "/locations/{location_id}/availability", "write": False, "query": ("service_id", "date", "specialist_id",)},
    "getAppointment": {"method": "GET", "path": "/appointments/{id}", "write": False, "query": ()},
    "updateAppointment": {"method": "PATCH", "path": "/appointments/{id}", "write": True, "query": ()},
    "createAppointment": {"method": "POST", "path": "/appointments", "write": True, "query": ()},
    "createVoucher": {"method": "POST", "path": "/vouchers", "write": True, "query": ()},
    "getVoucher": {"method": "GET", "path": "/vouchers/{id}", "write": False, "query": ()},
    "voidVoucher": {"method": "POST", "path": "/vouchers/{id}/void", "write": True, "query": ()},
    "createPass": {"method": "POST", "path": "/passes", "write": True, "query": ()},
    "getPass": {"method": "GET", "path": "/passes/{id}", "write": False, "query": ()},
    "voidPass": {"method": "POST", "path": "/passes/{id}/void", "write": True, "query": ()},
    "getOrder": {"method": "GET", "path": "/orders/{external_order_id}", "write": False, "query": ("shop",)},
}


class Operations:
    def _call(self, operation: str, path: dict, body: dict | None = None, query: dict | None = None,
              idempotency_key: str | None = None) -> "SilkResult":
        raise NotImplementedError

    def list_locations(self, **query: Any) -> "SilkResult":
        """Lista salonów. GET /locations, zakres `read:*`."""
        return self._call("listLocations", {}, query=query)

    def list_services(self, location_id: str, **query: Any) -> "SilkResult":
        """Usługi salonu. GET /locations/{location_id}/services, zakres `read:*`."""
        return self._call("listServices", {"location_id": location_id}, query=query)

    def list_specialists(self, location_id: str, **query: Any) -> "SilkResult":
        """Specjalistki salonu. GET /locations/{location_id}/specialists, zakres `read:*`."""
        return self._call("listSpecialists", {"location_id": location_id}, query=query)

    def list_pass_templates(self, **query: Any) -> "SilkResult":
        """Szablony karnetów. GET /pass-templates, zakres `read:*`."""
        return self._call("listPassTemplates", {}, query=query)

    def resolve_client(self, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Znajdź albo załóż kartę klientki. POST /clients/resolve, zakres `write:commerce`."""
        return self._call("resolveClient", {}, body=body, idempotency_key=idempotency_key)

    def list_calendar(self, location_id: str, **query: Any) -> "SilkResult":
        """Wizyty salonu w oknie dat. GET /locations/{location_id}/calendar, zakres `read:appointments`."""
        return self._call("listCalendar", {"location_id": location_id}, query=query)

    def list_availability(self, location_id: str, **query: Any) -> "SilkResult":
        """Wolne terminy usługi. GET /locations/{location_id}/availability, zakres `read:appointments`."""
        return self._call("listAvailability", {"location_id": location_id}, query=query)

    def get_appointment(self, id: str) -> "SilkResult":
        """Szczegóły wizyty. GET /appointments/{id}, zakres `read:appointments`."""
        return self._call("getAppointment", {"id": id})

    def update_appointment(self, id: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Zmień wizytę. PATCH /appointments/{id}, zakres `write:appointments`."""
        return self._call("updateAppointment", {"id": id}, body=body, idempotency_key=idempotency_key)

    def create_appointment(self, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Zapisz wizytę. POST /appointments, zakres `write:appointments`."""
        return self._call("createAppointment", {}, body=body, idempotency_key=idempotency_key)

    def create_voucher(self, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Wydaj voucher kwotowy. POST /vouchers, zakres `write:commerce`."""
        return self._call("createVoucher", {}, body=body, idempotency_key=idempotency_key)

    def get_voucher(self, id: str) -> "SilkResult":
        """Odczytaj voucher. GET /vouchers/{id}, zakres `read:*`."""
        return self._call("getVoucher", {"id": id})

    def void_voucher(self, id: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Unieważnij voucher (zwrot w sklepie). POST /vouchers/{id}/void, zakres `write:commerce`."""
        return self._call("voidVoucher", {"id": id}, body=body, idempotency_key=idempotency_key)

    def create_pass(self, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Wydaj karnet. POST /passes, zakres `write:commerce`."""
        return self._call("createPass", {}, body=body, idempotency_key=idempotency_key)

    def get_pass(self, id: str) -> "SilkResult":
        """Odczytaj karnet. GET /passes/{id}, zakres `read:*`."""
        return self._call("getPass", {"id": id})

    def void_pass(self, id: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Unieważnij karnet (zwrot w sklepie). POST /passes/{id}/void, zakres `write:commerce`."""
        return self._call("voidPass", {"id": id}, body=body, idempotency_key=idempotency_key)

    def get_order(self, external_order_id: str, **query: Any) -> "SilkResult":
        """Stan zamówienia sklepu w Silku. GET /orders/{external_order_id}, zakres `read:*`."""
        return self._call("getOrder", {"external_order_id": external_order_id}, query=query)
