const useReCaptcha = () => {
  return {
    ref: { current: null },
    executeAsync: () => Promise.resolve(window.captchaResults?.length ? window.captchaResults.shift() : 'recaptcha_token'),
    fetchProtectedResource: async(fetcher) => {
      const result = await fetcher();
      return result;
    },
  };
};

export default useReCaptcha;
