import BigNumber from 'bignumber.js';
import React from 'react';

import type { Transaction } from 'types/api/transaction';

import * as DetailedInfo from 'ui/shared/DetailedInfo/DetailedInfo';
import DetailedInfoNativeCoinValue from 'ui/shared/DetailedInfo/DetailedInfoNativeCoinValue';
import TxFeeRefundBadge from 'ui/shared/tx/TxFeeRefundBadge';

interface Props {
  data: Transaction;
}

const TxDetailsFeeRefund = ({ data }: Props) => {
  const refund = BigNumber(data.fee_refund || 0);

  if (!refund.gt(0)) {
    return null;
  }

  const grossFee = BigNumber(data.fee.value || 0);
  const netFee = BigNumber.max(grossFee.minus(refund), 0).toString();

  return (
    <>
      <DetailedInfo.ItemLabel hint="Whether this transaction's fee was fully or partially covered by the sender's Payback quota">
        Feeless status
      </DetailedInfo.ItemLabel>
      <DetailedInfo.ItemValue>
        <TxFeeRefundBadge tx={ data }/>
      </DetailedInfo.ItemValue>

      <DetailedInfo.ItemLabel hint="Gas fee returned to the sender from Payback quota">
        Gas fee refund
      </DetailedInfo.ItemLabel>
      <DetailedInfoNativeCoinValue
        amount={ refund.toString() }
        exchangeRate={ data.exchange_rate }
      />

      <DetailedInfo.ItemLabel hint="Transaction fee after the Payback refund">
        Net transaction fee
      </DetailedInfo.ItemLabel>
      <DetailedInfoNativeCoinValue
        amount={ netFee }
        exchangeRate={ data.exchange_rate }
      />
    </>
  );
};

export default React.memo(TxDetailsFeeRefund);
