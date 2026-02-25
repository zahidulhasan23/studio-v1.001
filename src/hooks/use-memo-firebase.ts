import { useMemo, DependencyList, useRef } from 'react';
import { isEqual } from 'lodash-es';

// Custom hook for memoizing Firebase queries
export const useMemoFirebase = <T>(
  factory: () => T,
  deps: DependencyList | undefined
): T => {
  // Use a ref to store the previous dependencies
  const depsRef = useRef(deps);

  // Check if the dependencies have changed
  if (!isEqual(depsRef.current, deps)) {
    depsRef.current = deps;
  }

  // Use the ref's value as the dependency array for useMemo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(factory, depsRef.current);
};

// Need to add lodash-es to dependencies
// Also @types/lodash-es to devDependencies
