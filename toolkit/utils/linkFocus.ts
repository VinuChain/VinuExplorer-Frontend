import type { RefObject } from 'react';

// A text inside a link never has the keyboard focus itself, the link has. So the tooltip of the text cannot see the focus.
// One listener on the document tells it to the texts, however many of them the page has.

export interface LinkText {
  ref: RefObject<HTMLElement | null>;
  // Opens the tooltip if the text needs one, and says whether it did. A text that has to be measured is measured here:
  // rows are rendered by the hundreds and most of their links never get the focus.
  open: () => boolean;
  close: (event: FocusEvent) => void;
}

// Adds an element, such as the content of a tooltip, to the description of the link. Returns a function that takes it out again.
// Only for a tooltip that says more than the link does: a screen reader would read the same text twice.
export const describeLink = (link: Element, elementId: string) => {
  const getIds = () => (link.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  const setIds = (ids: Array<string>) => {
    ids.length > 0 ? link.setAttribute('aria-describedby', ids.join(' ')) : link.removeAttribute('aria-describedby');
  };

  setIds([ ...getIds(), elementId ]);

  return () => setIds(getIds().filter((id) => id !== elementId));
};

const linkTexts = new Set<LinkText>();

// The text that was opened by the current focus. One focus opens one text, once: a tooltip that was closed with Escape stays closed.
let opened: { link: HTMLElement; text: LinkText } | undefined;

const handleBlur = (event: FocusEvent) => {
  opened?.text.close(event);
  opened = undefined;
};

const openFirstText = (link: EventTarget | null) => {
  // a click and a tap also move the focus to the link, but only the keyboard makes it visible
  if (!(link instanceof HTMLElement) || !link.matches('a:focus-visible')) {
    return;
  }

  const textByElement = new Map<Element | null, LinkText>(Array.from(linkTexts, (text) => [ text.ref.current, text ]));

  // the elements come in the order of the page, so the first text that needs a tooltip gets it; the text can also be the link itself
  for (const element of [ link, ...link.querySelectorAll('*') ]) {
    const text = textByElement.get(element);
    if (text?.open()) {
      opened = { link, text };
      link.addEventListener('blur', handleBlur, { once: true });
      return;
    }
  }
};

const handleFocusIn = ({ target }: FocusEvent) => openFirstText(target);

// call it in an effect and return its result, which removes the text again
export const registerLinkText = (text: LinkText) => {
  if (linkTexts.size === 0) {
    document.addEventListener('focusin', handleFocusIn);
  }
  linkTexts.add(text);

  // the link can have the focus already: a server-rendered one before the page is hydrated, or any link that gets its text later
  const link = text.ref.current?.closest('a');
  if (link && link === document.activeElement) {
    // wait for the other texts that come in the same render, so that the first one in the page is opened
    queueMicrotask(() => opened?.link !== link && openFirstText(link));
  }

  return () => {
    linkTexts.delete(text);
    if (linkTexts.size === 0) {
      document.removeEventListener('focusin', handleFocusIn);
    }
  };
};
