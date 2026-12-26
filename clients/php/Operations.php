<?php
// WYGENEROWANE przez tools/generate.ts ze spec/openapi.json. Nie edytuj ręcznie.
declare(strict_types=1);

namespace SilkCRM;

trait Operations
{
    /** Jedyne operacje, które klient umie wysłać. */
    private static array $operations = [
        'listLocations' => ['method' => 'GET', 'path' => '/locations', 'write' => false, 'query' => ['limit', 'cursor']],
        'listServices' => ['method' => 'GET', 'path' => '/locations/{location_id}/services', 'write' => false, 'query' => ['limit', 'cursor']],
        'listSpecialists' => ['method' => 'GET', 'path' => '/locations/{location_id}/specialists', 'write' => false, 'query' => ['limit', 'cursor']],
        'listPassTemplates' => ['method' => 'GET', 'path' => '/pass-templates', 'write' => false, 'query' => ['limit', 'cursor']],
        'resolveClient' => ['method' => 'POST', 'path' => '/clients/resolve', 'write' => true, 'query' => []],
        'listCalendar' => ['method' => 'GET', 'path' => '/locations/{location_id}/calendar', 'write' => false, 'query' => ['limit', 'cursor', 'from', 'to']],
        'listAvailability' => ['method' => 'GET', 'path' => '/locations/{location_id}/availability', 'write' => false, 'query' => ['service_id', 'date', 'specialist_id']],
        'getAppointment' => ['method' => 'GET', 'path' => '/appointments/{id}', 'write' => false, 'query' => []],
        'updateAppointment' => ['method' => 'PATCH', 'path' => '/appointments/{id}', 'write' => true, 'query' => []],
        'createAppointment' => ['method' => 'POST', 'path' => '/appointments', 'write' => true, 'query' => []],
        'createVoucher' => ['method' => 'POST', 'path' => '/vouchers', 'write' => true, 'query' => []],
        'getVoucher' => ['method' => 'GET', 'path' => '/vouchers/{id}', 'write' => false, 'query' => []],
        'voidVoucher' => ['method' => 'POST', 'path' => '/vouchers/{id}/void', 'write' => true, 'query' => []],
        'createPass' => ['method' => 'POST', 'path' => '/passes', 'write' => true, 'query' => []],
        'getPass' => ['method' => 'GET', 'path' => '/passes/{id}', 'write' => false, 'query' => []],
        'voidPass' => ['method' => 'POST', 'path' => '/passes/{id}/void', 'write' => true, 'query' => []],
        'getOrder' => ['method' => 'GET', 'path' => '/orders/{external_order_id}', 'write' => false, 'query' => ['shop']],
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
}
