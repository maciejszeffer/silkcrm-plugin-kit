<?php
declare(strict_types=1);

use SilkCRM\SilkApiException;
use SilkCRM\SilkClientException;

defined('ABSPATH') || exit;

/** Pola w karcie produktu: co wydać i z którego szablonu karnetu. */
final class SilkCRM_Product_Fields
{
    private const CACHE = 'silkcrm_pass_templates';
    private const MAX_PAGES = 10;

    public static function render(): void
    {
        global $product_object;
        $saved = $product_object ? (string) $product_object->get_meta(SilkCRM_Order_Sync::TEMPLATE_META) : '';
        echo '<div class="options_group">';
        woocommerce_wp_select([
            'id' => SilkCRM_Order_Sync::TYPE_META,
            'label' => 'SilkCRM: po opłaceniu',
            'options' => ['' => 'Nic nie wydawaj', 'voucher' => 'Wydaj voucher', 'pass' => 'Wydaj karnet'],
            'description' => 'Wartość vouchera = cena sztuki w chwili zakupu, przed kuponem. Warianty korzystają z tego samego ustawienia.',
            'desc_tip' => true,
        ]);
        [$options, $problem] = self::template_options($saved);
        woocommerce_wp_select([
            'id' => SilkCRM_Order_Sync::TEMPLATE_META,
            'label' => 'SilkCRM: szablon karnetu',
            'options' => ['' => 'Wybierz szablon'] + $options,
            'description' => $problem ?? 'Tylko dla karnetu. Cena produktu nie może być wyższa niż cena szablonu.',
        ]);
        echo '</div>';
    }

    /** WooCommerce sprawdził już nonce i uprawnienia tego formularza. */
    public static function save(WC_Product $product): void
    {
        $posted = static fn (string $name): string => isset($_POST[$name]) ? sanitize_text_field(wp_unslash($_POST[$name])) : '';
        $type = $posted(SilkCRM_Order_Sync::TYPE_META);
        $product->update_meta_data(SilkCRM_Order_Sync::TYPE_META, in_array($type, ['voucher', 'pass'], true) ? $type : '');
        $product->update_meta_data(SilkCRM_Order_Sync::TEMPLATE_META, $posted(SilkCRM_Order_Sync::TEMPLATE_META));
        if ($type === 'pass' && $posted(SilkCRM_Order_Sync::TEMPLATE_META) === '') {
            WC_Admin_Meta_Boxes::add_error('SilkCRM: wybierz szablon karnetu. Bez niego karnet nie zostanie wydany.');
        }
    }

    /**
     * Niedostępny Silk nie może wyczyścić zapisanego wyboru ani zablokować edycji produktu.
     *
     * @return array{0: array<string, string>, 1: ?string}
     */
    public static function template_options(string $saved): array
    {
        $problem = null;
        $options = get_transient(self::CACHE);
        if (!is_array($options)) {
            try {
                $options = self::fetch_templates();
                set_transient(self::CACHE, $options, 5 * MINUTE_IN_SECONDS);
                if ($options === []) {
                    $problem = 'Salon nie ma w Silku szablonu karnetu dopuszczonego do sprzedaży poza kasą.';
                }
            } catch (SilkApiException | SilkClientException $error) {
                $options = [];
                $problem = $error->errorCode === 'config_missing_credentials'
                    ? 'Lista pojawi się po wpisaniu SILK_API_KEY i SILK_SIGNING_SECRET w wp-config.php.'
                    : "Nie udało się pobrać szablonów z Silka ({$error->errorCode}).";
            }
        }
        if ($saved !== '' && !isset($options[$saved])) {
            $options[$saved] = $problem === null ? 'Zapisany szablon: salon już go nie sprzedaje' : 'Zapisany szablon';
        }
        return [$options, $problem];
    }

    /** @return array<string, string> */
    private static function fetch_templates(): array
    {
        $silk = SilkCRM_Order_Sync::client(maxAttempts: 1, timeout: 8.0);
        $options = [];
        $cursor = null;
        for ($page = 0; $page < self::MAX_PAGES; $page++) {
            $result = $silk->listPassTemplates(['limit' => 100, 'cursor' => $cursor])->data;
            foreach ($result['data'] as $template) {
                if ($template['sellable']) {
                    $options[$template['id']] = sprintf('%s (%d wejść, %s zł)', $template['name'], $template['uses_total'], wc_format_decimal($template['price_cents'] / 100, 2));
                }
            }
            $cursor = $result['next_cursor'];
            if ($cursor === null) {
                break;
            }
        }
        return $options;
    }
}
