<?php
/**
 * Plugin Name: SilkCRM: vouchery i karnety
 * Description: Po opłaceniu zamówienia wydaje w SilkCRM voucher albo karnet z wybranego szablonu.
 * Version: 0.1.0
 * Requires PHP: 8.1
 * Requires Plugins: woocommerce
 * WC tested up to: 11.3
 * License: MIT
 */
declare(strict_types=1);

defined('ABSPATH') || exit;

require_once __DIR__ . '/silkcrm/silkcrm.php';
require_once __DIR__ . '/includes/class-order-sync.php';
require_once __DIR__ . '/includes/class-product-fields.php';

add_action('before_woocommerce_init', static function (): void {
    if (class_exists(\Automattic\WooCommerce\Utilities\FeaturesUtil::class)) {
        \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility('custom_order_tables', __FILE__, true);
    }
});

/**
 * Praca w kolejce WooCommerce, nie w trakcie płatności: wolne API nie może zatrzymać zamówienia.
 * Bez flagi `unique`: w WooCommerce 10 i starszych porównuje ona nazwę zadania, a nie zamówienie,
 * więc drugie zamówienie w kolejce przepadłoby. Powtórzone zadanie niczego nie wydaje drugi raz (klucz idempotencji).
 */
$silkcrm_enqueue = static function (string $hook): callable {
    return static function ($order_id) use ($hook): void {
        $order = wc_get_order($order_id);
        if ($order instanceof WC_Order && SilkCRM_Order_Sync::concerns($order)) {
            as_enqueue_async_action($hook, [$order->get_id(), 1], 'silkcrm');
        }
    };
};
add_action('woocommerce_order_status_processing', $silkcrm_enqueue('silkcrm_issue'));
add_action('woocommerce_order_status_completed', $silkcrm_enqueue('silkcrm_issue'));
foreach (['woocommerce_order_fully_refunded', 'woocommerce_order_status_cancelled', 'woocommerce_order_status_failed'] as $silkcrm_hook) {
    add_action($silkcrm_hook, $silkcrm_enqueue('silkcrm_void'));
}
add_action('silkcrm_issue', [SilkCRM_Order_Sync::class, 'run_issue'], 10, 2);
add_action('silkcrm_void', [SilkCRM_Order_Sync::class, 'run_void'], 10, 2);

/** Częściowy zwrot rozstrzyga człowiek: wtyczka nie wie, za co oddano pieniądze. */
add_action('woocommerce_order_partially_refunded', static function ($order_id): void {
    $order = wc_get_order($order_id);
    if ($order instanceof WC_Order && SilkCRM_Order_Sync::concerns($order)) {
        $order->add_order_note('SilkCRM: zwrot częściowy. Sprawdź, czy voucher albo karnet trzeba unieważnić ręcznie w salonie.');
    }
});

/** Ręczne powtórzenie po usunięciu przyczyny błędu albo po włączeniu prawdziwych zapisów. */
add_filter('woocommerce_order_actions', static function (array $actions): array {
    return $actions + ['silkcrm_issue_again' => 'SilkCRM: wydaj brakujące vouchery i karnety'];
});
add_action('woocommerce_order_action_silkcrm_issue_again', static function (WC_Order $order) use ($silkcrm_enqueue): void {
    $silkcrm_enqueue('silkcrm_issue')($order->get_id());
});

add_action('woocommerce_product_options_general_product_data', [SilkCRM_Product_Fields::class, 'render']);
add_action('woocommerce_admin_process_product_object', [SilkCRM_Product_Fields::class, 'save']);
