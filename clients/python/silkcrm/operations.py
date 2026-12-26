# WYGENEROWANE przez tools/generate.ts ze spec/openapi.json. Nie edytuj ręcznie.
from __future__ import annotations

from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from .client import SilkResult

# Jedyne operacje, które klient umie wysłać.
OPERATIONS: dict = {
    "listLocations": {"method": "GET", "path": "/locations", "write": False, "binary": False, "query": ("limit", "cursor",)},
    "listServices": {"method": "GET", "path": "/locations/{location_id}/services", "write": False, "binary": False, "query": ("limit", "cursor",)},
    "listSpecialists": {"method": "GET", "path": "/locations/{location_id}/specialists", "write": False, "binary": False, "query": ("limit", "cursor",)},
    "listPassTemplates": {"method": "GET", "path": "/pass-templates", "write": False, "binary": False, "query": ("limit", "cursor",)},
    "resolveClient": {"method": "POST", "path": "/clients/resolve", "write": True, "binary": False, "query": ()},
    "listCalendar": {"method": "GET", "path": "/locations/{location_id}/calendar", "write": False, "binary": False, "query": ("limit", "cursor", "from", "to",)},
    "listAvailability": {"method": "GET", "path": "/locations/{location_id}/availability", "write": False, "binary": False, "query": ("service_id", "date", "specialist_id",)},
    "getAppointment": {"method": "GET", "path": "/appointments/{id}", "write": False, "binary": False, "query": ()},
    "updateAppointment": {"method": "PATCH", "path": "/appointments/{id}", "write": True, "binary": False, "query": ()},
    "createAppointment": {"method": "POST", "path": "/appointments", "write": True, "binary": False, "query": ()},
    "cancelAppointment": {"method": "POST", "path": "/appointments/{id}/cancel", "write": True, "binary": False, "query": ()},
    "listManagedServices": {"method": "GET", "path": "/services", "write": False, "binary": False, "query": ("limit", "cursor", "location_id", "include_archived",)},
    "createService": {"method": "POST", "path": "/services", "write": True, "binary": False, "query": ()},
    "getManagedService": {"method": "GET", "path": "/services/{id}", "write": False, "binary": False, "query": ()},
    "updateService": {"method": "PATCH", "path": "/services/{id}", "write": True, "binary": False, "query": ()},
    "listSchedules": {"method": "GET", "path": "/locations/{location_id}/schedules", "write": False, "binary": False, "query": ("limit", "cursor", "from", "to",)},
    "updateWeeklySchedule": {"method": "PUT", "path": "/specialists/{id}/schedule", "write": True, "binary": False, "query": ()},
    "updateScheduleDay": {"method": "PUT", "path": "/specialists/{id}/schedule/overrides/{date}", "write": True, "binary": False, "query": ()},
    "createTimeOff": {"method": "POST", "path": "/specialists/{id}/time-off", "write": True, "binary": False, "query": ()},
    "updateTimeOff": {"method": "PATCH", "path": "/specialists/{id}/time-off/{time_off_id}", "write": True, "binary": False, "query": ()},
    "createVoucher": {"method": "POST", "path": "/vouchers", "write": True, "binary": False, "query": ()},
    "getVoucher": {"method": "GET", "path": "/vouchers/{id}", "write": False, "binary": False, "query": ()},
    "voidVoucher": {"method": "POST", "path": "/vouchers/{id}/void", "write": True, "binary": False, "query": ()},
    "createPass": {"method": "POST", "path": "/passes", "write": True, "binary": False, "query": ()},
    "getPass": {"method": "GET", "path": "/passes/{id}", "write": False, "binary": False, "query": ()},
    "voidPass": {"method": "POST", "path": "/passes/{id}/void", "write": True, "binary": False, "query": ()},
    "getOrder": {"method": "GET", "path": "/orders/{external_order_id}", "write": False, "binary": False, "query": ("shop",)},
    "getBillingSubscription": {"method": "GET", "path": "/billing/subscription", "write": False, "binary": False, "query": ()},
    "listBillingCharges": {"method": "GET", "path": "/billing/charges", "write": False, "binary": False, "query": ("limit", "cursor",)},
    "listBillingInvoices": {"method": "GET", "path": "/billing/invoices", "write": False, "binary": False, "query": ("limit", "cursor",)},
    "getBillingInvoicePdf": {"method": "GET", "path": "/billing/invoices/{id}/pdf", "write": False, "binary": True, "query": ()},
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

    def cancel_appointment(self, id: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Odwołaj wizytę. POST /appointments/{id}/cancel, zakres `write:appointments`."""
        return self._call("cancelAppointment", {"id": id}, body=body, idempotency_key=idempotency_key)

    def list_managed_services(self, **query: Any) -> "SilkResult":
        """Usługi salonów. GET /services, zakres `read:services`."""
        return self._call("listManagedServices", {}, query=query)

    def create_service(self, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Dodaj usługę. POST /services, zakres `write:services`."""
        return self._call("createService", {}, body=body, idempotency_key=idempotency_key)

    def get_managed_service(self, id: str) -> "SilkResult":
        """Szczegóły usługi. GET /services/{id}, zakres `read:services`."""
        return self._call("getManagedService", {"id": id})

    def update_service(self, id: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Zmień usługę. PATCH /services/{id}, zakres `write:services`."""
        return self._call("updateService", {"id": id}, body=body, idempotency_key=idempotency_key)

    def list_schedules(self, location_id: str, **query: Any) -> "SilkResult":
        """Grafiki salonu. GET /locations/{location_id}/schedules, zakres `read:schedules`."""
        return self._call("listSchedules", {"location_id": location_id}, query=query)

    def update_weekly_schedule(self, id: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Ustaw grafik tygodniowy. PUT /specialists/{id}/schedule, zakres `write:schedules`."""
        return self._call("updateWeeklySchedule", {"id": id}, body=body, idempotency_key=idempotency_key)

    def update_schedule_day(self, id: str, date: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Ustaw godziny jednego dnia. PUT /specialists/{id}/schedule/overrides/{date}, zakres `write:schedules`."""
        return self._call("updateScheduleDay", {"id": id, "date": date}, body=body, idempotency_key=idempotency_key)

    def create_time_off(self, id: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Dodaj nieobecność. POST /specialists/{id}/time-off, zakres `write:schedules`."""
        return self._call("createTimeOff", {"id": id}, body=body, idempotency_key=idempotency_key)

    def update_time_off(self, id: str, time_off_id: str, body: dict, *, idempotency_key: str) -> "SilkResult":
        """Zmień godziny niedostępności. PATCH /specialists/{id}/time-off/{time_off_id}, zakres `write:schedules`."""
        return self._call("updateTimeOff", {"id": id, "time_off_id": time_off_id}, body=body, idempotency_key=idempotency_key)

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

    def get_billing_subscription(self) -> "SilkResult":
        """Abonament salonu. GET /billing/subscription, zakres `read:billing`."""
        return self._call("getBillingSubscription", {})

    def list_billing_charges(self, **query: Any) -> "SilkResult":
        """Płatności za abonament. GET /billing/charges, zakres `read:billing`."""
        return self._call("listBillingCharges", {}, query=query)

    def list_billing_invoices(self, **query: Any) -> "SilkResult":
        """Faktury VAT. GET /billing/invoices, zakres `read:billing`."""
        return self._call("listBillingInvoices", {}, query=query)

    def get_billing_invoice_pdf(self, id: str) -> "SilkResult":
        """Plik PDF faktury. GET /billing/invoices/{id}/pdf, zakres `read:billing`. Wynik to bajty pliku PDF."""
        return self._call("getBillingInvoicePdf", {"id": id})
