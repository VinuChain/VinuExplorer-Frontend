export default function getNetworkUtilizationParams(value: number) {
  const load = (() => {
    if (value > 80) {
      return 'high';
    }

    if (value > 50) {
      return 'medium';
    }

    return 'low';
  })();

  const colors = {
    high: 'red.600',
    medium: 'orange.600',
    low: 'green.600',
  };
  const color = colors[load];

  return {
    load,
    color,
    // Callers show two decimals, so a tiny value would read as "0.00%" with a "low" load.
    // Below this threshold they treat it as too small to report.
    isMeasurable: value >= 0.01,
  };
}
