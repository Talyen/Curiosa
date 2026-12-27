import { type ComponentType, createElement, memo, useRef } from 'react';

/**
 * A closed dialog has nothing to show, so it stays unmounted until first opened
 * and sits out renders while closed thereafter (preserving its close transition).
 */
export const whileOpen = <P extends { open: boolean }>(Dialog: ComponentType<P>) => {
  const Memo = memo(Dialog, (before, after) => !before.open && !after.open);
  return function LazyDialog(props: P) {
    const opened = useRef(false);
    if (props.open) opened.current = true;
    if (!opened.current) return null;
    return createElement(Memo, props);
  };
};
