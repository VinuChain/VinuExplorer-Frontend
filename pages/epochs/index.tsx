import type { NextPage } from 'next';
import dynamic from 'next/dynamic';
import React from 'react';

import PageNextJs from 'nextjs/PageNextJs';

import config from 'configs/app';

const Epochs = dynamic(() => import('ui/pages/Epochs'), { ssr: false });
const VinuEpochs = dynamic(() => import('ui/pages/VinuEpochs'), { ssr: false });

// Celo uses election rewards and VinuChain uses SFC staking snapshots.
// Both share /epochs, with VinuChain taking precedence.
const Page: NextPage = () => {
  return (
    <PageNextJs pathname="/epochs">
      { config.features.vinuEpochs.isEnabled ? <VinuEpochs/> : <Epochs/> }
    </PageNextJs>
  );
};

export default Page;

export { epochs as getServerSideProps } from 'nextjs/getServerSideProps/main';
