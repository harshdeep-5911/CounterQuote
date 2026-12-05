import { useQuery } from '@tanstack/react-query';
import { PRICE_BOOK, type PriceBook } from '../../shared/priceBook';
import { getPriceBook } from './api';

/** The shop's saved rates. Shows the defaults for the moment before they load. */
export function usePriceBook(): { book: PriceBook; updatedAt: string | null; isLoading: boolean } {
  const { data, isLoading } = useQuery({ queryKey: ['price-book'], queryFn: getPriceBook, staleTime: 60_000 });
  return { book: data ?? PRICE_BOOK, updatedAt: data?.updatedAt ?? null, isLoading };
}
