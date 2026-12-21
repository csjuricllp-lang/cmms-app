import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export const CURRENCY_SYMBOLS: Record<string, string> = {
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
    CAD: '$',
    AUD: '$',
    JPY: '¥',
    AED: 'د.إ',
};

/**
 * Reads the tenant default currency from localStorage cache synchronously
 */
export const getTenantCurrency = (): string => {
    try {
        const orgStr = localStorage.getItem('organization');
        if (orgStr) {
            const org = JSON.parse(orgStr);
            if (org && org.defaultCurrency && org.defaultCurrency !== 'USD') return org.defaultCurrency;
        }

        const userStr = localStorage.getItem('user');
        if (userStr) {
            const user = JSON.parse(userStr);
            const userOrgCurr = user?.organizations?.[0]?.organization?.defaultCurrency || user?.organizations?.[0]?.defaultCurrency;
            if (userOrgCurr && userOrgCurr !== 'USD') return userOrgCurr;
        }
    } catch (e) {
        console.error('Error reading tenant currency from localStorage', e);
    }
    return 'INR';
};

/** Currencies a customer can be billed in. */
export const CUSTOMER_CURRENCIES: Array<[string, string]> = [
    ['INR', 'Indian Rupee'],
    ['USD', 'US Dollar'],
    ['EUR', 'Euro'],
    ['GBP', 'British Pound'],
    ['AED', 'UAE Dirham'],
    ['JPY', 'Japanese Yen'],
    ['CAD', 'Canadian Dollar'],
    ['AUD', 'Australian Dollar'],
];

/**
 * A customer's currency code. Saved as a code ("INR"); older records hold the
 * old label ("USD - United States Dollar - $"). Unset means the company's own.
 */
export const customerCurrencyCode = (stored?: string | null): string => {
    const code = (stored || '').trim().slice(0, 3).toUpperCase();
    return CURRENCY_SYMBOLS[code] ? code : getTenantCurrency();
};

/**
 * Returns symbol for given currency code or tenant default
 */
export const getCurrencySymbol = (code?: string): string => {
    const target = (code || getTenantCurrency()).toUpperCase();
    return CURRENCY_SYMBOLS[target] || '₹';
};

/**
 * Formats a monetary amount using the tenant currency or an explicitly passed currency code
 */
export const formatCurrency = (
    amount: number | string | null | undefined,
    overrideCurrency?: string,
    options?: { showCents?: boolean }
): string => {
    if (amount === null || amount === undefined || amount === '') {
        const sym = getCurrencySymbol(overrideCurrency);
        return options?.showCents === false ? `${sym}0` : `${sym}0.00`;
    }

    const num = Number(amount);
    if (isNaN(num)) {
        const sym = getCurrencySymbol(overrideCurrency);
        return options?.showCents === false ? `${sym}0` : `${sym}0.00`;
    }

    const curr = (overrideCurrency || getTenantCurrency()).toUpperCase();
    const symbol = getCurrencySymbol(curr);
    const fractionDigits = options?.showCents === false ? 0 : 2;

    const locale = curr === 'INR' ? 'en-IN' : 'en-US';
    const formattedNum = num.toLocaleString(locale, {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
    });

    return `${symbol}${formattedNum}`;
};

/**
 * React hook that dynamically provides reactive currency code, symbol, and formatCurrency
 */
export const useCurrency = () => {
    const { data: profile } = useQuery({
        queryKey: ['company-profile'],
        queryFn: async () => {
            const res = await api.get('/settings/company/profile');
            return res.data;
        },
        staleTime: 5 * 60 * 1000,
        initialData: () => ({ defaultCurrency: getTenantCurrency() }),
    });

    const currency = (profile?.defaultCurrency || getTenantCurrency()).toUpperCase();
    const symbol = getCurrencySymbol(currency);

    const format = (amount: number | string | null | undefined, overrideCurrency?: string, options?: { showCents?: boolean }) => {
        return formatCurrency(amount, overrideCurrency || currency, options);
    };

    return {
        currency,
        symbol,
        formatCurrency: format,
    };
};
