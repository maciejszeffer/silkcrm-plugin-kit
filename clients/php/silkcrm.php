<?php
declare(strict_types=1);

foreach (['Errors', 'Signing', 'Operations', 'Client', 'Webhook'] as $silkcrmFile) {
    require_once __DIR__ . "/{$silkcrmFile}.php";
}
unset($silkcrmFile);
