import { type ComponentType, memo } from 'react';

/**
 * A closed dialog has nothing to show, so it sits out every render of the table until it opens.
 * It renders once more as it closes, and always opens with the latest props.
 */
export const whileOpen = <P extends { open: boolean }>(Dialog: ComponentType<P>) =>
  memo(Dialog, (before, after) => !before.open && !after.open);
