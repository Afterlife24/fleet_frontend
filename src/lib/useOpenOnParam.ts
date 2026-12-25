import { useEffect } from 'react';
import { useInRouterContext, useSearchParams } from 'react-router-dom';

/**
 * Opens a screen's create form when the URL asks for it (`?new=1`), so "+ New", the command palette and the
 * home page can start any form from anywhere. The parameter is removed straight away so Back and reload don't reopen it.
 * Does nothing when the screen is rendered without a router (unit tests of a single screen).
 */
export function useOpenOnParam(open: () => void, param = 'new'): void {
  // Whether there is a router never changes during a component's life, so the hook order stays the same.
  const inRouter = useInRouterContext();
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const [params, setParams] = inRouter ? useSearchParams() : [null, null];
  const wanted = params?.get(param);
  useEffect(() => {
    if (!wanted || !params || !setParams) return;
    open();
    const next = new URLSearchParams(params);
    next.delete(param);
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
}
