import { chakra } from '@chakra-ui/react';
import BigNumber from 'bignumber.js';
import React from 'react';

import config from 'configs/app';
import getNetworkUtilizationParams from 'lib/networks/getNetworkUtilizationParams';
import { Tooltip } from 'toolkit/chakra/tooltip';

import GasUsedToTargetRatio from '../GasUsedToTargetRatio';
import TextSeparator from '../TextSeparator';
import Utilization from '../Utilization/Utilization';

const rollupFeature = config.features.rollup;

interface Props {
  className?: string;
  gasUsed?: string;
  gasLimit: string;
  gasTarget?: number;
  isLoading?: boolean;
}

const BlockGasUsed = ({ className, gasUsed, gasLimit, gasTarget, isLoading }: Props) => {
  const hasGasUtilization =
    gasUsed && gasUsed !== '0' &&
    (!rollupFeature.isEnabled || rollupFeature.type === 'optimistic' || rollupFeature.type === 'shibarium');

  if (!hasGasUtilization) {
    return null;
  }

  const utilization = BigNumber(gasUsed).dividedBy(BigNumber(gasLimit)).toNumber();

  // VinuChain's gas limit is 2^48-1, so a typical block uses almost none of it and
  // its gas target is a flat -100%. That describes the limit, not the block, so
  // the target is shown only when usage is measurable against the limit.
  const hasMeaningfulTarget = getNetworkUtilizationParams(utilization * 100).isMeasurable;

  return (
    <>
      <Tooltip content="Gas Used %" disabled={ isLoading }>
        <Utilization
          colorScheme="gray"
          value={ utilization }
          isLoading={ isLoading }
          className={ className }
        />
      </Tooltip>
      { gasTarget && hasMeaningfulTarget && (
        <>
          <TextSeparator/>
          <GasUsedToTargetRatio value={ gasTarget } isLoading={ isLoading }/>
        </>
      ) }
    </>
  );
};

export default React.memo(chakra(BlockGasUsed));
