<?php
/**
 * Plugin Name: Vouchery SilkCRM
 * Description: Wydaje voucher w SilkCRM po opłaceniu zamówienia WooCommerce.
 * Version: 0.1.0
 * Requires PHP: 8.1
 * Requires Plugins: woocommerce
 * License: MIT
 */
declare(strict_types=1);

defined('ABSPATH') || exit;

require_once __DIR__ . '/silkcrm/silkcrm.php';
require_once __DIR__ . '/includes/class-voucher-sync.php';

/** Praca w kolejce WooCommerce, nie w trakcie płatności: wolne API nie może zatrzymać zamówienia. */
$silkcrm_enqueue = static function (string $hook): callable {
    return static function ($order_id) use ($hook): void {
        as_enqueue_async_action($hook, [(int) $order_id, 1], 'silkcrm', true);
    };
};
// Nie „processing”: płatność za pobraniem wchodzi w ten stan, zanim klientka zapłaci.
add_action('woocommerce_payment_complete', $silkcrm_enqueue('silkcrm_issue_vouchers'));
add_action('woocommerce_order_status_completed', $silkcrm_enqueue('silkcrm_issue_vouchers'));
foreach (['woocommerce_order_fully_refunded', 'woocommerce_order_status_cancelled', 'woocommerce_order_status_failed'] as $silkcrm_hook) {
    add_action($silkcrm_hook, $silkcrm_enqueue('silkcrm_void_vouchers'));
}
add_action('woocommerce_order_partially_refunded', static function ($order_id): void {
    $order = wc_get_order($order_id);
    if ($order && SilkCRM_Voucher_Sync::has_vouchers($order)) {
        $order->add_order_note('SilkCRM: zwrot częściowy. Sprawdź, czy voucher trzeba unieważnić ręcznie w salonie.');
    }
});
add_action('silkcrm_issue_vouchers', [SilkCRM_Voucher_Sync::class, 'run_issue'], 10, 2);
add_action('silkcrm_void_vouchers', [SilkCRM_Voucher_Sync::class, 'run_void'], 10, 2);

add_action('woocommerce_product_options_general_product_data', static function (): void {
    woocommerce_wp_checkbox([
        'id' => SilkCRM_Voucher_Sync::PRODUCT_FLAG,
        'label' => 'Voucher SilkCRM',
        'description' => 'Po opłaceniu zamówienia wydaj w SilkCRM voucher o wartości ceny produktu.',
    ]);
});
add_action('woocommerce_admin_process_product_object', static function ($product): void {
    // WooCommerce sprawdził już nonce i uprawnienia tego formularza.
    $product->update_meta_data(SilkCRM_Voucher_Sync::PRODUCT_FLAG, isset($_POST[SilkCRM_Voucher_Sync::PRODUCT_FLAG]) ? 'yes' : 'no');
});
