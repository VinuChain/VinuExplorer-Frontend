import type { SearchResultTx } from 'types/api/search';

export default function getSearchResultTxHash(tx: Pick<SearchResultTx, 'transaction_hash' | 'tx_hash'>) {
  return tx.transaction_hash || tx.tx_hash || '';
}
