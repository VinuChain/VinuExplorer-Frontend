import type { Page } from '@playwright/test';

interface Counts {
  listeners: number;
  layoutReads: number;
}

// counts the focus listeners of the document and the layout reads inside links; call it before the render
export const startCounting = (page: Page) => page.evaluate(() => {
  const counts: Counts = { listeners: 0, layoutReads: 0 };
  Object.assign(window, { counts });

  const addEventListener = document.addEventListener;
  document.addEventListener = function(this: Document, ...args: Parameters<typeof addEventListener>) {
    counts.listeners += args[0] === 'focusin' ? 1 : 0;
    return addEventListener.apply(this, args);
  };

  const countRead = (node: Element) => {
    counts.layoutReads += node.closest('a') ? 1 : 0;
  };

  const getBoundingClientRect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function() {
    countRead(this);
    return getBoundingClientRect.call(this);
  };

  ([
    [ Element.prototype, 'scrollWidth' ],
    [ Element.prototype, 'clientWidth' ],
    [ HTMLElement.prototype, 'offsetWidth' ],
  ] as const).forEach(([ prototype, name ]) => {
    const getter = Object.getOwnPropertyDescriptor(prototype, name)?.get;
    Object.defineProperty(prototype, name, {
      configurable: true,
      get(this: Element) {
        countRead(this);
        return getter?.call(this);
      },
    });
  });
});

export const getCounts = (page: Page) => page.evaluate(() => (window as unknown as { counts: Counts }).counts);
