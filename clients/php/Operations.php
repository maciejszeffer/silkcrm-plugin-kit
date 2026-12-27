<?php
// WYGENEROWANE przez tools/generate.ts ze spec/openapi.json. Nie edytuj ręcznie.
declare(strict_types=1);

namespace SilkCRM;

trait Operations
{
    /** Jedyne operacje, które klient umie wysłać. */
    private static array $operations = [
        'listLocations' => ['method' => 'GET', 'path' => '/locations', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor']],
        'listServices' => ['method' => 'GET', 'path' => '/locations/{location_id}/services', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor']],
        'listSpecialists' => ['method' => 'GET', 'path' => '/locations/{location_id}/specialists', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor']],
        'listPassTemplates' => ['method' => 'GET', 'path' => '/pass-templates', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor']],
        'resolveClient' => ['method' => 'POST', 'path' => '/clients/resolve', 'write' => true, 'binary' => false, 'query' => []],
        'listCalendar' => ['method' => 'GET', 'path' => '/locations/{location_id}/calendar', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor', 'from', 'to']],
        'listAvailability' => ['method' => 'GET', 'path' => '/locations/{location_id}/availability', 'write' => false, 'binary' => false, 'query' => ['service_id', 'date', 'specialist_id']],
        'getAppointment' => ['method' => 'GET', 'path' => '/appointments/{id}', 'write' => false, 'binary' => false, 'query' => []],
        'updateAppointment' => ['method' => 'PATCH', 'path' => '/appointments/{id}', 'write' => true, 'binary' => false, 'query' => []],
        'createAppointment' => ['method' => 'POST', 'path' => '/appointments', 'write' => true, 'binary' => false, 'query' => []],
        'cancelAppointment' => ['method' => 'POST', 'path' => '/appointments/{id}/cancel', 'write' => true, 'binary' => false, 'query' => []],
        'listManagedServices' => ['method' => 'GET', 'path' => '/services', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor', 'location_id', 'include_archived']],
        'createService' => ['method' => 'POST', 'path' => '/services', 'write' => true, 'binary' => false, 'query' => []],
        'getManagedService' => ['method' => 'GET', 'path' => '/services/{id}', 'write' => false, 'binary' => false, 'query' => []],
        'updateService' => ['method' => 'PATCH', 'path' => '/services/{id}', 'write' => true, 'binary' => false, 'query' => []],
        'listSchedules' => ['method' => 'GET', 'path' => '/locations/{location_id}/schedules', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor', 'from', 'to']],
        'updateWeeklySchedule' => ['method' => 'PUT', 'path' => '/specialists/{id}/schedule', 'write' => true, 'binary' => false, 'query' => []],
        'updateScheduleDay' => ['method' => 'PUT', 'path' => '/specialists/{id}/schedule/overrides/{date}', 'write' => true, 'binary' => false, 'query' => []],
        'createTimeOff' => ['method' => 'POST', 'path' => '/specialists/{id}/time-off', 'write' => true, 'binary' => false, 'query' => []],
        'updateTimeOff' => ['method' => 'PATCH', 'path' => '/specialists/{id}/time-off/{time_off_id}', 'write' => true, 'binary' => false, 'query' => []],
        'createVoucher' => ['method' => 'POST', 'path' => '/vouchers', 'write' => true, 'binary' => false, 'query' => []],
        'getVoucher' => ['method' => 'GET', 'path' => '/vouchers/{id}', 'write' => false, 'binary' => false, 'query' => []],
        'voidVoucher' => ['method' => 'POST', 'path' => '/vouchers/{id}/void', 'write' => true, 'binary' => false, 'query' => []],
        'createPass' => ['method' => 'POST', 'path' => '/passes', 'write' => true, 'binary' => false, 'query' => []],
        'getPass' => ['method' => 'GET', 'path' => '/passes/{id}', 'write' => false, 'binary' => false, 'query' => []],
        'voidPass' => ['method' => 'POST', 'path' => '/passes/{id}/void', 'write' => true, 'binary' => false, 'query' => []],
        'getOrder' => ['method' => 'GET', 'path' => '/orders/{external_order_id}', 'write' => false, 'binary' => false, 'query' => ['shop']],
        'getBillingSubscription' => ['method' => 'GET', 'path' => '/billing/subscription', 'write' => false, 'binary' => false, 'query' => []],
        'listBillingCharges' => ['method' => 'GET', 'path' => '/billing/charges', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor']],
        'listBillingInvoices' => ['method' => 'GET', 'path' => '/billing/invoices', 'write' => false, 'binary' => false, 'query' => ['limit', 'cursor']],
        'getBillingInvoicePdf' => ['method' => 'GET', 'path' => '/billing/invoices/{id}/pdf', 'write' => false, 'binary' => true, 'query' => []],
    ];

    abstract protected function call(string $operation, array $path, ?array $body = null, array $query = [], ?string $idempotencyKey = null): SilkResult;

    /** Lista salonów. GET /locations, zakres `read:*`. */
    public function listLocations(array $query = []): SilkResult
    {
        return $this->call('listLocations', [], null, $query);
    }

    /** Usługi salonu. GET /locations/{location_id}/services, zakres `read:*`. */
    public function listServices(string $locationId, array $query = []): SilkResult
    {
        return $this->call('listServices', ['location_id' => $locationId], null, $query);
    }

    /** Specjalistki salonu. GET /locations/{location_id}/specialists, zakres `read:*`. */
    public function listSpecialists(string $locationId, array $query = []): SilkResult
    {
        return $this->call('listSpecialists', ['location_id' => $locationId], null, $query);
    }

    /** Szablony karnetów. GET /pass-templates, zakres `read:*`. */
    public function listPassTemplates(array $query = []): SilkResult
    {
        return $this->call('listPassTemplates', [], null, $query);
    }

    /** Znajdź albo załóż kartę klientki. POST /clients/resolve, zakres `write:commerce`. */
    public function resolveClient(array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('resolveClient', [], $body, [], $idempotencyKey);
    }

    /** Wizyty salonu w oknie dat. GET /locations/{location_id}/calendar, zakres `read:appointments`. */
    public function listCalendar(string $locationId, array $query = []): SilkResult
    {
        return $this->call('listCalendar', ['location_id' => $locationId], null, $query);
    }

    /** Wolne terminy usługi. GET /locations/{location_id}/availability, zakres `read:appointments`. */
    public function listAvailability(string $locationId, array $query = []): SilkResult
    {
        return $this->call('listAvailability', ['location_id' => $locationId], null, $query);
    }

    /** Szczegóły wizyty. GET /appointments/{id}, zakres `read:appointments`. */
    public function getAppointment(string $id): SilkResult
    {
        return $this->call('getAppointment', ['id' => $id]);
    }

    /** Zmień wizytę. PATCH /appointments/{id}, zakres `write:appointments`. */
    public function updateAppointment(string $id, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('updateAppointment', ['id' => $id], $body, [], $idempotencyKey);
    }

    /** Zapisz wizytę. POST /appointments, zakres `write:appointments`. */
    public function createAppointment(array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('createAppointment', [], $body, [], $idempotencyKey);
    }

    /** Odwołaj wizytę. POST /appointments/{id}/cancel, zakres `write:appointments`. */
    public function cancelAppointment(string $id, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('cancelAppointment', ['id' => $id], $body, [], $idempotencyKey);
    }

    /** Usługi salonów. GET /services, zakres `read:services`. */
    public function listManagedServices(array $query = []): SilkResult
    {
        return $this->call('listManagedServices', [], null, $query);
    }

    /** Dodaj usługę. POST /services, zakres `write:services`. */
    public function createService(array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('createService', [], $body, [], $idempotencyKey);
    }

    /** Szczegóły usługi. GET /services/{id}, zakres `read:services`. */
    public function getManagedService(string $id): SilkResult
    {
        return $this->call('getManagedService', ['id' => $id]);
    }

    /** Zmień usługę. PATCH /services/{id}, zakres `write:services`. */
    public function updateService(string $id, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('updateService', ['id' => $id], $body, [], $idempotencyKey);
    }

    /** Grafiki salonu. GET /locations/{location_id}/schedules, zakres `read:schedules`. */
    public function listSchedules(string $locationId, array $query = []): SilkResult
    {
        return $this->call('listSchedules', ['location_id' => $locationId], null, $query);
    }

    /** Ustaw grafik tygodniowy. PUT /specialists/{id}/schedule, zakres `write:schedules`. */
    public function updateWeeklySchedule(string $id, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('updateWeeklySchedule', ['id' => $id], $body, [], $idempotencyKey);
    }

    /** Ustaw godziny jednego dnia. PUT /specialists/{id}/schedule/overrides/{date}, zakres `write:schedules`. */
    public function updateScheduleDay(string $id, string $date, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('updateScheduleDay', ['id' => $id, 'date' => $date], $body, [], $idempotencyKey);
    }

    /** Dodaj nieobecność. POST /specialists/{id}/time-off, zakres `write:schedules`. */
    public function createTimeOff(string $id, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('createTimeOff', ['id' => $id], $body, [], $idempotencyKey);
    }

    /** Zmień godziny niedostępności. PATCH /specialists/{id}/time-off/{time_off_id}, zakres `write:schedules`. */
    public function updateTimeOff(string $id, string $timeOffId, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('updateTimeOff', ['id' => $id, 'time_off_id' => $timeOffId], $body, [], $idempotencyKey);
    }

    /** Wydaj voucher kwotowy. POST /vouchers, zakres `write:commerce`. */
    public function createVoucher(array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('createVoucher', [], $body, [], $idempotencyKey);
    }

    /** Odczytaj voucher. GET /vouchers/{id}, zakres `read:*`. */
    public function getVoucher(string $id): SilkResult
    {
        return $this->call('getVoucher', ['id' => $id]);
    }

    /** Unieważnij voucher (zwrot w sklepie). POST /vouchers/{id}/void, zakres `write:commerce`. */
    public function voidVoucher(string $id, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('voidVoucher', ['id' => $id], $body, [], $idempotencyKey);
    }

    /** Wydaj karnet. POST /passes, zakres `write:commerce`. */
    public function createPass(array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('createPass', [], $body, [], $idempotencyKey);
    }

    /** Odczytaj karnet. GET /passes/{id}, zakres `read:*`. */
    public function getPass(string $id): SilkResult
    {
        return $this->call('getPass', ['id' => $id]);
    }

    /** Unieważnij karnet (zwrot w sklepie). POST /passes/{id}/void, zakres `write:commerce`. */
    public function voidPass(string $id, array $body, string $idempotencyKey): SilkResult
    {
        return $this->call('voidPass', ['id' => $id], $body, [], $idempotencyKey);
    }

    /** Stan zamówienia sklepu w Silku. GET /orders/{external_order_id}, zakres `read:*`. */
    public function getOrder(string $externalOrderId, array $query = []): SilkResult
    {
        return $this->call('getOrder', ['external_order_id' => $externalOrderId], null, $query);
    }

    /** Abonament salonu. GET /billing/subscription, zakres `read:billing`. */
    public function getBillingSubscription(): SilkResult
    {
        return $this->call('getBillingSubscription', []);
    }

    /** Płatności za abonament. GET /billing/charges, zakres `read:billing`. */
    public function listBillingCharges(array $query = []): SilkResult
    {
        return $this->call('listBillingCharges', [], null, $query);
    }

    /** Faktury VAT. GET /billing/invoices, zakres `read:billing`. */
    public function listBillingInvoices(array $query = []): SilkResult
    {
        return $this->call('listBillingInvoices', [], null, $query);
    }

    /** Plik PDF faktury. GET /billing/invoices/{id}/pdf, zakres `read:billing`. Wynik to bajty pliku PDF. */
    public function getBillingInvoicePdf(string $id): SilkResult
    {
        return $this->call('getBillingInvoicePdf', ['id' => $id]);
    }
}
